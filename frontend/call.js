const joinButtons = document.querySelectorAll("[data-join-call]");
const panel = document.querySelector("#call-panel");
const grip = document.querySelector("#move-call");
const leave = document.querySelector("#leave-call");
const resize = document.querySelector("#resize-call");
const mic = document.querySelector("#call-mic");
const camera = document.querySelector("#call-camera");
const status = document.querySelector("#call-status");
const frame = document.querySelector("#call-frame");

const jitsi = new URL(location.origin);
jitsi.port = "3444";

let api;
let loading;
let opener;
let drag;

function movePanel(x, y) {
  panel.classList.add("is-floating");
  const margin = 8;
  const maxX = document.documentElement.clientWidth - panel.offsetWidth - margin;
  const maxY = window.innerHeight - panel.offsetHeight - margin;
  panel.style.setProperty("--call-x", `${Math.max(margin, Math.min(x, maxX))}px`);
  panel.style.setProperty("--call-y", `${Math.max(margin, Math.min(y, maxY))}px`);
}

function dockPanel() {
  drag = undefined;
  panel.classList.remove("is-floating");
  panel.style.removeProperty("--call-x");
  panel.style.removeProperty("--call-y");
}

function keepPanelInView() {
  if (!panel.classList.contains("is-floating")) return;
  const { left, top } = panel.getBoundingClientRect();
  movePanel(left, top);
}

function loadJitsi(signal) {
  if (window.JitsiMeetExternalAPI) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    const abort = () => {
      script.remove();
      reject(signal.reason);
    };
    signal.addEventListener("abort", abort, { once: true });
    script.onload = () => {
      signal.removeEventListener("abort", abort);
      resolve();
    };
    script.onerror = () => {
      signal.removeEventListener("abort", abort);
      script.remove();
      reject(new Error("No se pudo cargar Jitsi"));
    };
    script.src = new URL("/external_api.js", jitsi).href;
    document.head.append(script);
  });
}

function setJoinDisabled(disabled) {
  joinButtons.forEach((button) => { button.disabled = disabled; });
}

function closeCall() {
  loading?.abort();
  loading = undefined;
  api?.dispose();
  api = undefined;
  panel.hidden = true;
  panel.classList.remove("is-joined");
  dockPanel();
  resize.hidden = mic.hidden = camera.hidden = true;
  updateMediaButton(mic, true, "micrófono");
  updateMediaButton(camera, true, "cámara");
  setEnlarged(false);
  status.textContent = "";
  setJoinDisabled(false);
  const visibleOpener = opener?.getClientRects().length
    ? opener
    : [...joinButtons].find((button) => button.getClientRects().length);
  visibleOpener?.focus({ preventScroll: true });
}

function updateMediaButton(button, muted, name) {
  button.setAttribute("aria-pressed", String(!muted));
  button.title = (muted ? "Activar " : "Desactivar ") + name;
}

function setEnlarged(enlarged) {
  const label = enlarged ? "Reducir videollamada" : "Ampliar videollamada";
  panel.classList.toggle("is-enlarged", enlarged);
  resize.setAttribute("aria-pressed", String(enlarged));
  resize.setAttribute("aria-label", label);
  resize.title = label;
}

async function joinCall(event) {
  opener = event.currentTarget;
  panel.hidden = false;
  leave.focus();
  setJoinDisabled(true);
  status.textContent = "Conectando con Jitsi…";

  const request = new AbortController();
  loading = request;
  try {
    await loadJitsi(AbortSignal.any([request.signal, AbortSignal.timeout(12000)]));
    if (request.signal.aborted) return;

    api = new window.JitsiMeetExternalAPI(jitsi.host, {
      roomName: "CoFrameSalaPrincipal",
      parentNode: frame,
      width: "100%",
      height: "100%",
      lang: "es",
      configOverwrite: {
        startWithAudioMuted: true,
        startWithVideoMuted: true,
        hideConferenceSubject: true,
        hideConferenceTimer: true,
        defaultLogoUrl: new URL("./mark-shared.svg", location.href).href,
        toolbarButtons: ["settings"],
      },
      interfaceConfigOverwrite: {
        DEFAULT_BACKGROUND: "#160f0d",
        SHOW_JITSI_WATERMARK: false,
      },
    });
    api.getIFrame().title = "Videollamada de CoFrame";
    api.addListener("readyToClose", closeCall);
    api.addListener("audioMuteStatusChanged", ({ muted }) => updateMediaButton(mic, muted, "micrófono"));
    api.addListener("videoMuteStatusChanged", ({ muted }) => updateMediaButton(camera, muted, "cámara"));
    api.addListener("videoConferenceJoined", () => {
      panel.classList.add("is-joined");
      resize.hidden = mic.hidden = camera.hidden = false;
      api.executeCommand("setTileView", true);
    });
    status.textContent = "";
  } catch {
    if (request.signal.aborted) return;
    status.textContent = "No pudimos abrir Jitsi. Abre CoFrame con la IP local del equipo y comprueba que Jitsi esté iniciado y que el navegador confíe en su certificado.";
    setJoinDisabled(false);
  } finally {
    if (loading === request) loading = undefined;
  }
}

joinButtons.forEach((button) => button.addEventListener("click", joinCall));

grip.addEventListener("pointerdown", (event) => {
  if (event.button !== 0 || !event.isPrimary) return;
  const { left, top } = panel.getBoundingClientRect();
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY, left, top };
  grip.setPointerCapture(event.pointerId);
});
grip.addEventListener("pointermove", (event) => {
  if (drag?.id !== event.pointerId) return;
  const dx = event.clientX - drag.x;
  const dy = event.clientY - drag.y;
  if (Math.hypot(dx, dy) >= 4 || panel.classList.contains("is-floating")) {
    movePanel(drag.left + dx, drag.top + dy);
  }
});
grip.addEventListener("lostpointercapture", () => { drag = undefined; });
grip.addEventListener("dblclick", dockPanel);
grip.addEventListener("keydown", (event) => {
  if (event.key === "Home") {
    event.preventDefault();
    dockPanel();
    return;
  }
  const offsets = { ArrowUp: [0, -24], ArrowDown: [0, 24], ArrowLeft: [-24, 0], ArrowRight: [24, 0] };
  if (!Object.hasOwn(offsets, event.key)) return;
  event.preventDefault();
  const [dx, dy] = offsets[event.key];
  const { left, top } = panel.getBoundingClientRect();
  movePanel(left + dx, top + dy);
});
new ResizeObserver(keepPanelInView).observe(panel);
window.addEventListener("resize", keepPanelInView);
document.addEventListener("fullscreenchange", keepPanelInView);

resize.addEventListener("click", () => setEnlarged(!panel.classList.contains("is-enlarged")));
mic.addEventListener("click", () => api?.executeCommand("toggleAudio"));
camera.addEventListener("click", () => api?.executeCommand("toggleVideo"));
leave.addEventListener("click", closeCall);
