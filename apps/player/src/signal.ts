import type { NotifyLevel } from "@rpg/shared";

const tones: Record<NotifyLevel, number[]> = {
  info: [880],
  warning: [660, 880],
  alert: [880, 440, 880, 440],
};

const vibrations: Record<NotifyLevel, number[]> = {
  info: [80],
  warning: [120, 60, 120],
  alert: [300, 100, 300, 100, 300],
};

const BEEP = 0.12;

let context: AudioContext | null = null;

// iOS ne joue de son qu'après un geste : chaque tap relance le contexte audio.
export function unlockAudio() {
  context ??= new AudioContext();
  if (context.state !== "running") void context.resume();
}

export function signal(level: NotifyLevel) {
  navigator.vibrate?.(vibrations[level]);
  if (context?.state !== "running") return;
  const start = context.currentTime;
  tones[level].forEach((frequency, index) => {
    if (!context) return;
    const at = start + index * BEEP * 1.5;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "square";
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.08, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + BEEP);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(at);
    oscillator.stop(at + BEEP);
  });
}
