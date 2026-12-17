const chatUrl = "./api/chat";
const refreshInterval = 1200;
const messageLifetime = 8000;
const maxVisibleMessages = 4;

function getAuthor() {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  const id = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  try {
    const saved = sessionStorage.getItem("coframe-chat-author");
    if (/^[0-9a-f]{8}$/.test(saved)) return saved;
    sessionStorage.setItem("coframe-chat-author", id);
  } catch {
    // The identifier still works for the current page when storage is unavailable.
  }
  return id;
}

export class RoomChat {
  constructor(overlay, composer, toggle) {
    this.overlay = overlay;
    this.composer = composer;
    this.toggle = toggle;
    this.status = composer.querySelector("#chat-status");
    this.form = composer.querySelector("#chat-form");
    this.input = composer.querySelector("#chat-input");
    this.send = composer.querySelector(".chat-send");
    this.overlayEnabled = composer.querySelector("#chat-overlay-enabled");
    this.overlayEnabledAt = -Infinity;
    this.composerOpen = false;
    this.lastId = 0;
    this.expirations = new Map();
    this.motion = matchMedia("(prefers-reduced-motion: reduce)");

    toggle.addEventListener("click", () => {
      this.composerOpen = !this.composerOpen;
      this.updateComposer();
      if (this.composerOpen) this.input.focus();
    });
    this.overlayEnabled.addEventListener("change", () => {
      this.overlay.hidden = !this.overlayEnabled.checked;
      if (this.overlay.hidden) {
        this.clearMessages();
      } else {
        this.overlayEnabledAt = performance.now();
      }
    });
    this.form.addEventListener("submit", (event) => {
      event.preventDefault();
      this.postMessage();
    });
  }

  start() {
    this.author ??= getAuthor();
    this.connection = new AbortController();
    this.updateComposer();
    this.refresh(this.connection.signal);
  }

  stop() {
    this.connection?.abort();
    this.connection = undefined;
    clearTimeout(this.timer);
    this.etag = "";
    this.epoch = "";
    this.lastId = 0;
    this.composerOpen = false;
    this.clearMessages();
    this.status.textContent = "";
    delete this.status.dataset.offline;
    this.input.value = "";
    this.send.disabled = false;
    this.updateComposer();
  }

  updateComposer() {
    const expanded = this.composerOpen;
    this.composer.hidden = !expanded;
    const label = expanded ? "Cerrar chat" : "Abrir chat";
    this.toggle.setAttribute("aria-expanded", String(expanded));
    this.toggle.setAttribute("aria-label", label);
    this.toggle.title = label;
  }

  async refresh(signal) {
    try {
      const response = await fetch(chatUrl, {
        cache: "no-store",
        headers: this.etag ? { "If-None-Match": this.etag } : {},
        signal: AbortSignal.any?.([signal, AbortSignal.timeout(5000)]) ?? signal,
      });
      if (signal.aborted) return;
      if (response.status !== 304) {
        if (!response.ok) throw new Error("Chat no disponible");
        const snapshot = await response.json();
        if (signal.aborted) return;
        this.render(snapshot);
        this.etag = response.headers.get("ETag");
      }
      if (this.status.dataset.offline) {
        this.status.textContent = "";
        delete this.status.dataset.offline;
      }
    } catch {
      if (!signal.aborted && !this.status.textContent) {
        this.status.textContent = "Reconectando el chat…";
        this.status.dataset.offline = "true";
      }
    } finally {
      if (!signal.aborted) this.timer = setTimeout(() => this.refresh(signal), refreshInterval);
    }
  }

  render({ epoch, now, messages }) {
    if (this.epoch !== epoch) {
      this.clearMessages();
      this.epoch = epoch;
      this.lastId = 0;
    }
    const receivedAt = performance.now();
    const latest = messages.filter(({ id, sentAt }) => {
      const age = now - sentAt;
      return id > this.lastId && age < messageLifetime && receivedAt - age >= this.overlayEnabledAt;
    });
    this.lastId = messages.at(-1)?.id ?? this.lastId;
    if (!this.overlayEnabled.checked || latest.length === 0) return;

    const positions = this.motion.matches ? [] : Array.from(this.overlay.children, (item) => (
      [item, item.getBoundingClientRect().top]
    ));
    for (const { author, text, sentAt } of latest.slice(-maxVisibleMessages)) {
      const remaining = messageLifetime - Math.max(0, now - sentAt);
      this.addMessage(author, text, remaining);
    }
    for (const [item, top] of positions) {
      if (!item.isConnected) continue;
      item.getAnimations().forEach((animation) => animation.cancel());
      const offset = top - item.getBoundingClientRect().top;
      item.animate([{ transform: `translateY(${offset}px)` }, { transform: "translateY(0)" }], {
        duration: 320,
        easing: "cubic-bezier(.22, 1, .36, 1)",
      });
    }
  }

  addMessage(author, text, remaining) {
    const mine = author === this.author;
    const item = document.createElement("li");
    item.className = "chat-message";
    const bubble = document.createElement("div");
    bubble.className = mine ? "chat-bubble is-mine" : "chat-bubble";
    bubble.style.setProperty("--message-lifetime", `${remaining}ms`);
    const name = document.createElement("span");
    name.className = "chat-author";
    name.textContent = mine ? "Tú" : `Invitado ${author.slice(-4).toUpperCase()}`;
    const body = document.createElement("p");
    body.textContent = text;
    bubble.append(name, body);
    item.append(bubble);

    if (this.overlay.children.length >= maxVisibleMessages) this.removeMessage(this.overlay.firstElementChild);
    this.overlay.append(item);
    this.expirations.set(item, setTimeout(() => this.removeMessage(item), remaining));
  }

  removeMessage(item) {
    clearTimeout(this.expirations.get(item));
    this.expirations.delete(item);
    item.remove();
  }

  clearMessages() {
    for (const timeout of this.expirations.values()) clearTimeout(timeout);
    this.expirations.clear();
    this.overlay.replaceChildren();
  }

  async postMessage() {
    if (this.send.disabled || !this.connection) return;
    const text = this.input.value.trim();
    if (!text) return;

    const { signal } = this.connection;
    this.send.disabled = true;
    this.status.textContent = "";
    delete this.status.dataset.offline;
    try {
      const response = await fetch(chatUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ author: this.author, text }),
        signal: AbortSignal.any?.([signal, AbortSignal.timeout(5000)]) ?? signal,
      });
      if (!response.ok) throw new Error("No pudimos enviar el mensaje");
      if (!signal.aborted && this.input.value.trim() === text) this.input.value = "";
    } catch {
      if (!signal.aborted) this.status.textContent = "No pudimos enviar el mensaje. Intenta de nuevo.";
    } finally {
      if (!signal.aborted) this.send.disabled = false;
    }
  }
}
