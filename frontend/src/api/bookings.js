import { apiRequest } from './client';

export function fetchBookings({ date, roomId } = {}) {
  return apiRequest('/bookings', {
    method: 'GET',
    params: {
      date: date || undefined,
      room_id: roomId || undefined,
    },
  });
}

export function fetchBooking(id) {
  return apiRequest(`/bookings/${id}`, {
    method: 'GET',
  });
}

export function createBooking(payload) {
  return apiRequest('/bookings', {
    method: 'POST',
    body: payload,
  });
}

export function updateBooking(id, payload) {
  return apiRequest(`/bookings/${id}`, {
    method: 'PUT',
    body: payload,
  });
}

export function cancelBooking(id) {
  return apiRequest(`/bookings/${id}/cancel`, {
    method: 'POST',
  });
}
