import { primeFieldAudio } from "./soundscape.js";
import { createLobby } from "./lobby.js";
primeFieldAudio();
document.body.classList.add("public-edition", "paper-map");
const lobby = createLobby();
await import("./public-home.js");
lobby.ready();

// PWA: offline-after-first-load (same-origin cache only).
if (
  "serviceWorker" in navigator &&
  (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")
) {
  addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js", { scope: "./" }).catch((err) => {
      console.warn("[pwa] service worker unavailable:", err);
    });
  });
}
