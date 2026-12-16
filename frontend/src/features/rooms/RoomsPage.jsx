import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { fetchRooms } from '../../api/rooms';
import EmptyState from '../../components/EmptyState';
import ErrorState from '../../components/ErrorState';
import LoadingState from '../../components/LoadingState';

function isPositiveIntegerString(value) {
  return /^[1-9]\d*$/.test(value);
}

export default function RoomsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlMinCapacity = searchParams.get('min_capacity') || '';
  const [capacityInput, setCapacityInput] = useState(urlMinCapacity);

  useEffect(() => {
    setCapacityInput(urlMinCapacity);
  }, [urlMinCapacity]);

  const trimmedInput = capacityInput.trim();
  const hasInvalidInput =
    trimmedInput !== '' && !isPositiveIntegerString(trimmedInput);

  const trimmedUrlParam = urlMinCapacity.trim();
  const isUrlParamValid =
    trimmedUrlParam === '' || isPositiveIntegerString(trimmedUrlParam);
  const activeMinCapacity =
    isUrlParamValid && trimmedUrlParam !== '' ? Number(trimmedUrlParam) : null;

  const {
    data: rooms = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['rooms', activeMinCapacity],
    queryFn: () => fetchRooms(activeMinCapacity),
    enabled: isUrlParamValid,
  });

  const handleCapacityChange = (event) => {
    const nextValue = event.target.value;
    setCapacityInput(nextValue);

    const nextTrimmed = nextValue.trim();
    if (nextTrimmed === '') {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('min_capacity');
      setSearchParams(nextParams);
      return;
    }

    if (isPositiveIntegerString(nextTrimmed)) {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.set('min_capacity', nextTrimmed);
      setSearchParams(nextParams);
    }
  };

  const handleClearFilter = () => {
    setCapacityInput('');
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('min_capacity');
    setSearchParams(nextParams);
  };

  const hasAnyFilter = trimmedInput !== '' || trimmedUrlParam !== '';

  return (
    <section aria-labelledby="rooms-heading">
      <div className="page-header">
        <div>
          <h1 id="rooms-heading" className="page-title">
            Rooms
          </h1>
          <p className="page-subtitle">
            Browse active meeting rooms and filter by minimum seating capacity.
          </p>
        </div>
      </div>

      <div className="filter-bar">
        <div className="filter-controls">
          <div className="field-group">
            <label htmlFor="min-capacity-input" className="field-label">
              Minimum capacity
            </label>
            <input
              id="min-capacity-input"
              type="number"
              min="1"
              step="1"
              inputMode="numeric"
              placeholder="Any size"
              className="field-input"
              value={capacityInput}
              onChange={handleCapacityChange}
              aria-invalid={hasInvalidInput || !isUrlParamValid ? 'true' : 'false'}
              aria-describedby={
                hasInvalidInput || !isUrlParamValid ? 'min-capacity-error' : undefined
              }
            />
            {hasInvalidInput || !isUrlParamValid ? (
              <span id="min-capacity-error" className="field-error" role="alert">
                Minimum capacity must be a whole number of at least 1.
              </span>
            ) : null}
          </div>
        </div>

        <button
          type="button"
          className="btn btn-utility"
          onClick={handleClearFilter}
          disabled={!hasAnyFilter}
        >
          Clear filter
        </button>
      </div>

      {!isUrlParamValid ? (
        <ErrorState
          title="Invalid capacity filter"
          message="Minimum capacity in the URL must be a positive whole number."
          action={
            <button
              type="button"
              className="btn btn-utility"
              onClick={handleClearFilter}
            >
              Clear filter
            </button>
          }
        />
      ) : isLoading ? (
        <LoadingState message="Loading active rooms..." />
      ) : isError ? (
        <ErrorState
          title="Unable to load rooms"
          message={error?.message || 'Unable to fetch active rooms right now.'}
          onRetry={() => refetch()}
        />
      ) : rooms.length === 0 ? (
        <EmptyState
          title="No rooms match this capacity"
          description="Try lowering the minimum capacity or clearing the filter to view all active rooms."
          action={
            hasAnyFilter ? (
              <button
                type="button"
                className="btn btn-utility"
                onClick={handleClearFilter}
              >
                Clear filter
              </button>
            ) : null
          }
        />
      ) : (
        <div className="room-grid">
          {rooms.map((room) => (
            <article key={room.id} className="card room-card">
              <div>
                <h2 className="room-card-title">{room.name}</h2>
                <div className="room-meta-list">
                  <span>Capacity: {room.capacity} seats</span>
                  <span>Location: {room.location}</span>
                </div>
              </div>

              <div className="room-card-footer">
                <Link
                  to={`/bookings/new?room_id=${room.id}`}
                  className="btn btn-utility"
                >
                  Book
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
