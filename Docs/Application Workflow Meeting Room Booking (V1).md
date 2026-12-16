# Application Workflow: Meeting Room Booking (V1)

Dec 16, 2026 · @Yarramreddy Manusha

## Application pages

The application has **6 pages**: 5 working pages and 1 fallback page. It is a single-page React app, so moving between pages does not reload the browser.

| # | Page | Route | Purpose |
| --- | --- | --- | --- |
| 1 | Dashboard | `/` | Today's room and booking figures |
| 2 | Rooms | `/rooms` | Browse and filter rooms |
| 3 | Bookings | `/bookings` | View, filter, edit and cancel upcoming bookings |
| 4 | New booking | `/bookings/new` | Book a room |
| 5 | Edit booking | `/bookings/:id/edit` | Change a booking that has not started |
| 6 | Not found | any other route | Recover from a wrong link |

The cancel confirmation is a dialog on the Bookings page, not a page. New and Edit share one form component. There are no login or registration pages.

## Page map

Three pages are reached from the navigation bar; the two form pages lead back to Bookings.

*Diagram: The Bookings page is the hub for managing reservations (page map · 6 pages)*

## Page-by-page details

**Shared on every page:** a navigation bar with the app name, Dashboard, Rooms, Bookings and a **Book a room** button. The current page is highlighted.

### 1. Dashboard (`/`)

- **Purpose:** show the current situation at a glance.
- **Components:** four cards for total rooms, today's bookings, occupied now and available now.
- **Buttons:** **Book a room**, **View bookings**, **Retry** after an error.
- **Behaviour:** refreshes every 30–60 seconds.
- **States:** loading placeholders; error message with retry; zeros are valid values.

### 2. Rooms (`/rooms`)

- **Purpose:** find a room that fits the team.
- **Components:** minimum capacity filter; room cards showing name, capacity and location.
- **Buttons:** **Book** on each room, **Clear filter**, **Retry**.
- **Behaviour:** shows all active rooms. It does not check free time; that happens on submit.
- **States:** loading; "No rooms match this capacity"; error.

### 3. Bookings (`/bookings`)

- **Purpose:** see and manage upcoming bookings.
- **Components:** date filter, room filter, list sorted by start time, cancel dialog, success message.
- **Each row:** room, date, start and end, meeting title, employee name, attendees.
- **Buttons:** **Edit** (only before the start time), **Cancel** (until the end time), **Clear filters**, **Book a room**, **Retry**.
- **Cancel dialog:** shows title, room and time, with **Keep booking** and **Cancel booking**.
- **States:** loading; "No upcoming bookings"; error.

### 4. New booking (`/bookings/new`)

- **Purpose:** reserve a room.
- **Fields:** employee name, meeting title, room, date, start time, end time, attendees.
- **Buttons:** **Create booking** (disabled while sending), **Back to bookings**.
- **Behaviour:** a room chosen on the Rooms page is preselected. The selected room's capacity is shown.
- **Checks before sending:** required fields, end after start, whole number of attendees within capacity, start not in the past.
- **Errors:** field errors sit beside the field. A conflict shows a message above the button. Typed values stay.

### 5. Edit booking (`/bookings/:id/edit`)

- **Purpose:** change an upcoming booking that has not started.
- **Components:** the same form, filled with current values.
- **Buttons:** **Save changes** (disabled while sending), **Back to bookings**.
- **Behaviour:** the server rechecks every rule and ignores this booking when looking for overlaps.
- **Cannot edit:** an ongoing, completed or cancelled booking shows an explanation instead of the form.
- **States:** loading; booking not found; save error.

### 6. Not found (`*`)

- **Purpose:** handle wrong or old links.
- **Buttons:** **Go to dashboard**.

## Page connections and navigation triggers

