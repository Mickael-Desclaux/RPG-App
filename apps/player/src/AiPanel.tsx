import type { AiSpeak } from "@rpg/shared";
import { useEffect, useState } from "react";
import { silence, speak } from "./audio";

const CHAR_MS = 35;
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function AiPanel({ line }: Readonly<{ line: AiSpeak | null }>) {
  if (!line) return null;
  return (
    <section className="ai" aria-label="IA de bord">
      <Transmission key={line.id} line={line} />
      <p className="visually-hidden" aria-live="polite">
        {line.text}
      </p>
    </section>
  );
}

function Transmission({ line }: Readonly<{ line: AiSpeak }>) {
  const [shown, setShown] = useState(() => (reducedMotion() ? line.text.length : 0));
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    let live = true;
    speak(line, {
      onStart: () => live && setSpeaking(true),
      onEnd: () => live && setSpeaking(false),
    });
    const start = performance.now();
    const timer = reducedMotion()
      ? undefined
      : setInterval(() => {
          const count = Math.min(
            line.text.length,
            Math.floor((performance.now() - start) / CHAR_MS),
          );
          setShown(count);
          if (count === line.text.length) clearInterval(timer);
        }, CHAR_MS);
    return () => {
      live = false;
      clearInterval(timer);
      silence();
    };
  }, [line]);

  return (
    <>
      <div className={speaking ? "ai__wave ai__wave--speaking" : "ai__wave"} aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
        <span />
      </div>
      <p className="ai__text" aria-hidden="true">
        {line.text.slice(0, shown)}
      </p>
    </>
  );
}
