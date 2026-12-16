import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { cancelBooking, fetchBookings } from '../../api/bookings';
import { ApiError } from '../../api/client';
import { fetchRooms } from '../../api/rooms';
import ConfirmDialog from '../../components/ConfirmDialog';
import EmptyState from '../../components/EmptyState';
import ErrorState from '../../components/ErrorState';
import LoadingState from '../../components/LoadingState';
import { formatIstDate, formatIstTimeRange } from '../../utils/datetime';

function isValidIsoDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isPositiveIntegerString(value) {
  return /^[1-9]\d*$/.test(value);
}

export default function BookingsPage() {
  const location = useLocation();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [bookingToCancel, setBookingToCancel] = useState(null);
  const [successMessage, setSuccessMessage] = useState(
    location.state?.successMessage || '',
  );

  useEffect(() => {
    if (location.state?.successMessage) {
      setSuccessMessage(location.state.successMessage);
    }
  }, [location.state]);

  const dateFilter = (searchParams.get('date') || '').trim();
  const roomIdFilter = (searchParams.get('room_id') || '').trim();

  const isDateValid = dateFilter === '' || isValidIsoDate(dateFilter);
  const isRoomIdValid =
    roomIdFilter === '' || isPositiveIntegerString(roomIdFilter);
  const areFiltersValid = isDateValid && isRoomIdValid;

  const { data: rooms = [] } = useQuery({
    queryKey: ['rooms', null],
    queryFn: () => fetchRooms(),
  });

  const {
    data: bookings = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['bookings', dateFilter, roomIdFilter],
    queryFn: () =>
      fetchBookings({
        date: dateFilter || undefined,
        roomId: roomIdFilter ? Number(roomIdFilter) : undefined,
      }),
    enabled: areFiltersValid,
  });

  const cancelMutation = useMutation({
    mutationFn: (bookingId) => cancelBooking(bookingId),
    retry: false,
    onSuccess: async (_data, bookingId) => {
      setBookingToCancel(null);
      setSuccessMessage('Booking cancelled.');
      await queryClient.invalidateQueries({ queryKey: ['bookings'] });
      await queryClient.invalidateQueries({
        queryKey: ['booking', String(bookingId)],
      });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (mutationError) => {
      if (
        mutationError instanceof ApiError &&
        (mutationError.status === 404 || mutationError.status === 409)
      ) {
        queryClient.invalidateQueries({ queryKey: ['bookings'] });
        queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      }
    },
  });

  const sortedBookings = [...bookings].sort(
    (a, b) => Date.parse(a.start_at) - Date.parse(b.start_at),
  );

  const handleFilterChange = (key, value) => {
    const nextParams = new URLSearchParams(searchParams);
    if (value) {
      nextParams.set(key, value);
    } else {
      nextParams.delete(key);
    }
    setSearchParams(nextParams);
  };

  const handleClearFilters = () => {
    setSearchParams({});
  };

  const handleOpenCancelDialog = (booking) => {
    cancelMutation.reset();
    setBookingToCancel(booking);
  };

  const handleCloseCancelDialog = () => {
    if (cancelMutation.isPending) return;
    cancelMutation.reset();
    setBookingToCancel(null);
  };

  const hasActiveFilters = dateFilter !== '' || roomIdFilter !== '';
  const nowMs = Date.now();

  return (
    <section aria-labelledby="bookings-heading">
      <div className="page-header">
        <div>
          <h1 id="bookings-heading" className="page-title">
            Bookings
          </h1>
          <p className="page-subtitle">
            Upcoming and ongoing active bookings sorted chronologically in IST.
          </p>
        </div>

        <div className="page-actions">
          <Link to="/bookings/new" className="btn btn-primary">
            Book a room
          </Link>
        </div>
      </div>

      {successMessage ? (
        <div className="status-banner status-banner-success" role="status">
          <span>{successMessage}</span>
          <button
            type="button"
            className="btn btn-utility"
            onClick={() => setSuccessMessage('')}
          >
            Dismiss
          </button>
        </div>
      ) : null}

      <div className="filter-bar">
        <div className="filter-controls">
          <div className="field-group">
            <label htmlFor="booking-date-filter" className="field-label">
              Date (IST)
            </label>
            <input
              id="booking-date-filter"
              type="date"
              className="field-input"
              value={isDateValid ? dateFilter : ''}
              onChange={(event) => handleFilterChange('date', event.target.value)}
            />
          </div>

          <div className="field-group">
            <label htmlFor="booking-room-filter" className="field-label">
              Room
            </label>
            <select
              id="booking-room-filter"
              className="field-input"
              value={isRoomIdValid ? roomIdFilter : ''}
              onChange={(event) => handleFilterChange('room_id', event.target.value)}
            >
              <option value="">All rooms</option>
              {rooms.map((room) => (
                <option key={room.id} value={String(room.id)}>
                  {room.name} ({room.capacity} seats)
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          type="button"
          className="btn btn-utility"
          onClick={handleClearFilters}
          disabled={!hasActiveFilters}
        >
          Clear filters
        </button>
      </div>

      {!areFiltersValid ? (
        <ErrorState
          title="Invalid booking filters"
          message="The date or room filter in the URL is invalid."
          action={
            <button
              type="button"
              className="btn btn-utility"
              onClick={handleClearFilters}
            >
              Clear filters
            </button>
          }
        />
      ) : isLoading ? (
        <LoadingState message="Loading upcoming bookings..." />
      ) : isError ? (
        <ErrorState
          title="Unable to load bookings"
          message={error?.message || 'Unable to load bookings right now.'}
          onRetry={() => refetch()}
        />
      ) : sortedBookings.length === 0 ? (
        <EmptyState
          title="No upcoming bookings"
          description={
            hasActiveFilters
              ? 'No active bookings match the selected date or room filter.'
              : 'There are no upcoming or ongoing bookings right now.'
          }
          action={
            <>
              {hasActiveFilters ? (
                <button
                  type="button"
                  className="btn btn-utility"
                  onClick={handleClearFilters}
                >
                  Clear filters
                </button>
              ) : null}
              <Link to="/bookings/new" className="btn btn-primary">
                Book a room
              </Link>
            </>
          }
        />
      ) : (
        <div className="booking-list">
          {sortedBookings.map((booking) => {
            const startMs = Date.parse(booking.start_at);
            const endMs = Date.parse(booking.end_at);
            const isOngoing = startMs <= nowMs && nowMs < endMs;
            const canEdit = nowMs < startMs;
            const canCancel = nowMs < endMs;

            return (
              <article key={booking.id} className="card booking-row">
                <div className="booking-main">
                  <div className="booking-title-line">
                    <h2 className="booking-title">{booking.title}</h2>
                    {isOngoing ? (
                      <span className="booking-status-pill">
                        <span className="accent-dot accent-dot-green" aria-hidden="true" />
                        Ongoing
                      </span>
                    ) : null}
                  </div>

                  <div className="booking-details">
                    <span>
                      <strong>{booking.room_name}</strong>
                      {booking.room_location ? ` · ${booking.room_location}` : ''}
                    </span>
                    <span>{formatIstDate(booking.start_at)}</span>
                    <span>{formatIstTimeRange(booking.start_at, booking.end_at)}</span>
                  </div>

                  <p className="booking-submeta">
                    Booked by {booking.employee_name} · {booking.attendees}{' '}
                    {booking.attendees === 1 ? 'attendee' : 'attendees'}
                    {Array.isArray(booking.attendee_names) && booking.attendee_names.length > 0
                      ? ` (${booking.attendee_names.join(', ')})`
                      : ''}
                  </p>
                </div>

                {(canEdit || canCancel) ? (
                  <div className="booking-actions">
                    {canEdit ? (
                      <Link
                        to={`/bookings/${booking.id}/edit`}
                        className="btn btn-utility"
                      >
                        Edit
                      </Link>
                    ) : null}
                    {canCancel ? (
                      <button
                        type="button"
                        className="btn btn-danger-outline"
                        onClick={() => handleOpenCancelDialog(booking)}
                      >
                        Cancel
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(bookingToCancel)}
        title="Cancel booking?"
        confirmLabel="Cancel booking"
        cancelLabel="Keep booking"
        isPending={cancelMutation.isPending}
        errorMessage={cancelMutation.error?.message || ''}
        onCancel={handleCloseCancelDialog}
        onConfirm={() => {
          if (!bookingToCancel || cancelMutation.isPending) return;
          cancelMutation.mutate(bookingToCancel.id);
        }}
      >
        {bookingToCancel ? (
          <>
            <p>
              <strong>{bookingToCancel.title}</strong> in {bookingToCancel.room_name}
            </p>
            <p>
              {formatIstDate(bookingToCancel.start_at)} ·{' '}
              {formatIstTimeRange(bookingToCancel.start_at, bookingToCancel.end_at)}
            </p>
          </>
        ) : null}
      </ConfirmDialog>
    </section>
  );
}
