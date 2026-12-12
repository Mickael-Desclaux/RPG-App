import {
  GM_NAMESPACE,
  GM_UNAUTHORIZED,
  type GmAuth,
  type GmToServerEvents,
  type ServerToGmEvents,
} from "@rpg/shared";
import { type FormEvent, useEffect, useState } from "react";
import { io, type Socket } from "socket.io-client";

const PASSWORD_KEY = "rpg-gm-password";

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

  useEffect(() => {
    if (password === null) return;
    setStatus("connecting");
    const socket: Socket<ServerToGmEvents, GmToServerEvents> = io(GM_NAMESPACE, {
      auth: { password } satisfies GmAuth,
    });
    socket.on("connect", () => {
      localStorage.setItem(PASSWORD_KEY, password);
      setStatus("connected");
    });
    socket.on("disconnect", () => setStatus("connecting"));
    socket.on("connect_error", (cause) => {
      if (cause.message !== GM_UNAUTHORIZED) return setStatus("unreachable");
      localStorage.removeItem(PASSWORD_KEY);
      setError("Mot de passe incorrect.");
      setPassword(null);
    });
    return () => {
      socket.disconnect();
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
    </main>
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
