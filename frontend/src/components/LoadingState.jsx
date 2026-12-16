export default function LoadingState({ message = 'Loading...' }) {
  return (
    <div className="card state-card" role="status" aria-live="polite">
      <div className="loading-pulse">
        <span className="loading-spinner" aria-hidden="true" />
        <span>{message}</span>
      </div>
    </div>
  );
}
