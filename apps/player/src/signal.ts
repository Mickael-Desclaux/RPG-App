import type { NotifyLevel } from "@rpg/shared";
import { audioContext } from "./audio";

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

export function signal(level: NotifyLevel) {
  navigator.vibrate?.(vibrations[level]);
  const context = audioContext();
  if (context?.state !== "running") return;
  const start = context.currentTime;
  tones[level].forEach((frequency, index) => {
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
