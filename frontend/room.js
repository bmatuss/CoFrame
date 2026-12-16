const theater = document.querySelector(".theater");
const poster = document.querySelector("#poster");
const frameHost = document.querySelector("#frame-host");
const connect = document.querySelector("#connect");
const screenBar = document.querySelector("#screen-bar");
const disconnect = document.querySelector("#disconnect");
const fullscreen = document.querySelector("#fullscreen");
const connectLabel = document.querySelector("#connect-label");
const message = document.querySelector("#screen-message");

const invite = document.querySelector("#invite");
const dialog = document.querySelector("#invite-dialog");
const roomUrl = document.querySelector("#room-url");
const copy = document.querySelector("#copy");
const copyStatus = document.querySelector("#copy-status");

function updateFullscreenButton() {
  const expanded = document.fullscreenElement === theater || theater.classList.contains("is-expanded");
  const label = expanded ? "Salir de pantalla completa" : "Pantalla completa";
  fullscreen.title = label;
  fullscreen.setAttribute("aria-label", label);
  fullscreen.setAttribute("aria-pressed", String(expanded));
}

function restoreTheater() {
  theater.classList.remove("is-expanded");
  if (document.fullscreenElement === theater) document.exitFullscreen();
  updateFullscreenButton();
}

function showPoster(buttonLabel, detail = "") {
  restoreTheater();
  frameHost.replaceChildren();
  frameHost.hidden = true;
  screenBar.hidden = true;
  poster.hidden = false;
  connect.disabled = false;
  connectLabel.textContent = buttonLabel;
  message.textContent = detail;
  connect.focus();
}

connect.addEventListener("click", async () => {
  connect.disabled = true;
  connectLabel.textContent = "Abriendo Chromium…";
  message.textContent = "Conectando con el navegador remoto.";

  try {
    const response = await fetch("/", {
      method: "HEAD",
      cache: "no-store",
      signal: AbortSignal.timeout(7000),
    });
    if (!response.ok) throw new Error("Selkies no disponible");

    const frame = document.createElement("iframe");
    frame.title = "Chromium remoto compartido";
    frame.src = "/";
    frame.allow = "autoplay; fullscreen; clipboard-read; clipboard-write";
    frameHost.append(frame);
    frameHost.hidden = false;
    poster.hidden = true;
    screenBar.hidden = false;
    disconnect.focus();
  } catch {
    showPoster("Reintentar conexión", "No pudimos abrir Chromium. Comprueba que Selkies esté disponible.");
  }
});

disconnect.addEventListener("click", () => {
  showPoster("Entrar a la sesión");
});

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
