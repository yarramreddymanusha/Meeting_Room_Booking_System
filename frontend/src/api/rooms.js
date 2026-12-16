import { apiRequest } from './client';

export function fetchRooms(minCapacity) {
  return apiRequest('/rooms', {
    method: 'GET',
    params: minCapacity ? { min_capacity: minCapacity } : undefined,
  });
}

export function fetchRoomAvailability({
  roomId,
  minCapacity,
  startAt,
  endAt,
  excludeBookingId,
  attendeeNames,
} = {}) {
  return apiRequest('/availability', {
    method: 'GET',
    params: {
      room_id: roomId || undefined,
      min_capacity: minCapacity || undefined,
      start_at: startAt || undefined,
      end_at: endAt || undefined,
      exclude_booking_id: excludeBookingId || undefined,
      attendee_names:
        Array.isArray(attendeeNames) && attendeeNames.length > 0
          ? attendeeNames
          : undefined,
    },
  });
}
