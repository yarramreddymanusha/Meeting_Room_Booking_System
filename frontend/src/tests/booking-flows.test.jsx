import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';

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

function renderApp(initialEntries = ['/bookings/new']) {
  const queryClient = createTestQueryClient();
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

  const utils = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>
        <App />
        <LocationDisplay />
      </MemoryRouter>
    </QueryClientProvider>,
  );

  return { ...utils, queryClient, invalidateSpy };
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const SAMPLE_ROOMS = [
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
];

describe('BookingForm & CreateBookingPage (T031, T032)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('preselects room from ?room_id= and disables submit when no active rooms exist', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(jsonResponse(SAMPLE_ROOMS));

    const firstRender = renderApp(['/bookings/new?room_id=3']);

    const roomSelect = await screen.findByLabelText('Room');
    expect(roomSelect).toHaveValue('3');
    expect(screen.getByText(/Room capacity: 8 seats/)).toBeInTheDocument();

    firstRender.unmount();

    // Empty rooms state disables submit
    vi.restoreAllMocks();
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(jsonResponse([]));

    renderApp(['/bookings/new']);
    expect(
      await screen.findByText(/No active rooms are available/i),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create booking' })).toBeDisabled();
  });

  it('validates trimmed fields, strict integer/capacity attendees, end > start, and non-past start time client-side', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.startsWith('/api/rooms')) {
        return Promise.resolve(jsonResponse(SAMPLE_ROOMS));
      }
      return Promise.resolve(jsonResponse([]));
    });

    renderApp(['/bookings/new?room_id=3']);

    await screen.findByLabelText('Room');

    fireEvent.change(screen.getByLabelText('Employee name'), {
      target: { value: '   ' },
    });
    fireEvent.change(screen.getByLabelText('Meeting title'), {
      target: { value: '   ' },
    });
    fireEvent.change(screen.getByLabelText('Date (IST)'), {
      target: { value: '2020-01-01' },
    });
    fireEvent.change(screen.getByLabelText('Start time (IST)'), {
      target: { value: '11:00' },
    });
    fireEvent.change(screen.getByLabelText('End time (IST)'), {
      target: { value: '10:00' },
    });
    fireEvent.change(screen.getByLabelText('Attendees'), {
      target: { value: '2.5' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Create booking' }));

    expect(await screen.findByText('Employee name is required.')).toBeInTheDocument();
    expect(screen.getByText('Meeting title is required.')).toBeInTheDocument();
    expect(screen.getByText('Start time cannot be in the past (IST).')).toBeInTheDocument();
    expect(screen.getByText('End time must be after start time.')).toBeInTheDocument();
    expect(screen.getByText('Attendees must be a whole number.')).toBeInTheDocument();

    // Out-of-capacity whole number rejected
    fireEvent.change(screen.getByLabelText('Attendees'), {
      target: { value: '9' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create booking' }));
    expect(
      await screen.findByText('Attendees cannot exceed room capacity (8).'),
    ).toBeInTheDocument();

    // No POST /api/bookings should have been sent
    expect(
      fetchSpy.mock.calls.some(
        ([url, init]) => String(url) === '/api/bookings' && init?.method === 'POST',
      ),
    ).toBe(false);
  });

  it('creates booking on 201, invalidates bookings & dashboard, and redirects with confirmation banner', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input);
      if (url.startsWith('/api/rooms')) {
        return Promise.resolve(jsonResponse(SAMPLE_ROOMS));
      }
      if (url === '/api/bookings' && init?.method === 'POST') {
        return Promise.resolve(
          jsonResponse(
            {
              id: 41,
              room_id: 3,
              room_name: 'Synergy Room',
              room_capacity: 8,
              room_location: 'Floor 2 - East Wing',
              employee_name: 'Asha',
              title: 'Sprint planning',
              attendees: 6,
              start_at: '2099-12-17T10:00:00+05:30',
              end_at: '2099-12-17T11:00:00+05:30',
              status: 'active',
            },
            201,
          ),
        );
      }
      if (url.startsWith('/api/bookings')) {
        return Promise.resolve(
          jsonResponse([
            {
              id: 41,
              room_id: 3,
              room_name: 'Synergy Room',
              room_capacity: 8,
              room_location: 'Floor 2 - East Wing',
              employee_name: 'Asha',
              title: 'Sprint planning',
              attendees: 6,
              start_at: '2099-12-17T10:00:00+05:30',
              end_at: '2099-12-17T11:00:00+05:30',
              status: 'active',
            },
          ]),
        );
      }
      return Promise.resolve(jsonResponse([]));
    });

    const { invalidateSpy } = renderApp(['/bookings/new?room_id=3']);

    await screen.findByLabelText('Room');

    fireEvent.change(screen.getByLabelText('Employee name'), {
      target: { value: '  Asha  ' },
    });
    fireEvent.change(screen.getByLabelText('Meeting title'), {
      target: { value: '  Sprint planning  ' },
    });
    fireEvent.change(screen.getByLabelText('Date (IST)'), {
      target: { value: '2099-12-17' },
    });
    fireEvent.change(screen.getByLabelText('Start time (IST)'), {
      target: { value: '10:00' },
    });
    fireEvent.change(screen.getByLabelText('End time (IST)'), {
      target: { value: '11:00' },
    });
    fireEvent.change(screen.getByLabelText('Attendees'), {
      target: { value: '6' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Create booking' }));

    expect(await screen.findByText('Booking created successfully.')).toBeInTheDocument();
    expect(screen.getByTestId('location-display')).toHaveTextContent('/bookings');
    expect(await screen.findByRole('heading', { name: 'Sprint planning' })).toBeInTheDocument();

    const postCall = fetchSpy.mock.calls.find(
      ([url, init]) => url === '/api/bookings' && init?.method === 'POST',
    );
    expect(JSON.parse(postCall[1].body)).toEqual({
      room_id: 3,
      employee_name: 'Asha',
      title: 'Sprint planning',
      attendees: 6,
      start_at: '2099-12-17T10:00:00+05:30',
      end_at: '2099-12-17T11:00:00+05:30',
    });

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['bookings'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['dashboard'] });
  });

  it('retains values on 409, 422, and network drop (unknown outcome) without auto-retrying, and locks double-click submit', async () => {
    let resolveDeferredPost;
    let postCount = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input);
      if (url.startsWith('/api/rooms')) {
        return Promise.resolve(jsonResponse(SAMPLE_ROOMS));
      }
      if (url === '/api/bookings' && init?.method === 'POST') {
        postCount += 1;
        if (postCount === 1) {
          return new Promise((resolve) => {
            resolveDeferredPost = resolve;
          });
        }
        if (postCount === 2) {
          return Promise.resolve(
            jsonResponse(
              {
                error: {
                  code: 'VALIDATION_ERROR',
                  message: 'Please correct the highlighted fields.',
                  fields: {
                    title: 'Title violates server validation.',
                  },
                },
              },
              422,
            ),
          );
        }
        return Promise.reject(new TypeError('Failed to fetch'));
      }
      return Promise.resolve(jsonResponse([]));
    });

    const { invalidateSpy } = renderApp(['/bookings/new?room_id=3']);

    await screen.findByLabelText('Room');

    fireEvent.change(screen.getByLabelText('Employee name'), {
      target: { value: 'Asha' },
    });
    fireEvent.change(screen.getByLabelText('Meeting title'), {
      target: { value: 'Roadmap sync' },
    });
    fireEvent.change(screen.getByLabelText('Date (IST)'), {
      target: { value: '2099-12-17' },
    });
    fireEvent.change(screen.getByLabelText('Start time (IST)'), {
      target: { value: '14:00' },
    });
    fireEvent.change(screen.getByLabelText('End time (IST)'), {
      target: { value: '15:00' },
    });
    fireEvent.change(screen.getByLabelText('Attendees'), {
      target: { value: '5' },
    });

    // Double-click while pending must trigger only 1 POST
    const submitBtn = screen.getByRole('button', { name: 'Create booking' });
    fireEvent.click(submitBtn);
    fireEvent.click(submitBtn);

    const savingBtn = await screen.findByRole('button', { name: 'Saving...' });
    expect(savingBtn).toBeDisabled();
    fireEvent.click(savingBtn);

    await waitFor(() => expect(postCount).toBe(1));
    expect(screen.getByLabelText('Employee name')).toBeDisabled();

    // Resolve first request as 409 BOOKING_CONFLICT
    resolveDeferredPost(
      jsonResponse(
        {
          error: {
            code: 'BOOKING_CONFLICT',
            message: 'Room is already booked for that time slot.',
            fields: {},
          },
        },
        409,
      ),
    );

    expect(
      await screen.findByText('Room is already booked for that time slot.'),
    ).toBeInTheDocument();
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['bookings'] });
    expect(screen.getByLabelText('Employee name')).toHaveValue('Asha');
    expect(screen.getByLabelText('Meeting title')).toHaveValue('Roadmap sync');
    expect(screen.getByLabelText('Attendees')).toHaveValue('5');

    // Submit again -> 422 field error retains all values
    fireEvent.click(screen.getByRole('button', { name: 'Create booking' }));
    expect(
      await screen.findByText('Title violates server validation.'),
    ).toBeInTheDocument();
    expect(postCount).toBe(2);
    expect(screen.getByLabelText('Meeting title')).toHaveValue('Roadmap sync');

    // Submit again -> network drop shows unknown outcome without auto-retry
    fireEvent.click(screen.getByRole('button', { name: 'Create booking' }));
    expect(
      await screen.findByText(/booking status is unknown — please check Bookings/i),
    ).toBeInTheDocument();
    expect(postCount).toBe(3);
    expect(screen.getByLabelText('Employee name')).toHaveValue('Asha');
  });
});

