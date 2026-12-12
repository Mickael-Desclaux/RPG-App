import { useEffect, useState } from "react";

type Health = "pending" | "ok" | "down";

const labels: Record<Health, string> = {
  pending: "Connexion à l'API…",
  ok: "API OK",
  down: "API injoignable",
};

export function App() {
  const [health, setHealth] = useState<Health>("pending");

  useEffect(() => {
    fetch("/api/health")
      .then((response) => setHealth(response.ok ? "ok" : "down"))
      .catch(() => setHealth("down"));
  }, []);

  return (
    <main>
      <h1>RPG-App</h1>
      <p>{labels[health]}</p>
    </main>
  );
}