| From | Trigger | To | Condition or data passed |
| --- | --- | --- | --- |
| Any page | Navigation bar link | Dashboard, Rooms or Bookings | None |
| Any page | **Book a room** | New booking | None |
| Dashboard | **View bookings** | Bookings | None |
| Rooms | **Book** on a room | New booking | `?room_id=` |
| Bookings | **Edit** | Edit booking | Booking id; not yet started |
| Bookings | **Cancel** | Dialog, same page | Booking not yet ended |
| New booking | Successful create | Bookings | Success message |
| New booking | Failed create | Stays | Values kept, error shown |
| Edit booking | Successful save | Bookings | Success message |
| Edit booking | Failed save | Stays | Original booking unchanged |
| New or Edit | **Back to bookings** | Bookings | Unsaved values are dropped |
| Not found | **Go to dashboard** | Dashboard | None |
| Outside | Unknown URL | Not found | None |

### Dependencies

- New booking needs the room list. With no rooms, the form cannot be submitted.
- Edit booking needs an existing booking id and the room list.
- Filters are kept in the URL, so refresh and browser Back preserve them.
- After any create, edit or cancel, bookings and dashboard data are fetched again.

## User workflows

Every journey starts by opening the app, which loads the Dashboard with no sign-in.

### Book a room

1. Check the Dashboard.
2. Open **Rooms** and set a minimum capacity if needed.
3. Select **Book** on a room.
4. Enter name, title, date, start, end and attendees.
5. Select **Create booking**. The form locks while the request runs.
6. If accepted, the app opens Bookings and confirms success.
7. If the slot is taken, change the time or room and submit again.

The shortcut is **Book a room** in the navigation bar, then choose the room in the form.

### Find a booking

1. Open **Bookings**.
2. Filter by date, room or both.
3. Select **Clear filters** to see all upcoming bookings.

### Edit a booking

1. Find it on Bookings and select **Edit**.
2. Change the fields and select **Save changes**.
3. On success, the updated booking appears in the list.
4. On failure, fix the reported problem. The old booking still stands.

### Cancel a booking

1. Find it on Bookings and select **Cancel**.
2. In the dialog, select **Cancel booking**.
3. The row disappears and the slot is free.
4. **Keep booking** closes the dialog with no change.

### When something goes wrong

| Situation | What the user sees | Next action |
| --- | --- | --- |
| Server unreachable | Error with **Retry** | Retry |
| Connection lost during submit | Result unknown message | Check Bookings before resubmitting |
| Booking started while editing | Cannot be edited | Return to Bookings |
| Cancelled in another tab | Message that the action is not allowed | List refreshes |
| Room became inactive | Room not available | Choose another room |

## Booking workflow

The form gives fast feedback, and the server makes the final decision.

*Diagram: A booking is confirmed only when the server accepts it (booking workflow · 2 decisions)*

## Authentication flow

Not applicable in V1: the assignment states that user authentication is not required. There is no registration, login, logout, password reset, session or role.

- Every page is open to anyone who can reach the app.
- Employee name is typed text and does not prove identity.
- Anyone can edit or cancel any booking.
- Run the app only locally or on a trusted network.

## Backend integration and architecture

The path is always: React page → REST API (FastAPI router) → service rules → PostgreSQL. No external services are used.

| Page | API calls | Database work | Errors handled |
| --- | --- | --- | --- |
| Dashboard | `GET /api/dashboard` | Count rooms and bookings | Server error |
| Rooms | `GET /api/rooms?min_capacity=` | Read active rooms | 422, server error |
| Bookings | `GET /api/bookings`, `GET /api/rooms`, `POST /api/bookings/{id}/cancel` | Read bookings; set status `cancelled` | 404, 409 |
| New booking | `GET /api/rooms`, `POST /api/bookings` | Check room; insert booking | 404, 409, 422 |
| Edit booking | `GET /api/bookings/{id}`, `GET /api/rooms`, `PUT /api/bookings/{id}` | Lock, check and update booking | 404, 409, 422 |
| Not found | None | None | None |

- **Rules:** the backend rechecks everything, whatever the page already checked.
- **Double booking:** a PostgreSQL exclusion constraint rejects overlaps, including simultaneous requests. The API returns 409.
- **Data:** `rooms` has many `bookings`. Cancelled bookings stay in the table.
- **Time:** all times are Asia/Kolkata and stored as `timestamptz`.
- **Health:** `GET /api/health` is for setup checks and no page uses it.