describe('EditBookingPage (T033)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('prefills editable booking, saves changes via PUT, invalidates caches, and redirects', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input);
      if (url.startsWith('/api/rooms')) {
        return Promise.resolve(jsonResponse(SAMPLE_ROOMS));
      }
      if (url === '/api/bookings/12' && (!init || init.method === 'GET')) {
        return Promise.resolve(
          jsonResponse({
            id: 12,
            room_id: 3,
            room_name: 'Synergy Room',
            room_capacity: 8,
            room_location: 'Floor 2 - East Wing',
            employee_name: 'Asha',
            title: 'Sprint planning',
            attendees: 6,
            start_at: '2099-12-17T10:00:00+05:30',
            end_at: '2099-12-17T11:00:00+05:30',
            status: 'active',
          }),
        );
      }
      if (url === '/api/bookings/12' && init?.method === 'PUT') {
        return Promise.resolve(
          jsonResponse({
            id: 12,
            room_id: 3,
            room_name: 'Synergy Room',
            room_capacity: 8,
            room_location: 'Floor 2 - East Wing',
            employee_name: 'Asha',
            title: 'Sprint planning updated',
            attendees: 7,
            start_at: '2099-12-17T10:00:00+05:30',
            end_at: '2099-12-17T11:30:00+05:30',
            status: 'active',
          }),
        );
      }
      return Promise.resolve(jsonResponse([]));
    });

    const { invalidateSpy } = renderApp(['/bookings/12/edit']);

    expect(await screen.findByLabelText('Employee name')).toHaveValue('Asha');
    expect(screen.getByLabelText('Meeting title')).toHaveValue('Sprint planning');
    expect(screen.getByLabelText('Room')).toHaveValue('3');
    expect(screen.getByLabelText('Date (IST)')).toHaveValue('2099-12-17');
    expect(screen.getByLabelText('Start time (IST)')).toHaveValue('10:00');
    expect(screen.getByLabelText('End time (IST)')).toHaveValue('11:00');
    expect(screen.getByLabelText('Attendees')).toHaveValue('6');

    fireEvent.change(screen.getByLabelText('Meeting title'), {
      target: { value: 'Sprint planning updated' },
    });
    fireEvent.change(screen.getByLabelText('End time (IST)'), {
      target: { value: '11:30' },
    });
    fireEvent.change(screen.getByLabelText('Attendees'), {
      target: { value: '7' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Booking updated successfully.')).toBeInTheDocument();
    expect(screen.getByTestId('location-display')).toHaveTextContent('/bookings');
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['bookings'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['booking', '12'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['dashboard'] });

    const putCall = fetchSpy.mock.calls.find(
      ([url, init]) => url === '/api/bookings/12' && init?.method === 'PUT',
    );
    expect(JSON.parse(putCall[1].body)).toMatchObject({
      title: 'Sprint planning updated',
      attendees: 7,
      end_at: '2099-12-17T11:30:00+05:30',
    });
  });

  it('blocks editing for ongoing or cancelled bookings and handles 404 not found', async () => {
    const now = Date.now();
    const ongoingStart = new Date(now - 10 * 60 * 1000).toISOString();
    const ongoingEnd = new Date(now + 50 * 60 * 1000).toISOString();

    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.startsWith('/api/rooms')) {
        return Promise.resolve(jsonResponse(SAMPLE_ROOMS));
      }
      if (url === '/api/bookings/55') {
        return Promise.resolve(
          jsonResponse({
            id: 55,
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
          }),
        );
      }
      return Promise.resolve(
        jsonResponse(
          {
            error: {
              code: 'NOT_FOUND',
              message: 'Booking not found.',
              fields: {},
            },
          },
          404,
        ),
      );
    });

    const firstEditRender = renderApp(['/bookings/55/edit']);

    expect(
      await screen.findByRole('heading', { name: 'Booking cannot be edited' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/already started/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to bookings' })).toHaveAttribute(
      'href',
      '/bookings',
    );

    firstEditRender.unmount();

    renderApp(['/bookings/999/edit']);
    expect(
      await screen.findByRole('heading', { name: 'Booking not found' }),
    ).toBeInTheDocument();
  });

  it('preserves edited values and displays 409 error when save conflicts or booking starts while open', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input);
      if (url.startsWith('/api/rooms')) {
        return Promise.resolve(jsonResponse(SAMPLE_ROOMS));
      }
      if (url === '/api/bookings/12' && (!init || init.method === 'GET')) {
        return Promise.resolve(
          jsonResponse({
            id: 12,
            room_id: 3,
            room_name: 'Synergy Room',
            room_capacity: 8,
            room_location: 'Floor 2 - East Wing',
            employee_name: 'Asha',
            title: 'Sprint planning',
            attendees: 6,
            start_at: '2099-12-17T10:00:00+05:30',
            end_at: '2099-12-17T11:00:00+05:30',
            status: 'active',
          }),
        );
      }
      if (url === '/api/bookings/12' && init?.method === 'PUT') {
        return Promise.resolve(
          jsonResponse(
            {
              error: {
                code: 'INVALID_BOOKING_STATE',
                message: 'Bookings cannot be edited after they have started.',
                fields: {},
              },
            },
            409,
          ),
        );
      }
      return Promise.resolve(jsonResponse([]));
    });

    renderApp(['/bookings/12/edit']);

    const titleInput = await screen.findByLabelText('Meeting title');
    fireEvent.change(titleInput, { target: { value: 'Edited title kept' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(
      await screen.findByText('Bookings cannot be edited after they have started.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Meeting title')).toHaveValue('Edited title kept');
  });
});

