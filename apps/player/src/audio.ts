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

const isFrFr = (voice: SpeechSynthesisVoice) =>
  voice.lang.replace("_", "-").toLowerCase() === "fr-fr";

export function pickVoice(
  voices: readonly SpeechSynthesisVoice[],
  preferred?: string,
): SpeechSynthesisVoice | undefined {
  const ranking: ((voice: SpeechSynthesisVoice) => boolean)[] = [
    (voice) => voice.name === preferred,
    (voice) => isFrFr(voice) && voice.localService,
    isFrFr,
    (voice) => voice.lang.toLowerCase().startsWith("fr"),
  ];
  for (const matches of ranking) {
    const voice = voices.find(matches);
    if (voice) return voice;
  }
  return undefined;
}

// Chrome/Android chargent les voix en asynchrone : les demander tôt les rend disponibles au premier speak.
if ("speechSynthesis" in globalThis) speechSynthesis.getVoices();

export function silence() {
  if ("speechSynthesis" in globalThis) speechSynthesis.cancel();
}

export function speak(
  line: { text: string; voice?: string },
  events: { onStart?(): void; onEnd?(): void } = {},
): boolean {
  if (state === "locked" || !("speechSynthesis" in globalThis)) return false;
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(line.text);
  utterance.lang = "fr-FR";
  const voice = pickVoice(speechSynthesis.getVoices(), line.voice);
  if (voice) utterance.voice = voice;
  utterance.onstart = () => events.onStart?.();
  utterance.onend = () => events.onEnd?.();
  utterance.onerror = () => events.onEnd?.();
  speechSynthesis.speak(utterance);
  return true;
}
