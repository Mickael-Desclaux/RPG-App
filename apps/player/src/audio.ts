import { useSyncExternalStore } from "react";

export type AudioState = "locked" | "ready";

let state: AudioState = "locked";
let context: AudioContext | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAudioState(): AudioState {
  return useSyncExternalStore(subscribe, () => state);
}

export function audioContext(): AudioContext | null {
  return context;
}

// iOS suspend le contexte audio quand l'app passe en arrière-plan.
export function resumeAudio() {
  if (context && context.state !== "running") void context.resume();
}

// iOS ne débloque Web Audio et speechSynthesis que pendant un geste : appeler de façon synchrone dans le handler.
export function unlockAudio() {
  context ??= new AudioContext();
  resumeAudio();
  if (state === "ready") return;

  const silence = context.createBufferSource();
  silence.buffer = context.createBuffer(1, 1, context.sampleRate);
  silence.connect(context.destination);
  silence.start();

  if ("speechSynthesis" in globalThis) {
    const primer = new SpeechSynthesisUtterance("Initialisation");
    primer.lang = "fr-FR";
    primer.volume = 0;
    speechSynthesis.speak(primer);
  }

  state = "ready";
  for (const listener of listeners) listener();
}

export function speak(text: string): boolean {
  if (state === "locked" || !("speechSynthesis" in globalThis)) return false;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "fr-FR";
  speechSynthesis.speak(utterance);
  return true;
}