describe('BookingsPage Cancel Mutation Flow (T034)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('keeps booking without request on Keep booking, cancels on Cancel booking, and handles 409 refresh', async () => {
    let bookingsList = [
      {
        id: 71,
        room_id: 3,
        room_name: 'Synergy Room',
        room_capacity: 8,
        room_location: 'Floor 2 - East Wing',
        employee_name: 'Asha',
        title: 'Weekly Sync',
        attendees: 4,
        start_at: '2099-12-17T10:00:00+05:30',
        end_at: '2099-12-17T11:00:00+05:30',
        status: 'active',
      },
      {
        id: 72,
        room_id: 1,
        room_name: 'Huddle Pod A',
        room_capacity: 4,
        room_location: 'Floor 1 - North Wing',
        employee_name: 'Rohan',
        title: 'Already Cancelled Elsewhere',
        attendees: 2,
        start_at: '2099-12-18T10:00:00+05:30',
        end_at: '2099-12-18T11:00:00+05:30',
        status: 'active',
      },
    ];

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input);
      if (url.startsWith('/api/rooms')) {
        return Promise.resolve(jsonResponse(SAMPLE_ROOMS));
      }
      if (url === '/api/bookings/71/cancel' && init?.method === 'POST') {
        bookingsList = bookingsList.filter((b) => b.id !== 71);
        return Promise.resolve(
          jsonResponse({ ...bookingsList[0], id: 71, status: 'cancelled' }),
        );
      }
      if (url === '/api/bookings/72/cancel' && init?.method === 'POST') {
        bookingsList = [];
        return Promise.resolve(
          jsonResponse(
            {
              error: {
                code: 'INVALID_BOOKING_STATE',
                message: 'Booking is already cancelled.',
                fields: {},
              },
            },
            409,
          ),
        );
      }
      if (url.startsWith('/api/bookings')) {
        return Promise.resolve(jsonResponse(bookingsList));
      }
      return Promise.resolve(jsonResponse([]));
    });

    const { invalidateSpy } = renderApp(['/bookings']);

    expect(await screen.findByRole('heading', { name: 'Weekly Sync' })).toBeInTheDocument();

    // Click Cancel on Weekly Sync -> Keep booking sends no POST
    const weeklyCard = screen.getByRole('heading', { name: 'Weekly Sync' }).closest('article');
    fireEvent.click(within(weeklyCard).getByRole('button', { name: 'Cancel' }));
    const dialog1 = screen.getByRole('dialog');
    fireEvent.click(within(dialog1).getByRole('button', { name: 'Keep booking' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(
      fetchSpy.mock.calls.filter(([, init]) => init?.method === 'POST'),
    ).toHaveLength(0);

    // Click Cancel -> confirm Cancel booking
    fireEvent.click(within(weeklyCard).getByRole('button', { name: 'Cancel' }));
    const dialog2 = screen.getByRole('dialog');
    fireEvent.click(within(dialog2).getByRole('button', { name: 'Cancel booking' }));

    expect(await screen.findByText('Booking cancelled.')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Weekly Sync' })).not.toBeInTheDocument();
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['bookings'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['booking', '71'] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['dashboard'] });

    // Cancel second booking -> 409 error shown in dialog and list refreshes cleanly
    const secondCard = screen
      .getByRole('heading', { name: 'Already Cancelled Elsewhere' })
      .closest('article');
    fireEvent.click(within(secondCard).getByRole('button', { name: 'Cancel' }));
    const dialog3 = screen.getByRole('dialog');
    fireEvent.click(within(dialog3).getByRole('button', { name: 'Cancel booking' }));

    expect(
      await within(dialog3).findByText('Booking is already cancelled.'),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.queryByRole('heading', { name: 'Already Cancelled Elsewhere' }),
      ).not.toBeInTheDocument();
    });
  });
});

