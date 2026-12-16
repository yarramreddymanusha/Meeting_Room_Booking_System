import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { ApiError, apiRequest } from '../api/client';
import {
  extractIstDateAndTimes,
  formatIstDate,
  formatIstTime,
  formatIstTimeRange,
  todayIstDate,
  toIstIsoString,
} from '../utils/datetime';

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
      mutations: {
        retry: false,
      },
    },
  });
}

function LocationDisplay() {
  const location = useLocation();
  return (
    <div data-testid="location-display">
      {location.pathname}
      {location.search}
    </div>
  );
}

function renderApp(initialEntries = ['/']) {
  const queryClient = createTestQueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>
        <App />
        <LocationDisplay />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('IST datetime helpers', () => {
  it('formats dates and time ranges in Asia/Kolkata regardless of local timezone', () => {
    // 2026-12-17T04:30:00Z === 2026-12-17 10:00 IST
    const startUtc = '2026-12-17T04:30:00Z';
    const endUtc = '2026-12-17T05:30:00Z';

    expect(formatIstTime(startUtc)).toBe('10:00');
    expect(formatIstTimeRange(startUtc, endUtc)).toBe('10:00 – 11:00 IST');
    expect(formatIstDate(startUtc)).toContain('2026');
    expect(extractIstDateAndTimes(startUtc, endUtc)).toEqual({
      date: '2026-12-17',
      startTime: '10:00',
      endTime: '11:00',
    });
  });

  it('serializes local date and time to explicit +05:30 ISO strings and computes today IST date', () => {
    expect(toIstIsoString('2026-12-17', '09:15')).toBe('2026-12-17T09:15:00+05:30');
    expect(toIstIsoString('2026-12-17', '09:15:30')).toBe('2026-12-17T09:15:30+05:30');
    expect(() => toIstIsoString('17-12-2026', '09:15')).toThrow();

    // 2026-12-16T19:00:00Z === 2026-12-17T00:30:00+05:30
    expect(todayIstDate(new Date('2026-12-16T19:00:00Z'))).toBe('2026-12-17');
  });
});

describe('API client error normalization', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('normalizes rejected fetch into a network ApiError', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('Failed to fetch'));

    await expect(apiRequest('/dashboard')).rejects.toMatchObject({
      name: 'ApiError',
      status: 0,
      code: 'NETWORK_ERROR',
      isNetworkError: true,
      fields: {},
    });
  });

  it('normalizes structured JSON error envelopes into ApiError with field errors', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse(
        {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Please correct the highlighted fields.',
            fields: {
              attendees: 'Attendees cannot exceed room capacity (8).',
            },
          },
        },
        422,
      ),
    );

    try {
      await apiRequest('/bookings', { method: 'POST', body: {} });
      throw new Error('Expected apiRequest to throw');
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect(error.status).toBe(422);
      expect(error.code).toBe('VALIDATION_ERROR');
      expect(error.message).toBe('Please correct the highlighted fields.');
      expect(error.fields).toEqual({
        attendees: 'Attendees cannot exceed room capacity (8).',
      });
      expect(error.isNetworkError).toBe(false);
    }
  });
});

describe('DashboardPage & NotFoundPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders zero metric values validly and provides Book a room and View bookings links', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse({
        total_rooms: 6,
        todays_bookings: 0,
        occupied_now: 0,
        available_now: 6,
        as_of: '2026-12-16T15:15:00+05:30',
      }),
    );

    renderApp(['/']);

    expect(screen.getByText(/loading dashboard metrics/i)).toBeInTheDocument();

    expect(await screen.findByTestId('metric-total_rooms')).toHaveTextContent('6');
    expect(screen.getByTestId('metric-todays_bookings')).toHaveTextContent('0');
    expect(screen.getByTestId('metric-occupied_now')).toHaveTextContent('0');
    expect(screen.getByTestId('metric-available_now')).toHaveTextContent('6');
    expect(screen.getByText(/auto-refreshes every 45s/i)).toBeInTheDocument();

    const bookLinks = screen.getAllByRole('link', { name: 'Book a room' });
    expect(bookLinks[0]).toHaveAttribute('href', '/bookings/new');
    expect(screen.getByRole('link', { name: 'View bookings' })).toHaveAttribute(
      'href',
      '/bookings',
    );
  });

  it('shows error state with Retry and recovers when retried', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockRejectedValueOnce(new TypeError('Network down'))
      .mockResolvedValueOnce(
        jsonResponse({
          total_rooms: 4,
          todays_bookings: 2,
          occupied_now: 1,
          available_now: 3,
          as_of: '2026-12-16T15:15:00+05:30',
        }),
      );

    renderApp(['/']);

    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText(/unable to load dashboard/i)).toBeInTheDocument();

    fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }));

    expect(await screen.findByTestId('metric-total_rooms')).toHaveTextContent('4');
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it('renders NotFoundPage for unknown routes and navigates back to dashboard', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse({
        total_rooms: 6,
        todays_bookings: 1,
        occupied_now: 0,
        available_now: 6,
        as_of: '2026-12-16T15:15:00+05:30',
      }),
    );

    renderApp(['/unknown/path']);

    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Go to dashboard' }));

    await waitFor(() => {
      expect(screen.getByTestId('location-display')).toHaveTextContent('/');
    });
  });
});

