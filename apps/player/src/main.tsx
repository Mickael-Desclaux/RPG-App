import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { unlockAudio } from "./signal";
import "./theme.css";

document.addEventListener("pointerdown", unlockAudio);
document.addEventListener("keydown", unlockAudio);

const root = document.getElementById("root");
if (!root) throw new Error("#root introuvable");

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
