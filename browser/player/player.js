document.addEventListener("DOMContentLoaded", () => {
  const status = document.createElement("div");
  status.id = "coframe-player-status";
  status.setAttribute("role", "status");
  status.textContent = "Cargando video de Vivarium…";
  document.body.append(status);

  let player;
  const locatePlayer = () => {
    const next = document.querySelector("[data-viv-watch] [data-player], [data-media-player], media-player");
    if (next === player) return;

    document.querySelectorAll("[data-coframe-ancestor]").forEach((ancestor) => {
      ancestor.removeAttribute("data-coframe-ancestor");
    });
    player?.removeAttribute("data-coframe-player");
    player = next;
    status.hidden = Boolean(player);
    if (!player) return;

    player.setAttribute("data-coframe-player", "");
    for (let ancestor = player.parentElement; ancestor && ancestor !== document.body; ancestor = ancestor.parentElement) {
      ancestor.setAttribute("data-coframe-ancestor", "");
    }
  };

  new MutationObserver(locatePlayer).observe(document.body, { childList: true, subtree: true });
  locatePlayer();
  const autoplay = (event) => {
    if (!player?.contains(event.target) || !(event.target instanceof HTMLVideoElement)) return;
    document.removeEventListener("canplay", autoplay, true);
    event.target.play().catch(() => {});
  };
  document.addEventListener("canplay", autoplay, true);
  setTimeout(() => {
    status.textContent = "Vivarium aún no ha cargado el reproductor. Si persiste, intenta abrir el enlace de nuevo.";
  }, 25000);
});
