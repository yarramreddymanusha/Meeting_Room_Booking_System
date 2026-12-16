export default function ErrorState({
  title = 'Something went wrong',
  message = 'Unable to load data right now.',
  onRetry = null,
  action = null,
}) {
  return (
    <section className="card state-card" role="alert">
      <h2 className="state-title">{title}</h2>
      <p className="state-description">{message}</p>
      {(onRetry || action) ? (
        <div className="state-actions">
          {onRetry ? (
            <button type="button" className="btn btn-utility" onClick={onRetry}>
              Retry
            </button>
          ) : null}
          {action}
        </div>
      ) : null}
    </section>
  );
}
