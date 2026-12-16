import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { createBooking } from '../../api/bookings';
import { ApiError } from '../../api/client';
import { fetchRooms } from '../../api/rooms';
import ErrorState from '../../components/ErrorState';
import LoadingState from '../../components/LoadingState';
import { todayIstDate } from '../../utils/datetime';
import BookingForm from './BookingForm';

export default function CreateBookingPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const requestedRoomId = (searchParams.get('room_id') || '').trim();

  const {
    data: rooms = [],
    isLoading: isRoomsLoading,
    isError: isRoomsError,
    error: roomsError,
    refetch: refetchRooms,
  } = useQuery({
    queryKey: ['rooms', null],
    queryFn: () => fetchRooms(),
  });

  const createMutation = useMutation({
    mutationFn: createBooking,
    retry: false,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['bookings'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      navigate('/bookings', {
        state: { successMessage: 'Booking created successfully.' },
      });
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) {
        queryClient.invalidateQueries({ queryKey: ['bookings'] });
        queryClient.invalidateQueries({ queryKey: ['availability'] });
      }
    },
  });

  const matchingRoom = rooms.find(
    (room) => String(room.id) === requestedRoomId,
  );
  const preselectedRoomId = matchingRoom ? String(matchingRoom.id) : '';
  const roomNotice =
    requestedRoomId && !isRoomsLoading && !isRoomsError && !matchingRoom
      ? 'The requested room is unavailable. Please choose an active room.'
      : '';

  return (
    <section aria-labelledby="create-booking-heading">
      <div className="page-header">
        <div>
          <h1 id="create-booking-heading" className="page-title">
            Book a room
          </h1>
          <p className="page-subtitle">
            Reserve an active meeting room in Asia/Kolkata (IST).
          </p>
        </div>
      </div>

      {isRoomsLoading ? (
        <LoadingState message="Loading active rooms..." />
      ) : isRoomsError ? (
        <ErrorState
          title="Unable to load rooms"
          message={roomsError?.message || 'Unable to load active rooms right now.'}
          onRetry={() => refetchRooms()}
          action={
            <Link to="/bookings" className="btn btn-utility">
              Back to bookings
            </Link>
          }
        />
      ) : (
        <BookingForm
          mode="create"
          rooms={rooms}
          initialValues={{
            employee_name: '',
            title: '',
            room_id: preselectedRoomId,
            date: todayIstDate(),
            start_time: '',
            end_time: '',
            attendees: '',
          }}
          onSubmit={(payload) => createMutation.mutate(payload)}
          isPending={createMutation.isPending}
          submitError={createMutation.error}
          isSubmitDisabled={rooms.length === 0}
          submitLabel="Create booking"
          noticeMessage={roomNotice}
        />
      )}
    </section>
  );
}
