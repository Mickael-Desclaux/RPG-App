import {
  GM_NAMESPACE,
  GM_UNAUTHORIZED,
  type GmAuth,
  type GmToServerEvents,
  type ServerToGmEvents,
  type SessionSnapshot,
  type SessionSummary,
} from "@rpg/shared";
import { type FormEvent, useEffect, useState } from "react";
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