describe('Alternative Room Suggestions', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  const THREE_ROOMS = [
    ...SAMPLE_ROOMS,
    {
      id: 5,
      name: 'Boardroom',
      capacity: 16,
      location: 'Floor 3 - Executive Suite',
      is_active: true,
    },
  ];

  it('suggests larger rooms when attendees exceed selected room capacity and switches on click', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(jsonResponse(THREE_ROOMS));

    renderApp(['/bookings/new?room_id=1']);
    await screen.findByLabelText('Room');

    fireEvent.change(screen.getByLabelText('Attendees'), {
      target: { value: '6' },
    });

    const region = await screen.findByRole('region', {
      name: 'Alternative room suggestions',
    });
    expect(
      within(region).getByText("6 attendees exceed Huddle Pod A's capacity (4 seats)."),
    ).toBeInTheDocument();
    expect(
      within(region).getByRole('button', { name: /Synergy Room/i }),
    ).toBeInTheDocument();
    expect(
      within(region).getByRole('button', { name: /Boardroom/i }),
    ).toBeInTheDocument();

    fireEvent.click(within(region).getByRole('button', { name: /Synergy Room/i }));
    expect(screen.getByLabelText('Room')).toHaveValue('3');
    expect(
      screen.queryByRole('region', { name: 'Alternative room suggestions' }),
    ).not.toBeInTheDocument();

    // When attendees exceed all active rooms, show clear no-room message
    fireEvent.change(screen.getByLabelText('Attendees'), {
      target: { value: '30' },
    });
    const noRoomRegion = await screen.findByRole('region', {
      name: 'Alternative room suggestions',
    });
    expect(
      within(noRoomRegion).getByText('No active rooms accommodate 30 attendees.'),
    ).toBeInTheDocument();
  });

  it('proactively suggests available rooms when selected room has a time conflict', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.startsWith('/api/rooms')) {
        return Promise.resolve(jsonResponse(THREE_ROOMS));
      }
      if (url.startsWith('/api/availability')) {
        if (url.includes('room_id=1')) {
          return Promise.resolve(
            jsonResponse({
              selected_room_id: 1,
              selected_room_active: true,
              selected_room_capacity: 4,
              selected_room_available: false,
              unavailability_reason: 'time_conflict',
              alternatives: [THREE_ROOMS[1]],
            }),
          );
        }
        return Promise.resolve(
          jsonResponse({
            selected_room_id: 3,
            selected_room_active: true,
            selected_room_capacity: 8,
            selected_room_available: true,
            unavailability_reason: null,
            alternatives: [],
          }),
        );
      }
      return Promise.resolve(jsonResponse([]));
    });

    renderApp(['/bookings/new?room_id=1']);
    await screen.findByLabelText('Room');

    fireEvent.change(screen.getByLabelText('Date (IST)'), {
      target: { value: '2099-12-17' },
    });
    fireEvent.change(screen.getByLabelText('Start time (IST)'), {
      target: { value: '10:00' },
    });
    fireEvent.change(screen.getByLabelText('End time (IST)'), {
      target: { value: '11:00' },
    });
    fireEvent.change(screen.getByLabelText('Attendees'), {
      target: { value: '4' },
    });

    const region = await screen.findByRole('region', {
      name: 'Alternative room suggestions',
    });
    expect(
      within(region).getByText('Huddle Pod A is unavailable for 10:00 – 11:00 IST.'),
    ).toBeInTheDocument();

    fireEvent.click(within(region).getByRole('button', { name: /Synergy Room/i }));
    expect(screen.getByLabelText('Room')).toHaveValue('3');

    await waitFor(() => {
      expect(
        screen.queryByRole('region', { name: 'Alternative room suggestions' }),
      ).not.toBeInTheDocument();
    });
  });

  it('displays alternative_rooms from 409 BOOKING_CONFLICT and passes exclude_booking_id in edit mode', async () => {
    const availabilityCalls = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input);
      if (url.startsWith('/api/rooms')) {
        return Promise.resolve(jsonResponse(THREE_ROOMS));
      }
      if (url.startsWith('/api/availability')) {
        availabilityCalls.push(url);
        return Promise.resolve(jsonResponse([]));
      }
      if (url === '/api/bookings/12' && (!init || init.method === 'GET')) {
        return Promise.resolve(
          jsonResponse({
            id: 12,
            room_id: 1,
            room_name: 'Huddle Pod A',
            room_capacity: 4,
            room_location: 'Floor 1 - North Wing',
            employee_name: 'Asha',
            title: 'Sprint sync',
            attendees: 3,
            start_at: '2099-12-17T10:00:00+05:30',
            end_at: '2099-12-17T11:00:00+05:30',
            status: 'active',
          }),
        );
      }
      if (url === '/api/bookings/12' && init?.method === 'PUT') {
        return Promise.resolve(
          jsonResponse(
            {
              error: {
                code: 'BOOKING_CONFLICT',
                message: 'Room is already booked for the selected time slot.',
                fields: {},
                alternative_rooms: [THREE_ROOMS[2]],
              },
            },
            409,
          ),
        );
      }
      return Promise.resolve(jsonResponse([]));
    });

    renderApp(['/bookings/12/edit']);
    expect(await screen.findByLabelText('Room')).toHaveValue('1');

    await waitFor(() => {
      expect(
        availabilityCalls.some((u) => u.includes('exclude_booking_id=12')),
      ).toBe(true);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    const region = await screen.findByRole('region', {
      name: 'Alternative room suggestions',
    });
    expect(
      within(region).getByRole('button', { name: /Boardroom/i }),
    ).toBeInTheDocument();

    fireEvent.click(within(region).getByRole('button', { name: /Boardroom/i }));
    expect(screen.getByLabelText('Room')).toHaveValue('5');
  });
});

