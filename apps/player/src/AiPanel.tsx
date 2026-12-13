import type { AiSpeak } from "@rpg/shared";
import { useEffect, useState } from "react";
import { silence, speak } from "./audio";
import { rememberHeard, type Transmissions } from "./usePlayerSession";

const CHAR_MS = 35;
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function AiPanel({ transmissions }: Readonly<{ transmissions: Transmissions }>) {
  const newest = transmissions.log.at(-1);
  if (!newest) return null;
  const previous = transmissions.log.slice(0, -1).reverse();
  return (
    <>
      <section className="ai" aria-label="IA de bord">
        {transmissions.play ? (
          <Transmission key={newest.id} line={newest} />
        ) : (
          <Screen text={newest.text} speaking={false} />
        )}
        <p className="visually-hidden" aria-live="polite">
          {newest.text}
        </p>
      </section>
      {previous.length > 0 && (
        <section className="ai-log" aria-labelledby="ai-log-title">
          <h2 id="ai-log-title">Transmissions précédentes</h2>
          <ol>
            {previous.map((line) => (
              <li key={line.id}>{line.text}</li>
            ))}
          </ol>
        </section>
      )}
    </>
  );
}

function Transmission({ line }: Readonly<{ line: AiSpeak }>) {
  const [shown, setShown] = useState(() => (reducedMotion() ? line.text.length : 0));
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    let live = true;
    const spoken = speak(line, {
      onStart: () => live && setSpeaking(true),
      onEnd: () => live && setSpeaking(false),
    });
    if (spoken) rememberHeard(line);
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

  return <Screen text={line.text.slice(0, shown)} speaking={speaking} />;
}

function Screen({ text, speaking }: Readonly<{ text: string; speaking: boolean }>) {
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
        {text}
      </p>
    </>
  );
}
