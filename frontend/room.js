import { RoomChat } from "./chat.js";
import "./call.js?v=llamada-movil";

const theater = document.querySelector(".theater");
const poster = document.querySelector("#poster");
const frameHost = document.querySelector("#frame-host");
const surface = document.querySelector("#player-surface");
const playerForm = document.querySelector("#player-form");
const playerUrl = document.querySelector("#player-url");
const playLink = document.querySelector("#play-link");
const connect = document.querySelector("#connect");
const screenBar = document.querySelector("#screen-bar");
const disconnect = document.querySelector("#disconnect");
const fullscreen = document.querySelector("#fullscreen");
const fullscreenLabel = document.querySelector("#fullscreen-label");
const message = document.querySelector("#screen-message");
const chat = new RoomChat(
  document.querySelector("#chat-messages"),
  document.querySelector("#chat-composer"),
  document.querySelector("#chat-toggle"),
);

const invite = document.querySelector("#invite");
const dialog = document.querySelector("#invite-dialog");
const roomUrl = document.querySelector("#room-url");
const copy = document.querySelector("#copy");
const copyStatus = document.querySelector("#copy-status");

function updateFullscreenButton() {
  const expanded = document.fullscreenElement === theater || theater.classList.contains("is-expanded");
  const label = expanded ? "Salir de pantalla completa" : "Pantalla completa";
  fullscreen.title = label;
  fullscreenLabel.textContent = label;
  fullscreen.setAttribute("aria-label", label);
  fullscreen.setAttribute("aria-pressed", String(expanded));
}

function restoreTheater() {
  theater.classList.remove("is-expanded");
  if (document.fullscreenElement === theater) document.exitFullscreen();
  updateFullscreenButton();
}

function showPoster() {
  chat.stop();
  restoreTheater();
  surface.querySelector("iframe")?.remove();
  frameHost.hidden = true;
  screenBar.hidden = true;
  poster.hidden = false;
  message.textContent = "";
  playerUrl.focus();
}

async function openPlayer(method) {
  connect.disabled = true;
  playLink.disabled = true;
  message.textContent = "Conectando con el reproductor…";

  try {
    const response = await fetch("./api/player", {
      method,
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
      headers: method === "POST" ? { "Content-Type": "application/json" } : {},
      body: method === "POST" ? JSON.stringify({ url: playerUrl.value.trim() }) : undefined,
    });
    const state = await response.json().catch(() => ({}));
    if (!response.ok) {
      message.textContent = state.error || "No pudimos conectar con el reproductor.";
      return;
    }
    if (!state.url) {
      message.textContent = "Aún no hay un video en la sala. Pega un enlace para empezar.";
      return;
    }

    const frame = document.createElement("iframe");
    frame.title = "Reproductor compartido";
    frame.src = "/";
    frame.allow = "autoplay; fullscreen";
    surface.prepend(frame);
    frameHost.hidden = false;
    poster.hidden = true;
    screenBar.hidden = false;
    chat.start();
    disconnect.focus();
  } catch {
    message.textContent = "No pudimos conectar con el reproductor. Intenta de nuevo.";
  } finally {
    connect.disabled = false;
    playLink.disabled = false;
  }
}

playerForm.addEventListener("submit", (event) => {
  event.preventDefault();
  openPlayer("POST");
});

connect.addEventListener("click", () => openPlayer("GET"));
disconnect.addEventListener("click", showPoster);

fullscreen.addEventListener("click", async () => {
  if (document.fullscreenElement === theater || theater.classList.contains("is-expanded")) {
    restoreTheater();
    return;
  }
  try {
    await theater.requestFullscreen();
  } catch {
    theater.classList.add("is-expanded");
  }
  updateFullscreenButton();
});

document.addEventListener("fullscreenchange", updateFullscreenButton);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && theater.classList.contains("is-expanded")) restoreTheater();
});

invite.addEventListener("click", () => {
  roomUrl.value = new URL("/sala/", location.origin).href;
  copyStatus.textContent = "";
  if (["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)) {
    copyStatus.textContent = "Abre la sala usando la IP local del servidor para obtener un enlace que funcione en otros dispositivos.";
  }
  dialog.showModal();
});

copy.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(roomUrl.value);
    copyStatus.textContent = "Enlace copiado.";
  } catch {
    roomUrl.focus();
    roomUrl.select();
    copyStatus.textContent = "Copia el enlace seleccionado.";
  }
});