describe('Attendee Availability & Smart Room Recommendation Popup', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  const EMPLOYEES = [
    { id: 1, name: 'Asha Rao', department: 'Engineering', is_active: true },
    { id: 2, name: 'Vikram Patel', department: 'Product', is_active: true },
    { id: 3, name: 'Meera Nair', department: 'Design', is_active: true },
  ];

  const THREE_ROOMS = [
    ...SAMPLE_ROOMS,
    {
      id: 5,
      name: 'Boardroom',
      capacity: 16,
      location: 'Floor 3 - Executive Suite',
      is_active: true,
    },
  ];

  it('selects directory and custom attendees and submits attendee_names', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input);
      if (url.startsWith('/api/rooms')) {
        return Promise.resolve(jsonResponse(THREE_ROOMS));
      }
      if (url.startsWith('/api/employees')) {
        return Promise.resolve(jsonResponse(EMPLOYEES));
      }
      if (url.startsWith('/api/availability')) {
        return Promise.resolve(
          jsonResponse({
            selected_room_id: 3,
            selected_room_active: true,
            selected_room_capacity: 8,
            selected_room_available: true,
            unavailability_reason: null,
            attendees_available: true,
            unavailable_attendees: [],
            alternatives: [],
          }),
        );
      }
      if (url === '/api/bookings' && init?.method === 'POST') {
        return Promise.resolve(
          jsonResponse(
            {
              id: 90,
              room_id: 3,
              room_name: 'Synergy Room',
              room_capacity: 8,
              room_location: 'Floor 2 - East Wing',
              employee_name: 'Asha Rao',
              title: 'Design Sync',
              attendees: 3,
              attendee_names: ['Asha Rao', 'Vikram Patel', 'Kabir Verma'],
              start_at: '2099-12-17T10:00:00+05:30',
              end_at: '2099-12-17T11:00:00+05:30',
              status: 'active',
            },
            201,
          ),
        );
      }
      return Promise.resolve(jsonResponse([]));
    });

    renderApp(['/bookings/new?room_id=3']);

    await screen.findByRole('button', { name: /Asha Rao/i });

    fireEvent.change(screen.getByLabelText('Employee name'), {
      target: { value: 'Asha Rao' },
    });
    fireEvent.change(screen.getByLabelText('Meeting title'), {
      target: { value: 'Design Sync' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Asha Rao/i }));
    fireEvent.click(screen.getByRole('button', { name: /Vikram Patel/i }));
    fireEvent.change(screen.getByLabelText('Add attendee name'), {
      target: { value: 'Kabir Verma' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add attendee' }));

    expect(screen.getByLabelText('Attendees')).toHaveValue('3');

    fireEvent.change(screen.getByLabelText('Date (IST)'), {
      target: { value: '2099-12-17' },
    });
    fireEvent.change(screen.getByLabelText('Start time (IST)'), {
      target: { value: '10:00' },
    });
    fireEvent.change(screen.getByLabelText('End time (IST)'), {
      target: { value: '11:00' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Create booking' }));

    expect(await screen.findByText('Booking created successfully.')).toBeInTheDocument();
    const postCall = fetchSpy.mock.calls.find(
      ([url, init]) => url === '/api/bookings' && init?.method === 'POST',
    );
    expect(JSON.parse(postCall[1].body).attendee_names).toEqual([
      'Asha Rao',
      'Vikram Patel',
      'Kabir Verma',
    ]);
  });

  it('blocks booking with popup when attendee has a conflict and prevents room-change bypass', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.startsWith('/api/rooms')) {
        return Promise.resolve(jsonResponse(THREE_ROOMS));
      }
      if (url.startsWith('/api/employees')) {
        return Promise.resolve(jsonResponse(EMPLOYEES));
      }
      if (url.startsWith('/api/availability')) {
        return Promise.resolve(
          jsonResponse({
            selected_room_id: url.includes('room_id=3') ? 3 : 1,
            selected_room_active: true,
            selected_room_capacity: url.includes('room_id=3') ? 8 : 4,
            selected_room_available: false,
            unavailability_reason: 'attendee_conflict',
            attendees_available: false,
            unavailable_attendees: [
              {
                attendee_name: 'Asha Rao',
                conflicting_booking_id: 14,
                conflicting_title: 'Standup',
                room_name: 'Huddle Pod A',
                start_at: '2099-12-17T10:00:00+05:30',
                end_at: '2099-12-17T11:00:00+05:30',
              },
            ],
            alternatives: [],
          }),
        );
      }
      return Promise.resolve(jsonResponse([]));
    });

    renderApp(['/bookings/new?room_id=1']);

    await screen.findByRole('button', { name: /Asha Rao/i });
    fireEvent.change(screen.getByLabelText('Employee name'), {
      target: { value: 'Vikram Patel' },
    });
    fireEvent.change(screen.getByLabelText('Meeting title'), {
      target: { value: 'Blocked Sync' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Asha Rao/i }));
    fireEvent.change(screen.getByLabelText('Date (IST)'), {
      target: { value: '2099-12-17' },
    });
    fireEvent.change(screen.getByLabelText('Start time (IST)'), {
      target: { value: '10:30' },
    });
    fireEvent.change(screen.getByLabelText('End time (IST)'), {
      target: { value: '11:30' },
    });

    expect(await screen.findByText(/Unavailable attendees:/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Create booking' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Attendee schedule conflict')).toBeInTheDocument();
    expect(within(dialog).getByText('Asha Rao')).toBeInTheDocument();
    expect(within(dialog).getByText(/Changing rooms will not resolve attendee conflicts/i)).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /Select & Retry/i })).not.toBeInTheDocument();

    // Switching rooms and retrying must still stay blocked without POSTing
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    fireEvent.change(screen.getByLabelText('Room'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create booking' }));

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(
      fetchSpy.mock.calls.some(
        ([url, init]) => String(url) === '/api/bookings' && init?.method === 'POST',
      ),
    ).toBe(false);
  });

  it('shows room conflict popup with ranked recommendations and retries on Select & Retry', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input);
      if (url.startsWith('/api/rooms')) {
        return Promise.resolve(jsonResponse(THREE_ROOMS));
      }
      if (url.startsWith('/api/employees')) {
        return Promise.resolve(jsonResponse(EMPLOYEES));
      }
      if (url.startsWith('/api/availability')) {
        if (url.includes('room_id=1')) {
          return Promise.resolve(
            jsonResponse({
              selected_room_id: 1,
              selected_room_active: true,
              selected_room_capacity: 4,
              selected_room_available: false,
              unavailability_reason: 'time_conflict',
              attendees_available: true,
              unavailable_attendees: [],
              alternatives: [THREE_ROOMS[1], THREE_ROOMS[2]],
            }),
          );
        }
        return Promise.resolve(
          jsonResponse({
            selected_room_id: 3,
            selected_room_active: true,
            selected_room_capacity: 8,
            selected_room_available: true,
            unavailability_reason: null,
            attendees_available: true,
            unavailable_attendees: [],
            alternatives: [],
          }),
        );
      }
      if (url === '/api/bookings' && init?.method === 'POST') {
        const parsed = JSON.parse(init.body);
        return Promise.resolve(
          jsonResponse(
            {
              id: 95,
              room_id: parsed.room_id,
              room_name: 'Synergy Room',
              room_capacity: 8,
              room_location: 'Floor 2 - East Wing',
              employee_name: parsed.employee_name,
              title: parsed.title,
              attendees: parsed.attendees,
              attendee_names: parsed.attendee_names || [],
              start_at: parsed.start_at,
              end_at: parsed.end_at,
              status: 'active',
            },
            201,
          ),
        );
      }
      return Promise.resolve(jsonResponse([]));
    });

    renderApp(['/bookings/new?room_id=1']);

    await screen.findByLabelText('Room');
    fireEvent.change(screen.getByLabelText('Employee name'), {
      target: { value: 'Asha Rao' },
    });
    fireEvent.change(screen.getByLabelText('Meeting title'), {
      target: { value: 'Sprint Sync' },
    });
    fireEvent.change(screen.getByLabelText('Date (IST)'), {
      target: { value: '2099-12-17' },
    });
    fireEvent.change(screen.getByLabelText('Start time (IST)'), {
      target: { value: '10:00' },
    });
    fireEvent.change(screen.getByLabelText('End time (IST)'), {
      target: { value: '11:00' },
    });
    fireEvent.change(screen.getByLabelText('Attendees'), {
      target: { value: '4' },
    });

    await screen.findByRole('region', { name: 'Alternative room suggestions' });
    fireEvent.click(screen.getByRole('button', { name: 'Create booking' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Room already booked')).toBeInTheDocument();
    expect(within(dialog).getByText('Synergy Room')).toBeInTheDocument();
    expect(within(dialog).getByText(/8 seats · Floor 2 - East Wing/i)).toBeInTheDocument();
    expect(within(dialog).getAllByText('Available for full slot').length).toBe(2);

    const retryButtons = within(dialog).getAllByRole('button', { name: /Select & Retry/i });
    fireEvent.click(retryButtons[0]);

    expect(await screen.findByText('Booking created successfully.')).toBeInTheDocument();
    const postCall = fetchSpy.mock.calls.find(
      ([url, init]) => url === '/api/bookings' && init?.method === 'POST',
    );
    expect(JSON.parse(postCall[1].body).room_id).toBe(3);
  });

  it('opens attendee conflict popup when backend returns 409 ATTENDEE_CONFLICT on concurrent race', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input);
      if (url.startsWith('/api/rooms')) {
        return Promise.resolve(jsonResponse(THREE_ROOMS));
      }
      if (url.startsWith('/api/employees')) {
        return Promise.resolve(jsonResponse(EMPLOYEES));
      }
      if (url.startsWith('/api/availability')) {
        return Promise.resolve(
          jsonResponse({
            selected_room_id: 3,
            selected_room_active: true,
            selected_room_capacity: 8,
            selected_room_available: true,
            unavailability_reason: null,
            attendees_available: true,
            unavailable_attendees: [],
            alternatives: [],
          }),
        );
      }
      if (url === '/api/bookings' && init?.method === 'POST') {
        return Promise.resolve(
          jsonResponse(
            {
              error: {
                code: 'ATTENDEE_CONFLICT',
                message: 'Selected attendee(s) unavailable for this time slot: Vikram Patel.',
                fields: {},
                unavailable_attendees: [
                  {
                    attendee_name: 'Vikram Patel',
                    conflicting_booking_id: 21,
                    conflicting_title: 'Concurrent Review',
                    room_name: 'Boardroom',
                    start_at: '2099-12-17T10:00:00+05:30',
                    end_at: '2099-12-17T11:00:00+05:30',
                  },
                ],
              },
            },
            409,
          ),
        );
      }
      return Promise.resolve(jsonResponse([]));
    });

    renderApp(['/bookings/new?room_id=3']);

    await screen.findByRole('button', { name: /Vikram Patel/i });
    fireEvent.change(screen.getByLabelText('Employee name'), {
      target: { value: 'Asha Rao' },
    });
    fireEvent.change(screen.getByLabelText('Meeting title'), {
      target: { value: 'Race Test' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Vikram Patel/i }));
    fireEvent.change(screen.getByLabelText('Date (IST)'), {
      target: { value: '2099-12-17' },
    });
    fireEvent.change(screen.getByLabelText('Start time (IST)'), {
      target: { value: '10:00' },
    });
    fireEvent.change(screen.getByLabelText('End time (IST)'), {
      target: { value: '11:00' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Create booking' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Attendee schedule conflict')).toBeInTheDocument();
    expect(within(dialog).getByText('Vikram Patel')).toBeInTheDocument();
    expect(within(dialog).getByText(/Busy in Boardroom/i)).toBeInTheDocument();
  });
});

