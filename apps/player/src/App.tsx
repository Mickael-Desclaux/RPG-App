import { type GameInput, type GameKey, type GameView, PlayerName, SessionCode } from "@rpg/shared";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { AiPanel } from "./AiPanel";
import { Alerts } from "./Alerts";
import { speak, unlockAudio, useAudioState } from "./audio";
import { type GameComponent, gameComponents } from "./games/index";
import { Notes } from "./Notes";
import { type Link, type Seat, usePlayerSession } from "./usePlayerSession";

const tabs = { terminal: "Terminal", notes: "Notes" } as const;
type Tab = keyof typeof tabs;

const linkBanners: Record<Exclude<Link, "connected">, string> = {
  "no-network": "Hors ligne. Tes notes restent disponibles.",
  "server-unreachable": "Serveur injoignable, reconnexion…",
};

export function App() {
  const { phase, link, alerts, transmissions, join, leave, dismiss, play } = usePlayerSession();
  const audio = useAudioState();
  const [tab, setTab] = useState<Tab>("terminal");
  const welcomed = useRef(false);
  const name = phase.kind === "joined" ? phase.state.player.name : null;

  useEffect(() => {
    if (welcomed.current || audio !== "ready" || name === null) return;
    welcomed.current = true;
    if (!transmissions.play) speak({ text: `Connexion établie. Bienvenue, ${name}.` });
  }, [audio, name, transmissions.play]);

  if (audio === "locked") return <InitScreen />;

  return (
    <>
      {link !== "connected" && (
        <p className="link-banner" role="status">
          {linkBanners[link]}
        </p>
      )}
      <main
        id="panel-terminal"
        role="tabpanel"
        aria-labelledby="tab-terminal"
        hidden={tab !== "terminal"}
      >
        <h1>RPG-App</h1>
        {phase.kind === "form" && <JoinForm error={phase.error} onJoin={join} />}
        {phase.kind === "joining" && (
          <p role="status">
            {link === "connected" ? "Connexion à la session…" : "En attente du serveur…"}
          </p>
        )}
        {phase.kind === "joined" && (
          <>
            <p role="status">
              {link === "connected"
                ? `Connecté à la session ${phase.state.sessionCode}`
                : `Session ${phase.state.sessionCode} : en attente de reconnexion`}
            </p>
            <p>Joueur : {phase.state.player.name}</p>
            <button type="button" onClick={leave}>
              Changer de session
            </button>
            <section aria-live="polite" aria-labelledby="minigames-title">
              <h2 id="minigames-title">Mini-jeux débloqués</h2>
              {phase.state.minigames.length > 0 ? (
                <ul>
                  {phase.state.minigames.map((minigame) => (
                    <li key={minigame.id}>
                      <Minigame
                        minigame={minigame}
                        connected={link === "connected"}
                        play={(input) => play(minigame.id, input)}
                      />
                    </li>
                  ))}
                </ul>
              ) : (
                <p>Aucun mini-jeu débloqué.</p>
              )}
            </section>
            <AiPanel transmissions={transmissions} />
          </>
        )}
      </main>
      <div id="panel-notes" role="tabpanel" aria-labelledby="tab-notes" hidden={tab !== "notes"}>
        <Notes />
      </div>
      {phase.kind === "joined" && <Alerts alerts={alerts} onDismiss={dismiss} />}
      <div className="tabs" role="tablist">
        {(Object.keys(tabs) as Tab[]).map((key) => (
          <button
            key={key}
            id={`tab-${key}`}
            type="button"
            role="tab"
            aria-selected={tab === key}
            aria-controls={`panel-${key}`}
            onClick={() => setTab(key)}
          >
            {tabs[key]}
          </button>
        ))}
      </div>
    </>
  );
}

function Minigame<K extends GameKey>({
  minigame,
  connected,
  play,
}: Readonly<{
  minigame: { title: string; game: K; view: GameView<K> };
  connected: boolean;
  play: (input: GameInput<K>) => Promise<void>;
}>) {
  const Game: GameComponent<K> = gameComponents[minigame.game];
  return <Game title={minigame.title} view={minigame.view} connected={connected} play={play} />;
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
