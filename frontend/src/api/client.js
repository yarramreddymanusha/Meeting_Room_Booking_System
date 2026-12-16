const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');

export class ApiError extends Error {
  constructor({
    status = 0,
    code = 'API_ERROR',
    message = 'Request failed.',
    fields = {},
    alternativeRooms = [],
    unavailableAttendees = [],
    isNetworkError = false,
  }) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fields = fields && typeof fields === 'object' ? fields : {};
    this.alternativeRooms = Array.isArray(alternativeRooms) ? alternativeRooms : [];
    this.unavailableAttendees = Array.isArray(unavailableAttendees)
      ? unavailableAttendees
      : [];
    this.isNetworkError = isNetworkError;
  }
}

function buildUrl(path, params) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const base = `${API_BASE_URL}${normalizedPath}`;
  if (!params) return base;

  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item !== undefined && item !== null && item !== '') {
          search.append(key, String(item));
        }
      }
    } else if (value !== undefined && value !== null && value !== '') {
      search.set(key, String(value));
    }
  }
  const query = search.toString();
  return query ? `${base}?${query}` : base;
}

export async function apiRequest(path, options = {}) {
  const { params, headers = {}, body, ...restOptions } = options;
  const url = buildUrl(path, params);

  const requestHeaders = {
    Accept: 'application/json',
    ...headers,
  };

  let serializedBody = body;
  if (body !== undefined && body !== null && typeof body !== 'string') {
    requestHeaders['Content-Type'] = 'application/json';
    serializedBody = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(url, {
      ...restOptions,
      headers: requestHeaders,
      body: serializedBody,
    });
  } catch {
    throw new ApiError({
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Unable to reach the server. Please check your connection and try again.',
      fields: {},
      isNetworkError: true,
    });
  }

  const rawText = await response.text();
  let parsed = null;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    if (parsed && parsed.error && typeof parsed.error === 'object') {
      throw new ApiError({
        status: response.status,
        code: parsed.error.code || 'API_ERROR',
        message: parsed.error.message || `Request failed with status ${response.status}.`,
        fields: parsed.error.fields || {},
        alternativeRooms: parsed.error.alternative_rooms || [],
        unavailableAttendees: parsed.error.unavailable_attendees || [],
        isNetworkError: false,
      });
    }

    throw new ApiError({
      status: response.status,
      code: 'HTTP_ERROR',
      message:
        (parsed && typeof parsed.message === 'string' && parsed.message) ||
        `Request failed with status ${response.status}.`,
      fields: {},
      isNetworkError: false,
    });
  }

  return parsed;
}
