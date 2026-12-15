import {
  GM_NAMESPACE,
  GM_UNAUTHORIZED,
  type GmAuth,
  type GmToServerEvents,
  type JournalEntry,
  type LinesLibrary,
  NotifyLevel,
  type PlayerId,
  type PlayerPresence,
  type ServerToGmEvents,
  type SessionSnapshot,
  type SessionSummary,
  type Target,
} from "@rpg/shared";
import { type FormEvent, useEffect, useId, useState } from "react";
import { io, type Socket } from "socket.io-client";

type GmSocket = Socket<ServerToGmEvents, GmToServerEvents>;

const PASSWORD_KEY = "rpg-gm-password";
const SESSION_KEY = "rpg-gm-session";

type Status = "connecting" | "unreachable" | "connected";

const labels: Record<Status, string> = {
  connecting: "Connexion au serveur…",
  unreachable: "Serveur injoignable, nouvelle tentative…",
  connected: "Console MJ connectée",
};

export function App() {
  const [password, setPassword] = useState(() => localStorage.getItem(PASSWORD_KEY));
  const [status, setStatus] = useState<Status>("connecting");
  const [error, setError] = useState<string | null>(null);
  const [socket, setSocket] = useState<GmSocket | null>(null);
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [snapshot, setSnapshot] = useState<SessionSnapshot | null>(null);
  const [library, setLibrary] = useState<LinesLibrary | null>(null);

  useEffect(() => {
    if (password === null) return;
    setStatus("connecting");
    const socket: GmSocket = io(GM_NAMESPACE, { auth: { password } satisfies GmAuth });
    let watching = false;
    setSocket(socket);
    socket.on("connect", () => {
      localStorage.setItem(PASSWORD_KEY, password);
      watching = false;
      setStatus("connected");
    });
    socket.on("disconnect", () => setStatus("connecting"));
    socket.on("connect_error", (cause) => {
      if (cause.message !== GM_UNAUTHORIZED) return setStatus("unreachable");
      localStorage.removeItem(PASSWORD_KEY);
      setError("Mot de passe incorrect.");
      setPassword(null);
    });
    socket.on("session:list", ({ sessions }) => {
      setSessions(sessions);
      const last = localStorage.getItem(SESSION_KEY);
      if (watching || !sessions.some((session) => session.code === last)) return;
      watching = true;
      if (last) socket.emit("gm:session:open", { sessionCode: last });
    });
    socket.on("lines:library", setLibrary);
    socket.on("session:snapshot", (next) => {
      watching = true;
      localStorage.setItem(SESSION_KEY, next.code);
      setSnapshot(next);
    });
    return () => {
      socket.disconnect();
      setSocket(null);
    };
  }, [password]);

  if (password === null) {
    return (
      <LoginForm
        error={error}
        onSubmit={(value) => {
          setError(null);
          setPassword(value);
        }}
      />
    );
  }
  return (
    <main>
      <h1>Console MJ</h1>
      <p role="status">{labels[status]}</p>
      {snapshot && <SessionPanel snapshot={snapshot} />}
      {snapshot && socket && status === "connected" && (
        <>
          <NotifyForm socket={socket} players={snapshot.players} />
          {library && <AiPanel socket={socket} players={snapshot.players} library={library} />}
        </>
      )}
      {snapshot && <Journal journal={snapshot.journal} players={snapshot.players} />}
      {socket && status === "connected" && (
        <SessionList socket={socket} sessions={sessions} current={snapshot?.code ?? null} />
      )}
    </main>
  );
}

