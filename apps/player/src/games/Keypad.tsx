import { type FormEvent, useState } from "react";
import type { GameProps } from "./index";

export function Keypad({ title, view, connected, play }: GameProps<"keypad">) {
  const [guess, setGuess] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  async function check(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!connected || pending || !guess.trim()) return;
    setError(false);
    setPending(true);
    try {
      await play({ guess: guess.trim() });
      setGuess("");
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <h3>{title}</h3>
      {view.unlocked ? (
        <p role="status">Accès déverrouillé. Tentatives : {view.attempts}.</p>
      ) : (
        <form onSubmit={check}>
          <label>
            {view.prompt}
            <input
              value={guess}
              onChange={(event) => setGuess(event.target.value)}
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              required
              disabled={!connected || pending}
            />
          </label>
          <button type="submit" disabled={!connected || pending || !guess.trim()}>
            {pending ? "Vérification…" : "Valider le code"}
          </button>
          {view.attempts > 0 && <p role="alert">Code incorrect. Tentatives : {view.attempts}.</p>}
          {error && <p role="alert">Vérification indisponible. Réessaie.</p>}
        </form>
      )}
    </>
  );
}
