import { PlayerName, SessionCode } from "@rpg/shared";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { AiPanel } from "./AiPanel";
import { Alerts } from "./Alerts";
import { speak, unlockAudio, useAudioState } from "./audio";
import { type Seat, usePlayerSession } from "./usePlayerSession";

export function App() {
  const { phase, online, alerts, transmissions, join, leave, dismiss } = usePlayerSession();
  const audio = useAudioState();
  const welcomed = useRef(false);
  const name = phase.kind === "joined" ? phase.state.player.name : null;

  useEffect(() => {
    if (welcomed.current || audio !== "ready" || name === null) return;
    welcomed.current = true;
    if (!transmissions.play) speak({ text: `Connexion établie. Bienvenue, ${name}.` });
  }, [audio, name, transmissions.play]);

  if (audio === "locked") return <InitScreen />;

  return (
    <main>
      <h1>RPG-App</h1>
      {phase.kind === "form" && <JoinForm error={phase.error} onJoin={join} />}
      {phase.kind === "joining" && (
        <p role="status">{online ? "Connexion à la session…" : "Connexion au serveur…"}</p>
      )}
      {phase.kind === "joined" && (
        <>
          <p role="status">
            {online
              ? `Connecté à la session ${phase.state.sessionCode}`
              : "Connexion perdue, reconnexion…"}
          </p>
          <p>Joueur : {phase.state.player.name}</p>
          <button type="button" onClick={leave}>
            Changer de session
          </button>
          <AiPanel transmissions={transmissions} />
          <Alerts alerts={alerts} onDismiss={dismiss} />
        </>
      )}
    </main>
  );
}

function InitScreen() {
  return (
    <main className="init">
      <h1>RPG-App</h1>
      <p className="init__flavor">&gt; Terminal en veille. Canal audio verrouillé.</p>
      <button type="button" className="init__button" onClick={unlockAudio}>
        Initialiser la connexion
      </button>
    </main>
  );
}

function JoinForm({
  error,
  onJoin,
}: Readonly<{ error: string | null; onJoin: (seat: Seat) => void }>) {
  const [invalid, setInvalid] = useState<string | null>(null);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const sessionCode = SessionCode.safeParse(form.get("sessionCode"));
    const name = PlayerName.safeParse(form.get("name"));
    if (!sessionCode.success) return setInvalid("Le code de session fait 6 lettres ou chiffres.");
    if (!name.success) return setInvalid("Indique ton nom (32 caractères au plus).");
    setInvalid(null);
    onJoin({ sessionCode: sessionCode.data, name: name.data });
  };

  const message = invalid ?? error;
  return (
    <form onSubmit={submit} noValidate>
      <label>
        <span>Code de session</span>
        <input
          name="sessionCode"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          maxLength={6}
          required
        />
      </label>
      <label>
        <span>Nom</span>
        <input name="name" autoComplete="nickname" maxLength={32} required />
      </label>
      <button type="submit">Rejoindre</button>
      {message && <p role="alert">{message}</p>}
    </form>
  );
}
