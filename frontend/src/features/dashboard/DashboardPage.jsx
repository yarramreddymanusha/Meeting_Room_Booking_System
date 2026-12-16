import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { fetchDashboard } from '../../api/dashboard';
import ErrorState from '../../components/ErrorState';
import LoadingState from '../../components/LoadingState';
import { formatIstDate, formatIstTime } from '../../utils/datetime';

export default function DashboardPage() {
  const {
    data,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['dashboard'],
    queryFn: fetchDashboard,
    refetchInterval: 45000,
  });

  const metrics = data
    ? [
        {
          key: 'total_rooms',
          label: 'Total rooms',
          value: data.total_rooms ?? 0,
          hint: 'Active meeting rooms',
          dotClass: 'accent-dot-sky',
        },
        {
          key: 'todays_bookings',
          label: "Today's bookings",
          value: data.todays_bookings ?? 0,
          hint: 'Active bookings scheduled today (IST)',
          dotClass: 'accent-dot-teal',
        },
        {
          key: 'occupied_now',
          label: 'Occupied now',
          value: data.occupied_now ?? 0,
          hint: 'Rooms currently in a meeting',
          dotClass: 'accent-dot-orange',
        },
        {
          key: 'available_now',
          label: 'Available now',
          value: data.available_now ?? 0,
          hint: 'Rooms free right now',
          dotClass: 'accent-dot-green',
        },
      ]
    : [];

  return (
    <section aria-labelledby="dashboard-heading">
      <div className="page-header">
        <div>
          <h1 id="dashboard-heading" className="page-title">
            Dashboard
          </h1>
          <p className="page-subtitle">
            Today&apos;s meeting rooms and booking figures in Asia/Kolkata (IST).
          </p>
        </div>

        <div className="page-actions">
          <Link to="/bookings" className="btn btn-secondary">
            View bookings
          </Link>
          <Link to="/bookings/new" className="btn btn-primary">
            Book a room
          </Link>
        </div>
      </div>

      {isLoading ? (
        <LoadingState message="Loading dashboard metrics..." />
      ) : isError ? (
        <ErrorState
          title="Unable to load dashboard"
          message={error?.message || 'Unable to load dashboard metrics right now.'}
          onRetry={() => refetch()}
        />
      ) : (
        <>
          <div className="metric-grid">
            {metrics.map((metric) => (
              <article key={metric.key} className="card-elevated metric-card">
                <div className="metric-header">
                  <span className={`accent-dot ${metric.dotClass}`} aria-hidden="true" />
                  <span className="metric-label">{metric.label}</span>
                </div>
                <p className="metric-value" data-testid={`metric-${metric.key}`}>
                  {metric.value}
                </p>
                <p className="metric-hint">{metric.hint}</p>
              </article>
            ))}
          </div>

          {data?.as_of ? (
            <p className="dashboard-meta">
              As of {formatIstDate(data.as_of)} at {formatIstTime(data.as_of)} IST · Auto-refreshes every 45s
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}