describe('MeetingScheduler Integration', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('aligns Monday-first calendar headers, disables past dates, navigates months, and updates date & summary on click', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.startsWith('/api/rooms')) {
        return Promise.resolve(jsonResponse(SAMPLE_ROOMS));
      }
      return Promise.resolve(jsonResponse([]));
    });

    renderApp(['/bookings/new?room_id=3']);

    await screen.findByLabelText('Room');

    // Weekday headers start with Mon and end with Sun, matching first calendar cell weekday
    const headers = screen.getAllByRole('columnheader').map((el) => el.textContent);
    expect(headers).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);

    const grid = screen.getByRole('grid', { name: 'Calendar dates' });
    const firstCell = within(grid).getAllByRole('button')[0];
    expect(firstCell.getAttribute('aria-label')).toMatch(/^Monday,/);

    // No fake AI notes toggle
    expect(screen.queryByText(/Enable AI notes/i)).not.toBeInTheDocument();

    // Navigate to next month and select the 15th
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
    const nextMonthHeading = screen.getByRole('heading', { level: 3 }).textContent;
    const day15Button = within(grid)
      .getAllByRole('button')
      .find((btn) => btn.textContent === '15' && !btn.classList.contains('is-outside'));
    expect(day15Button).toBeEnabled();
    fireEvent.click(day15Button);

    const dateInput = screen.getByLabelText('Date (IST)');
    expect(dateInput.value).toMatch(/^\d{4}-\d{2}-15$/);
    expect(nextMonthHeading).toBeTruthy();

    // Verify past dates in a previous month are disabled
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
    const pastButtons = within(grid).getAllByRole('button');
    expect(pastButtons.every((btn) => btn.disabled)).toBe(true);
  });

  it('validates end time > start time in scheduler and submits selected calendar date and times', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input);
      if (url.startsWith('/api/rooms')) {
        return Promise.resolve(jsonResponse(SAMPLE_ROOMS));
      }
      if (url.startsWith('/api/availability')) {
        return Promise.resolve(
          jsonResponse({
            selected_room_id: 3,
            selected_room_active: true,
            selected_room_capacity: 8,
            selected_room_available: true,
            unavailability_reason: null,
            attendees_available: true,
            unavailable_attendees: [],
            alternatives: [],
          }),
        );
      }
      if (url === '/api/bookings' && init?.method === 'POST') {
        const body = JSON.parse(init.body);
        return Promise.resolve(
          jsonResponse(
            {
              id: 101,
              room_id: body.room_id,
              room_name: 'Synergy Room',
              room_capacity: 8,
              room_location: 'Floor 2 - East Wing',
              employee_name: body.employee_name,
              title: body.title,
              attendees: body.attendees,
              attendee_names: [],
              start_at: body.start_at,
              end_at: body.end_at,
              status: 'active',
            },
            201,
          ),
        );
      }
      return Promise.resolve(jsonResponse([]));
    });

    renderApp(['/bookings/new?room_id=3']);
    await screen.findByLabelText('Room');

    fireEvent.change(screen.getByLabelText('Employee name'), {
      target: { value: 'Asha Rao' },
    });
    fireEvent.change(screen.getByLabelText('Meeting title'), {
      target: { value: 'Scheduler Sync' },
    });
    fireEvent.change(screen.getByLabelText('Attendees'), {
      target: { value: '4' },
    });

    // Move calendar to 2099-12 via Date input and verify calendar syncs to December 2099
    fireEvent.change(screen.getByLabelText('Date (IST)'), {
      target: { value: '2099-12-10' },
    });
    expect(await screen.findByText('December 2099')).toBeInTheDocument();

    // Click Dec 20 on the calendar grid
    const dec20 = screen.getByRole('button', { name: /December 20, 2099/i });
    fireEvent.click(dec20);
    expect(screen.getByLabelText('Date (IST)')).toHaveValue('2099-12-20');

    // Invalid time order shows guidance and blocks submission
    fireEvent.change(screen.getByLabelText('Start time (IST)'), {
      target: { value: '15:00' },
    });
    fireEvent.change(screen.getByLabelText('End time (IST)'), {
      target: { value: '14:00' },
    });
    expect(
      screen.getByText(/End time must be later than start time\./i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Create booking' }));
    expect(
      await screen.findByText('End time must be after start time.'),
    ).toBeInTheDocument();

    // Fix end time -> clear summary and submit succeeds
    fireEvent.change(screen.getByLabelText('End time (IST)'), {
      target: { value: '16:30' },
    });
    expect(
      screen.getByText(/Selected: .*Dec 20, 2099 · 15:00 – 16:30 IST/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Create booking' }));
    expect(await screen.findByText('Booking created successfully.')).toBeInTheDocument();

    const postCall = fetchSpy.mock.calls.find(
      ([url, init]) => url === '/api/bookings' && init?.method === 'POST',
    );
    expect(JSON.parse(postCall[1].body)).toMatchObject({
      room_id: 3,
      start_at: '2099-12-20T15:00:00+05:30',
      end_at: '2099-12-20T16:30:00+05:30',
    });
  });
});
