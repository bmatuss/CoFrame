import json
import re
from collections import deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from itertools import count
from os import environ
from threading import Lock
from time import monotonic_ns
from urllib.parse import quote, urlsplit
from urllib.request import Request, urlopen
from uuid import uuid4


DEVTOOLS = "http://127.0.0.1:9222"
MAX_BODY = 8192
PLAYER_PATH = "/sala/api/player"
CHAT_PATH = "/sala/api/chat"
VIVARIUM_HOSTS = {"vivarium.st", "www.vivarium.st"}
PLAYER_HOSTS = {
    "youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be",
    "kick.com", "www.kick.com", "player.kick.com",
    "twitch.tv", "www.twitch.tv", "m.twitch.tv", "clips.twitch.tv",
    "tiktok.com", "www.tiktok.com", "m.tiktok.com", "vm.tiktok.com", "vt.tiktok.com",
    "vimeo.com", "www.vimeo.com", "player.vimeo.com",
    "dailymotion.com", "www.dailymotion.com", "geo.dailymotion.com", "dai.ly",
    "commons.wikimedia.org", "upload.wikimedia.org",
} | {
    host.strip().lower()
    for host in environ.get("COFRAME_PLAYER_HOSTS", "").split(",")
    if host.strip()
}
player_lock = Lock()
active_player = None
chat_lock = Lock()
chat_epoch = uuid4().hex
chat_ids = count(1)
chat_messages = deque(maxlen=50)


def player_url(value):
    if not isinstance(value, str) or not 0 < len(value) <= 2000:
        raise ValueError
    if re.search(r"[\x00-\x20\x7f\\]", value):
        raise ValueError
    url = urlsplit(value)
    host = url.netloc.lower()
    if url.scheme != "https" or not re.fullmatch(r"[a-z0-9.-]+", host):
        raise ValueError
    if host in VIVARIUM_HOSTS:
        if not re.fullmatch(r"/[ms]/[a-zA-Z0-9-]+/?", url.path):
            raise ValueError
        return url._replace(netloc="vivarium.st", fragment="").geturl()
    if host not in PLAYER_HOSTS:
        raise ValueError
    return url._replace(netloc=host).geturl()


def devtools(path, method="GET"):
    with urlopen(Request(DEVTOOLS + path, method=method), timeout=3) as response:
        return response.read()


def player_tabs():
    return [tab for tab in json.loads(devtools("/json/list")) if tab["type"] == "page"]


class RoomHandler(BaseHTTPRequestHandler):
    def send_json(self, status, payload, etag=None):
        body = json.dumps(payload).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        if etag is not None:
            self.send_header("ETag", etag)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == CHAT_PATH:
            self.get_chat()
            return
        if self.path != PLAYER_PATH:
            self.send_json(404, {"error": "Ruta desconocida."})
            return
        try:
            with player_lock:
                tabs = player_tabs()
                url = None
                if active_player is not None:
                    tab_id, submitted_url = active_player
                    if any(tab["id"] == tab_id for tab in tabs):
                        url = submitted_url
                if active_player is None:
                    for tab in tabs:
                        try:
                            url = player_url(tab["url"])
                        except ValueError:
                            continue
                        break
        except (OSError, ValueError):
            self.player_unavailable()
            return
        self.send_json(200, {"url": url})

    def do_POST(self):
        global active_player
        if self.path not in {PLAYER_PATH, CHAT_PATH}:
            self.send_json(404, {"error": "Ruta desconocida."})
            return
        if self.headers.get_content_type() != "application/json":
            self.send_json(415, {"error": "Envía los datos en formato JSON."})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= MAX_BODY:
                raise ValueError
            data = json.loads(self.rfile.read(length))
            if not isinstance(data, dict):
                raise ValueError
        except ValueError:
            self.send_json(400, {"error": "Los datos enviados no son válidos."})
            return
        if self.path == CHAT_PATH:
            self.post_chat(data)
            return
        try:
            url = player_url(data.get("url"))
        except ValueError:
            self.send_json(400, {"error": "Ingresa un enlace HTTPS de video de un sitio habilitado."})
            return

        try:
            with player_lock:
                tabs = player_tabs()
                opened = json.loads(devtools("/json/new?" + quote(url, safe=""), method="PUT"))
                if not isinstance(opened, dict) or not isinstance(opened.get("id"), str) or not opened["id"]:
                    raise ValueError
                active_player = (opened["id"], url)
                for tab in tabs:
                    try:
                        devtools("/json/close/" + tab["id"])
                    except OSError:
                        # The page can close itself between listing and closing it.
                        continue
        except (OSError, ValueError):
            self.player_unavailable()
            return

        self.send_json(200, {"url": url})

    def get_chat(self):
        with chat_lock:
            messages = list(chat_messages)
        last_id = messages[-1]["id"] if messages else 0
        etag = f'"{chat_epoch}-{last_id}"'
        if self.headers.get("If-None-Match") == etag:
            self.send_response(304)
            self.send_header("ETag", etag)
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            return
        self.send_json(200, {"epoch": chat_epoch, "now": monotonic_ns() // 1_000_000, "messages": messages}, etag)

    def post_chat(self, data):
        author = data.get("author")
        text = data.get("text")
        if not isinstance(author, str) or not re.fullmatch(r"[0-9a-f]{8}", author):
            self.send_json(400, {"error": "Recarga la sala para volver a entrar al chat."})
            return
        text = text.strip() if isinstance(text, str) else ""
        if not 0 < len(text) <= 400:
            self.send_json(400, {"error": "Escribe un mensaje de hasta 400 caracteres."})
            return
        with chat_lock:
            message = {
                "id": next(chat_ids),
                "author": author,
                "text": text,
                "sentAt": monotonic_ns() // 1_000_000,
            }
            chat_messages.append(message)
        self.send_json(201, message)

    def log_request(self, code="-", size="-"):
        if self.path != CHAT_PATH or self.command != "GET":
            super().log_request(code, size)

    def player_unavailable(self):
        self.send_json(503, {"error": "El reproductor está iniciando. Intenta de nuevo en unos segundos."})


if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", 8765), RoomHandler).serve_forever()