describe('RoomsPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('syncs ?min_capacity= with URL, renders room cards with Book links, and handles empty state', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.includes('min_capacity=20')) {
        return Promise.resolve(jsonResponse([]));
      }
      if (url.includes('min_capacity=8')) {
        return Promise.resolve(
          jsonResponse([
            {
              id: 3,
              name: 'Synergy Room',
              capacity: 8,
              location: 'Floor 2 - East Wing',
              is_active: true,
            },
          ]),
        );
      }
      return Promise.resolve(
        jsonResponse([
          {
            id: 1,
            name: 'Huddle Pod A',
            capacity: 4,
            location: 'Floor 1 - North Wing',
            is_active: true,
          },
          {
            id: 3,
            name: 'Synergy Room',
            capacity: 8,
            location: 'Floor 2 - East Wing',
            is_active: true,
          },
        ]),
      );
    });

    renderApp(['/rooms?min_capacity=8']);

    expect(screen.getByLabelText('Minimum capacity')).toHaveValue(8);
    expect(await screen.findByText('Synergy Room')).toBeInTheDocument();
    expect(screen.getByText('Capacity: 8 seats')).toBeInTheDocument();
    expect(screen.getByText('Location: Floor 2 - East Wing')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Book' })).toHaveAttribute(
      'href',
      '/bookings/new?room_id=3',
    );

    fireEvent.change(screen.getByLabelText('Minimum capacity'), {
      target: { value: '20' },
    });

    expect(await screen.findByText('No rooms match this capacity')).toBeInTheDocument();
    expect(screen.getByTestId('location-display')).toHaveTextContent(
      '/rooms?min_capacity=20',
    );

    const emptyCard = screen.getByText('No rooms match this capacity').closest('section');
    fireEvent.click(within(emptyCard).getByRole('button', { name: 'Clear filter' }));

    expect(await screen.findByText('Huddle Pod A')).toBeInTheDocument();
    expect(screen.getByTestId('location-display')).toHaveTextContent('/rooms');
    expect(fetchSpy).toHaveBeenCalled();
  });

  it('shows Retry on rooms fetch failure', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        jsonResponse(
          {
            error: {
              code: 'SERVICE_UNAVAILABLE',
              message: 'Database temporarily unavailable.',
              fields: {},
            },
          },
          503,
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse([
          {
            id: 1,
            name: 'Huddle Pod A',
            capacity: 4,
            location: 'Floor 1 - North Wing',
            is_active: true,
          },
        ]),
      );

    renderApp(['/rooms']);

    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('Database temporarily unavailable.')).toBeInTheDocument();
    fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Huddle Pod A')).toBeInTheDocument();
  });
});

