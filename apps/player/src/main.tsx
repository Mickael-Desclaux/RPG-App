import { registerSW } from "virtual:pwa-register";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { unlockAudio } from "./signal";
import "./theme.css";

// Une PWA rouverte tourne d'abord sur la version en cache : la page se recharge
// dès que le nouveau service worker prend la main, et on en cherche un à chaque retour au premier plan.
registerSW({
  immediate: true,
  onRegisteredSW(_url, registration) {
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") void registration?.update();
    });
  },
});

document.addEventListener("pointerdown", unlockAudio);
document.addEventListener("keydown", unlockAudio);

const root = document.getElementById("root");
if (!root) throw new Error("#root introuvable");

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
