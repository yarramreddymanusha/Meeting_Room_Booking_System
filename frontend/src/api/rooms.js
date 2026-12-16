import { apiRequest } from './client';

export function fetchRooms(minCapacity) {
  return apiRequest('/rooms', {
    method: 'GET',
    params: minCapacity ? { min_capacity: minCapacity } : undefined,
  });
}
