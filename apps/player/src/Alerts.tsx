import type { Notify } from "@rpg/shared";

export function Alerts({
  alerts,
  onDismiss,
}: Readonly<{ alerts: Notify[]; onDismiss: (id: Notify["id"]) => void }>) {
  if (alerts.length === 0) return null;
  return (
    <section className="alerts" aria-label="Notifications">
      {alerts.map((alert) => (
        <article
          key={alert.id}
          className={`alert alert--${alert.level}`}
          role={alert.level === "info" ? "status" : "alert"}
        >
          <h2>{alert.title}</h2>
          <p>{alert.body}</p>
          <button type="button" onClick={() => onDismiss(alert.id)}>
            Reçu
          </button>
        </article>
      ))}
    </section>
  );
}
