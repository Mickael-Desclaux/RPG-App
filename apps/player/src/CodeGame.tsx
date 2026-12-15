import type { CodeResult } from "@rpg/shared";
import { type FormEvent, useState } from "react";

type Props = {
  title: string;
  prompt: string;
  result: CodeResult | undefined;
  connected: boolean;
  submit: (guess: string) => Promise<void>;
};

export function CodeGame({ title, prompt, result, connected, submit }: Props) {
  const [guess, setGuess] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  async function check(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!connected || pending || !guess.trim()) return;
    setError(false);
    setPending(true);
    try {
      await submit(guess.trim());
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
      {result?.success ? (
        <p role="status">Accès déverrouillé. Tentatives : {result.attempts}.</p>
      ) : (
        <form onSubmit={check}>
          <label>
            {prompt}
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
          {result?.attempts && <p role="alert">Code incorrect. Tentatives : {result.attempts}.</p>}
          {error && <p role="alert">Vérification indisponible. Réessaie.</p>}
        </form>
      )}
    </>
  );
}
