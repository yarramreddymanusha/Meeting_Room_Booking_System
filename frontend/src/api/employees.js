import { apiRequest } from './client';

export function fetchEmployees() {
  return apiRequest('/employees', {
    method: 'GET',
  });
}