describe('BookingsPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('syncs ?date= and ?room_id= URL filters, sorts by start_at, and shows conditional Edit/Cancel buttons', async () => {
    const now = Date.now();
    const ongoingStart = new Date(now - 15 * 60 * 1000).toISOString();
    const ongoingEnd = new Date(now + 45 * 60 * 1000).toISOString();
    const upcomingStart = new Date(now + 2 * 60 * 60 * 1000).toISOString();
    const upcomingEnd = new Date(now + 3 * 60 * 60 * 1000).toISOString();

    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.startsWith('/api/rooms')) {
        return Promise.resolve(
          jsonResponse([
            {
              id: 3,
              name: 'Synergy Room',
              capacity: 8,
              location: 'Floor 2 - East Wing',
              is_active: true,
            },
          ]),
        );
      }

      if (url.includes('date=2026-12-20') && url.includes('room_id=3')) {
        return Promise.resolve(jsonResponse([]));
      }

      // Return out-of-order to verify client defensive sort by start_at ASC
      return Promise.resolve(
        jsonResponse([
          {
            id: 20,
            room_id: 3,
            room_name: 'Synergy Room',
            room_capacity: 8,
            room_location: 'Floor 2 - East Wing',
            employee_name: 'Rohan',
            title: 'Upcoming Design Review',
            attendees: 5,
            start_at: upcomingStart,
            end_at: upcomingEnd,
            status: 'active',
          },
          {
            id: 10,
            room_id: 3,
            room_name: 'Synergy Room',
            room_capacity: 8,
            room_location: 'Floor 2 - East Wing',
            employee_name: 'Asha',
            title: 'Ongoing Standup',
            attendees: 4,
            start_at: ongoingStart,
            end_at: ongoingEnd,
            status: 'active',
          },
        ]),
      );
    });

    renderApp(['/bookings']);

    const ongoingHeading = await screen.findByRole('heading', { name: 'Ongoing Standup' });
    const upcomingHeading = screen.getByRole('heading', { name: 'Upcoming Design Review' });

    // Ongoing Standup (earlier start_at) must appear before Upcoming Design Review
    expect(
      Boolean(
        ongoingHeading.compareDocumentPosition(upcomingHeading) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);

    const ongoingCard = ongoingHeading.closest('article');
    expect(within(ongoingCard).getByText('Ongoing')).toBeInTheDocument();
    expect(within(ongoingCard).queryByRole('link', { name: 'Edit' })).not.toBeInTheDocument();
    expect(within(ongoingCard).getByRole('button', { name: 'Cancel' })).toBeInTheDocument();

    const upcomingCard = upcomingHeading.closest('article');
    expect(within(upcomingCard).getByRole('link', { name: 'Edit' })).toHaveAttribute(
      'href',
      '/bookings/20/edit',
    );
    expect(within(upcomingCard).getByRole('button', { name: 'Cancel' })).toBeInTheDocument();

    // Test URL-synced filters -> empty state -> Clear filters
    fireEvent.change(screen.getByLabelText('Date (IST)'), {
      target: { value: '2026-12-20' },
    });
    fireEvent.change(screen.getByLabelText('Room'), {
      target: { value: '3' },
    });

    expect(await screen.findByText('No upcoming bookings')).toBeInTheDocument();
    expect(screen.getByTestId('location-display')).toHaveTextContent(
      '/bookings?date=2026-12-20&room_id=3',
    );

    const emptySection = screen.getByText('No upcoming bookings').closest('section');
    fireEvent.click(within(emptySection).getByRole('button', { name: 'Clear filters' }));

    expect(await screen.findByText('Ongoing Standup')).toBeInTheDocument();
    expect(screen.getByTestId('location-display')).toHaveTextContent('/bookings');
  });

  it('opens Cancel confirmation dialog with booking details and closes on Keep booking or Escape', async () => {
    const now = Date.now();
    const upcomingStart = new Date(now + 2 * 60 * 60 * 1000).toISOString();
    const upcomingEnd = new Date(now + 3 * 60 * 60 * 1000).toISOString();

    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.startsWith('/api/rooms')) {
        return Promise.resolve(jsonResponse([]));
      }
      return Promise.resolve(
        jsonResponse([
          {
            id: 25,
            room_id: 2,
            room_name: 'Focus Room B',
            room_capacity: 6,
            room_location: 'Floor 1 - South Wing',
            employee_name: 'Meera',
            title: 'Architecture Sync',
            attendees: 4,
            start_at: upcomingStart,
            end_at: upcomingEnd,
            status: 'active',
          },
        ]),
      );
    });

    renderApp(['/bookings']);

    expect(await screen.findByRole('heading', { name: 'Architecture Sync' })).toBeInTheDocument();

    // Navbar highlights Bookings link as current page and toggles mobile menu aria-expanded
    const bookingsNavLink = screen.getByRole('link', { name: 'Bookings' });
    expect(bookingsNavLink).toHaveAttribute('aria-current', 'page');

    const toggleBtn = screen.getByRole('button', { name: 'Toggle navigation menu' });
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');

    // Open Cancel dialog
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Cancel booking?')).toBeInTheDocument();
    expect(within(dialog).getByText('Architecture Sync')).toBeInTheDocument();
    expect(within(dialog).getByText(/Focus Room B/)).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Keep booking' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Re-open and verify Escape closes dialog
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows Retry on bookings fetch failure', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockImplementationOnce((input) => {
        if (String(input).startsWith('/api/rooms')) {
          return Promise.resolve(jsonResponse([]));
        }
        return Promise.reject(new TypeError('Server unreachable'));
      })
      .mockImplementationOnce((input) => {
        if (String(input).startsWith('/api/rooms')) {
          return Promise.resolve(jsonResponse([]));
        }
        return Promise.reject(new TypeError('Server unreachable'));
      })
      .mockResolvedValueOnce(jsonResponse([]));

    renderApp(['/bookings']);

    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('Unable to load bookings')).toBeInTheDocument();
    fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('No upcoming bookings')).toBeInTheDocument();
  });
});
