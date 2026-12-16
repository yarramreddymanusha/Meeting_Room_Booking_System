import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { fetchBooking, updateBooking } from '../../api/bookings';
import { ApiError } from '../../api/client';
import { fetchRooms } from '../../api/rooms';
import ErrorState from '../../components/ErrorState';
import LoadingState from '../../components/LoadingState';
import {
  extractIstDateAndTimes,
  formatIstDate,
  formatIstTimeRange,
} from '../../utils/datetime';
import BookingForm from './BookingForm';

function getNonEditableReason(booking) {
  if (booking.status === 'cancelled') {
    return 'This booking has been cancelled and can no longer be edited.';
  }
  const nowMs = Date.now();
  const endMs = Date.parse(booking.end_at);
  if (nowMs >= endMs) {
    return 'This booking has already completed and can no longer be edited.';
  }
  return 'This booking has already started and can no longer be edited.';
}

export default function EditBookingPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const bookingQuery = useQuery({
    queryKey: ['booking', id],
    queryFn: () => fetchBooking(id),
  });

  const roomsQuery = useQuery({
    queryKey: ['rooms', null],
    queryFn: () => fetchRooms(),
  });

  const updateMutation = useMutation({
    mutationFn: (payload) => updateBooking(id, payload),
    retry: false,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['bookings'] });
      await queryClient.invalidateQueries({ queryKey: ['booking', id] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      navigate('/bookings', {
        state: { successMessage: 'Booking updated successfully.' },
      });
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) {
        queryClient.invalidateQueries({ queryKey: ['bookings'] });
        queryClient.invalidateQueries({ queryKey: ['booking', id] });
        queryClient.invalidateQueries({ queryKey: ['availability'] });
      }
    },
  });

  const isLoading = bookingQuery.isLoading || roomsQuery.isLoading;
  const booking = bookingQuery.data;
  const rooms = roomsQuery.data || [];

  const isBookingNotFound =
    bookingQuery.isError &&
    bookingQuery.error instanceof ApiError &&
    bookingQuery.error.status === 404;

  const isEditable =
    booking &&
    booking.status === 'active' &&
    Date.now() < Date.parse(booking.start_at);

  const shouldRenderForm =
    Boolean(booking) && (isEditable || Boolean(updateMutation.error));

  const extracted = booking
    ? extractIstDateAndTimes(booking.start_at, booking.end_at)
    : { date: '', startTime: '', endTime: '' };

  return (
    <section aria-labelledby="edit-booking-heading">
      <div className="page-header">
        <div>
          <h1 id="edit-booking-heading" className="page-title">
            Edit booking
          </h1>
          <p className="page-subtitle">
            Update an upcoming booking before its start time in Asia/Kolkata (IST).
          </p>
        </div>
      </div>

      {isLoading ? (
        <LoadingState message="Loading booking details..." />
      ) : isBookingNotFound ? (
        <ErrorState
          title="Booking not found"
          message="This booking does not exist or could not be found."
          action={
            <Link to="/bookings" className="btn btn-utility">
              Back to bookings
            </Link>
          }
        />
      ) : bookingQuery.isError || roomsQuery.isError ? (
        <ErrorState
          title="Unable to load booking"
          message={
            bookingQuery.error?.message ||
            roomsQuery.error?.message ||
            'Unable to load booking details right now.'
          }
          onRetry={() => {
            if (bookingQuery.isError) bookingQuery.refetch();
            if (roomsQuery.isError) roomsQuery.refetch();
          }}
          action={
            <Link to="/bookings" className="btn btn-utility">
              Back to bookings
            </Link>
          }
        />
      ) : !shouldRenderForm ? (
        <section className="card state-card">
          <h2 className="state-title">Booking cannot be edited</h2>
          <p className="state-description">{getNonEditableReason(booking)}</p>
          <div className="non-editable-summary">
            <strong>{booking.title}</strong>
            <span>
              {booking.room_name}
              {booking.room_location ? ` · ${booking.room_location}` : ''}
            </span>
            <span>
              {formatIstDate(booking.start_at)} ·{' '}
              {formatIstTimeRange(booking.start_at, booking.end_at)}
            </span>
          </div>
          <div className="state-actions">
            <Link to="/bookings" className="btn btn-utility">
              Back to bookings
            </Link>
          </div>
        </section>
      ) : (
        <BookingForm
          mode="edit"
          bookingId={booking.id}
          rooms={rooms}
          initialValues={{
            employee_name: booking.employee_name,
            title: booking.title,
            room_id: String(booking.room_id),
            date: extracted.date,
            start_time: extracted.startTime,
            end_time: extracted.endTime,
            attendees: String(booking.attendees),
            attendee_names: booking.attendee_names || [],
          }}
          onSubmit={(payload) => updateMutation.mutate(payload)}
          isPending={updateMutation.isPending}
          submitError={updateMutation.error}
          isSubmitDisabled={rooms.length === 0}
          submitLabel="Save changes"
        />
      )}
    </section>
  );
}
