export default function EmptyState({ title, description, action = null }) {
  return (
    <section className="card state-card" aria-live="polite">
      <h2 className="state-title">{title}</h2>
      {description ? <p className="state-description">{description}</p> : null}
      {action ? <div className="state-actions">{action}</div> : null}
    </section>
  );
}