function SessionPanel({ snapshot }: { snapshot: SessionSnapshot }) {
  return (
    <section aria-labelledby="session-title">
      <h2 id="session-title">
        Session <output>{snapshot.code}</output>
      </h2>
      <p>Code à donner aux joueurs.</p>
      {snapshot.players.length === 0 ? (
        <p>Aucun joueur pour l'instant.</p>
      ) : (
        <ul aria-label="Joueurs">
          {snapshot.players.map((player) => (
            <li key={player.id}>
              {player.name} : {player.connected ? "connecté" : "déconnecté"}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const levels: Record<NotifyLevel, string> = {
  info: "Info",
  warning: "Avertissement",
  alert: "Alerte",
};

function useTargetPicker(players: PlayerPresence[]) {
  const scopeName = useId();
  const [scope, setScope] = useState<"all" | "some">("all");
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());

  const toggle = (id: string) =>
    setChosen((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const playerIds = players.filter((p) => chosen.has(p.id)).map((p) => p.id);
  const target: Target | undefined =
    scope === "all" ? "all" : playerIds.length > 0 ? { playerIds } : undefined;

  const picker = (
    <fieldset>
      <legend>Destinataires</legend>
      <label>
        <input
          type="radio"
          name={scopeName}
          checked={scope === "all"}
          onChange={() => setScope("all")}
        />{" "}
        Tous les joueurs
      </label>{" "}
      <label>
        <input
          type="radio"
          name={scopeName}
          checked={scope === "some"}
          onChange={() => setScope("some")}
        />{" "}
        Joueurs choisis
      </label>
      {scope === "some" && (
        <ul aria-label="Joueurs ciblés">
          {players.map((player) => (
            <li key={player.id}>
              <label>
                <input
                  type="checkbox"
                  checked={chosen.has(player.id)}
                  onChange={() => toggle(player.id)}
                />{" "}
                {player.name}
                {player.connected ? "" : " (déconnecté)"}
              </label>
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  );
  return [picker, target] as const;
}

const NO_TARGET = "Choisis au moins un joueur.";

function NotifyForm({
  socket,
  players,
}: Readonly<{ socket: GmSocket; players: PlayerPresence[] }>) {
  const [picker, target] = useTargetPicker(players);
  const [invalid, setInvalid] = useState<string | null>(null);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const title = String(form.get("title") ?? "").trim();
    const body = String(form.get("body") ?? "").trim();
    const level = NotifyLevel.parse(form.get("level"));
    if (!target) return setInvalid(NO_TARGET);
    if (title === "" || body === "") return setInvalid("Le titre et le message sont requis.");
    setInvalid(null);
    socket.emit("gm:notify", { target, title, body, level });
    event.currentTarget.reset();
  };

  return (
    <section aria-labelledby="notify-title">
      <h2 id="notify-title">Notification</h2>
      <form onSubmit={submit} noValidate>
        {picker}
        <p>
          <label>
            Niveau{" "}
            <select name="level" defaultValue="info">
              {NotifyLevel.options.map((level) => (
                <option key={level} value={level}>
                  {levels[level]}
                </option>
              ))}
            </select>
          </label>
        </p>
        <p>
          <label>
            Titre <input name="title" maxLength={80} required />
          </label>
        </p>
        <p>
          <label>
            Message <textarea name="body" maxLength={2000} rows={3} required />
          </label>
        </p>
        <button type="submit">Envoyer</button>
        {invalid && <p role="alert">{invalid}</p>}
      </form>
    </section>
  );
}

function AiPanel({
  socket,
  players,
  library,
}: Readonly<{ socket: GmSocket; players: PlayerPresence[]; library: LinesLibrary }>) {
  const [picker, target] = useTargetPicker(players);
  const { scenarios } = library;
  const [invalid, setInvalid] = useState<string | null>(null);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = String(new FormData(event.currentTarget).get("text") ?? "").trim();
    if (!target) return setInvalid(NO_TARGET);
    if (text === "") return setInvalid("Le texte est requis.");
    setInvalid(null);
    socket.emit("gm:speak", { target, text });
    event.currentTarget.reset();
  };

  return (
    <section aria-labelledby="speak-title">
      <h2 id="speak-title">IA de bord</h2>
      {picker}
      {scenarios.length === 0 ? (
        <p>Aucune réplique dans content/lines.</p>
      ) : (
        scenarios.map((scenario) => (
          <details key={scenario.id} open={scenarios.length === 1}>
            <summary>{scenario.title}</summary>
            {scenario.scenes.map((scene) => (
              <section key={scene.title}>
                <h3>{scene.title}</h3>
                <ul>
                  {scene.lines.map((line) => (
                    <li key={line.id}>
                      <small>{line.id}</small>
                      <p style={{ whiteSpace: "pre-line" }}>{line.text}</p>
                      <button
                        type="button"
                        disabled={!target}
                        onClick={() =>
                          target && socket.emit("gm:speak", { target, lineId: line.id })
                        }
                      >
                        Envoyer
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </details>
        ))
      )}
      <form onSubmit={submit} noValidate>
        <p>
          <label>
            Texte <textarea name="text" maxLength={2000} rows={3} required />
          </label>
        </p>
        <button type="submit">Faire parler l'IA</button>
        {invalid && <p role="alert">{invalid}</p>}
      </form>
    </section>
  );
}

const timeFormat = new Intl.DateTimeFormat("fr-FR", { timeStyle: "medium" });

const playerName = (id: PlayerId, players: PlayerPresence[]) =>
  players.find((player) => player.id === id)?.name ?? "joueur inconnu";

function describeRoute(entry: JournalEntry, players: PlayerPresence[]) {
  if (entry.kind === "minigame-play") return `← ${playerName(entry.playerId, players)}`;
  if (entry.target === "all") return "→ tous";
  return `→ ${entry.target.playerIds.map((id) => playerName(id, players)).join(", ")}`;
}

function describeEntry(entry: JournalEntry) {
  switch (entry.kind) {
    case "notify":
      return `Notification ${levels[entry.level].toLowerCase()} « ${entry.title} » : ${entry.body}`;
    case "speak":
      return `Réplique${entry.lineId ? ` ${entry.lineId}` : ""} : ${entry.text}`;
    case "minigame":
      return `Mini-jeu ${entry.minigameId} ${entry.action === "unlock" ? "débloqué" : "verrouillé"}`;
    case "minigame-play":
      return `Mini-jeu ${entry.minigameId} : ${entry.summary}`;
  }
}

function entryKey(entry: JournalEntry) {
  switch (entry.kind) {
    case "minigame":
      return `${entry.at}-${entry.minigameId}-${entry.action}`;
    case "minigame-play":
      return `${entry.at}-${entry.playerId}-${entry.minigameId}`;
    default:
      return entry.id;
  }
}

function Journal({
  journal,
  players,
}: Readonly<{ journal: JournalEntry[]; players: PlayerPresence[] }>) {
  return (
    <section aria-labelledby="journal-title">
      <h2 id="journal-title">Journal</h2>
      {journal.length === 0 ? (
        <p>Rien d'envoyé pour l'instant.</p>
      ) : (
        <ol reversed aria-label="Événements de la session">
          {journal
            .map((entry) => (
              <li key={entryKey(entry)}>
                <time dateTime={entry.at}>{timeFormat.format(new Date(entry.at))}</time>{" "}
                {describeRoute(entry, players)} : {describeEntry(entry)}
              </li>
            ))
            .reverse()}
        </ol>
      )}
    </section>
  );
}

const dateFormat = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short" });

function SessionList({
  socket,
  sessions,
  current,
}: {
  socket: GmSocket;
  sessions: SessionSummary[];
  current: string | null;
}) {
  return (
    <section aria-labelledby="sessions-title">
      <h2 id="sessions-title">Sessions</h2>
      <button type="button" onClick={() => socket.emit("gm:session:create", {})}>
        Nouvelle session
      </button>
      <ul>
        {sessions.map((session) => (
          <li key={session.code}>
            <button
              type="button"
              disabled={session.code === current}
              onClick={() => socket.emit("gm:session:open", { sessionCode: session.code })}
            >
              {session.code}
            </button>{" "}
            créée le {dateFormat.format(new Date(session.createdAt))}, {session.players} joueur
            {session.players > 1 ? "s" : ""}
          </li>
        ))}
      </ul>
    </section>
  );
}

function LoginForm({
  error,
  onSubmit,
}: {
  error: string | null;
  onSubmit: (password: string) => void;
}) {
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get("password");
    if (typeof value === "string" && value !== "") onSubmit(value);
  };

  return (
    <main>
      <h1>Console MJ</h1>
      <form onSubmit={submit}>
        <label>
          Mot de passe{" "}
          <input name="password" type="password" autoComplete="current-password" required />
        </label>
        <button type="submit">Se connecter</button>
        {error && <p role="alert">{error}</p>}
      </form>
    </main>
  );
}
