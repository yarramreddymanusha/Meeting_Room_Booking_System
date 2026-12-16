import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <section className="card state-card" aria-labelledby="not-found-heading">
      <h1 id="not-found-heading" className="page-title">
        Page not found
      </h1>
      <p className="state-description">
        The link you followed may be outdated or does not match a page in this app.
      </p>
      <div className="state-actions">
        <Link to="/" className="btn btn-primary">
          Go to dashboard
        </Link>
      </div>
    </section>
  );
}
