# Feature Specification: Meeting Room Booking System (V1)

**Feature Branch**: `001-meeting-room-booking`

**Created**: 2026-12-16

**Status**: Approved

**Input**: Derived from `Docs/PRD Meeting Room Booking System (V1).md`, `Docs/TRD Meeting Room Booking System (V1).md`, `Docs/Application Workflow Meeting Room Booking (V1).md`, `Docs/Implementation Roadmap Meeting Room Booking (V1).md`, `Docs/Memory.md`, and user decisions recorded on 2026-12-16.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Book a Meeting Room Without Double Booking (Priority: P1)

An employee opens the application, selects a meeting room (either directly from the room directory or from the new-booking view), enters their name, meeting title, date, start time, end time, and attendee count, and submits the reservation. The system prevents overlapping active bookings even when multiple employees attempt to reserve the same room and time slot at the exact same moment.

**Why this priority**: Preventing double bookings while enabling room reservations is the core problem statement and primary value of V1 (`PRD § Problem statement`, `PRD § Core user flows`).

**Independent Test**: Can be fully tested by creating a booking for an active room and verifying that a valid booking succeeds, back-to-back bookings (`10:00–11:00` and `11:00–12:00`) succeed, invalid inputs are rejected with field-level feedback, and simultaneous requests for overlapping intervals allow only one reservation while rejecting the rest (`PRD § Edge cases`, `PRD § Success metrics`).

**Acceptance Scenarios**:

1. **Given** an active room with capacity 8 and no conflicting active booking from 10:00 to 11:00 IST on a valid date, **When** an employee submits a booking with 6 attendees for 10:00–11:00 IST, **Then** the booking is saved as active, the user is redirected to the upcoming bookings list with a confirmation message, and the booking appears sorted by start time.
2. **Given** an existing active booking from 10:00 to 11:00 IST in Room A, **When** another employee books Room A from 11:00 to 12:00 IST on the same day, **Then** the booking succeeds because booking intervals are half-open `[start, end)`.
3. **Given** an existing active booking from 10:00 to 11:00 IST in Room A, **When** another employee attempts to book Room A for any overlapping interval (partial overlap, containment, or exact match), **Then** the system rejects the request as a conflict, keeps the user's entered form values intact, and refreshes booking data.
4. **Given** 10 simultaneous booking requests targeting the exact same room and overlapping slot, **When** all requests are submitted concurrently, **Then** exactly 1 succeeds and 9 are rejected due to conflict, leaving 0 overlapping active bookings.
5. **Given** a user submits the booking form, **When** the request is in flight, **Then** the submit action and form inputs are locked so double-clicking creates at most one booking.

---

### User Story 2 - Browse and Filter Meeting Rooms (Priority: P1)

An employee opens the Rooms page to view all active meeting rooms with their name, capacity, and location, optionally filters rooms by minimum required capacity, and clicks **Book** on a fitting room to jump directly to the booking form with that room preselected.

**Why this priority**: Employees need to discover rooms and match team size before creating a reservation (`PRD § Core user flows`, `Application Workflow § 2. Rooms`).

**Independent Test**: Can be tested independently by seeding 5–6 active rooms (plus an inactive room check), opening `/rooms`, filtering by minimum capacity via URL-synced filter controls, verifying inactive rooms do not appear, and clicking **Book** to preselect the room on `/bookings/new`.

**Acceptance Scenarios**:

1. **Given** 5–6 active rooms and at least one inactive room exist, **When** an employee opens `/rooms`, **Then** only active rooms are displayed with name, capacity, and location (time-slot availability is not checked on this page).
2. **Given** rooms with capacities ranging from 4 to 16, **When** the employee enters a minimum capacity filter of 10, **Then** only active rooms with capacity >= 10 are displayed and the filter is preserved in the URL across refresh and browser navigation.
3. **Given** a minimum capacity filter exceeding every active room's capacity, **When** the list loads, **Then** the empty message "No rooms match this capacity" is shown along with a **Clear filter** action.
4. **Given** a room displayed on `/rooms`, **When** the employee clicks **Book**, **Then** the app navigates to `/bookings/new?room_id=<id>` with that room preselected and its capacity displayed.

---

### User Story 3 - View, Filter, Edit, and Cancel Upcoming Bookings (Priority: P2)

An employee opens the Bookings page to view upcoming and ongoing active bookings sorted by start time, filter by date and/or room, edit a booking that has not yet started, or cancel an upcoming or ongoing booking via a confirmation dialog.

**Why this priority**: Employees must inspect existing schedules and modify or release reservations when plans change (`PRD § Core user flows`, `Application Workflow § 3–5`).

**Independent Test**: Can be tested independently by creating multiple bookings, filtering `/bookings` by IST date and room, editing an unstarted booking (including saving without changing time), verifying ongoing/completed/cancelled bookings cannot be edited, and cancelling an upcoming or ongoing booking via the confirmation dialog.

**Acceptance Scenarios**:

1. **Given** active upcoming/ongoing bookings and past or cancelled bookings exist, **When** an employee opens `/bookings`, **Then** only non-cancelled bookings whose end time is in the future (`end_at > now`) are shown, sorted by start time ascending.
2. **Given** active bookings across multiple Asia/Kolkata dates and rooms, **When** the employee applies a date filter (`YYYY-MM-DD` in Asia/Kolkata) and/or room filter, **Then** only matching active bookings with `end_at > now` are shown and the filters persist in the URL.
3. **Given** an active booking that has not started (`now < start_at`), **When** the employee selects **Edit**, updates fields (keeping valid rules or keeping the same time slot), and submits **Save changes**, **Then** the system revalidates all rules (excluding this booking from overlap checks) and saves the update, or leaves the original booking unchanged on failure.
4. **Given** a booking that is ongoing (`start_at <= now < end_at`), completed (`end_at <= now`), or cancelled, **When** the employee visits `/bookings/:id/edit` or attempts to submit an edit, **Then** editing is blocked with an explanation instead of allowing modification.
5. **Given** an active booking that has not ended (`now < end_at`), **When** the employee selects **Cancel** and confirms **Cancel booking** in the dialog, **Then** the booking status becomes `cancelled`, it disappears from the upcoming bookings list, and its time slot becomes immediately available for rebooking.
6. **Given** a booking that is already cancelled or completed (`end_at <= now`), **When** a cancellation is attempted, **Then** the system rejects the action with a conflict/invalid-state error and refreshes the list.

---

### User Story 4 - Monitor Live Office Room Status on Dashboard (Priority: P2)

An employee opens the application home page (Dashboard) to see four live summary metrics—total active rooms, today's bookings, occupied now, and available now—which automatically refresh every 30–60 seconds, and can navigate directly to booking creation or the bookings list.

**Why this priority**: Serves as the landing page and gives immediate situational awareness of office room occupancy (`PRD § Dashboard definitions`, `Application Workflow § 1. Dashboard`).

**Independent Test**: Can be tested independently by loading `/` with known active rooms and bookings across past-today, ongoing, future-today, and cancelled states and verifying exact metric counts, zero-value handling, error-retry state, and periodic refresh behavior.

**Acceptance Scenarios**:

1. **Given** 6 active rooms, 1 inactive room, 1 cancelled booking today, 1 completed booking today, 1 ongoing booking (`start_at <= now < end_at`), and 1 later booking today, **When** an employee opens `/`, **Then** the Dashboard shows Total rooms = 6, Today's bookings = 3 (active bookings dated today in Asia/Kolkata, including finished ones), Occupied now = 1, and Available now = 5.
2. **Given** zero active rooms or zero bookings today, **When** the Dashboard loads, **Then** zeros are displayed as valid values (not treated as an error or empty placeholder).
3. **Given** the Dashboard is open, **When** 30–60 seconds elapse or after a booking is created, edited, or cancelled, **Then** the metrics refresh automatically.
4. **Given** the backend is unreachable, **When** the Dashboard fails to load, **Then** an error message with a **Retry** button is displayed.

---

### User Story 5 - Recover From Unknown Routes and Network Failures (Priority: P3)

An employee who navigates to an unknown URL sees a Not Found page with a link back to the Dashboard, and any network or server failure during reads or form submissions surfaces clear recovery feedback without losing entered form data.

**Why this priority**: Ensures graceful failure handling and preserves user input under real network/server errors (`Application Workflow § 6. Not found`, `Application Workflow § When something goes wrong`).

**Independent Test**: Can be tested by navigating to an unrecognized route, simulating unreachable backend during read pages and submit actions, and verifying retry controls and form value retention.

**Acceptance Scenarios**:

1. **Given** an unknown route such as `/unknown-page`, **When** visited in the browser, **Then** the Not Found page renders with a **Go to dashboard** button leading to `/`.
2. **Given** a filled booking form where the connection drops or the server returns an error during submission, **When** the request fails, **Then** the app shows an error/result-unknown message without auto-retrying the write and preserves all entered form values.

---

### Edge Cases

- Two users submit overlapping bookings for the same room at the same millisecond: one succeeds, the other receives a conflict error (`BOOKING_CONFLICT`) with original values preserved (`PRD § Edge cases`).
- Back-to-back bookings (`10:00–11:00` and `11:00–12:00`): allowed because intervals are `[start, end)` (`PRD § Rules`).
- Containment, partial overlap, or identical interval against an active booking: rejected as conflict (`PRD § Edge cases`).
- Editing a booking while keeping the same or overlapping portion of its own prior slot: allowed (does not conflict with itself) (`PRD § Edge cases`).
- Booking starts in the time between opening `/bookings/:id/edit` and clicking **Save changes**: save is rejected with `INVALID_BOOKING_STATE` (`PRD § Edge cases`, `Application Workflow § When something goes wrong`).
- Booking is cancelled in another browser tab before edit or cancel is submitted: action is rejected (`INVALID_BOOKING_STATE` / `BOOKING_CONFLICT`) and list refreshes (`Application Workflow § When something goes wrong`).
- Cross-midnight booking (e.g., `23:00` to `01:00` next day in Asia/Kolkata): rejected (`PRD § Rules`, `TRD § Database schema`).
- Start time in the past relative to `floor_to_minute(now)` in `Asia/Kolkata`, or `end_at <= start_at`: rejected as validation error (`PRD § Rules`, User Decision #5).
- `attendees` is `0`, negative, decimal (`2.0`), non-numeric (`"5"` if strict integer validation applies), or greater than room capacity: rejected as validation error (`PRD § Edge cases`, `Implementation Roadmap § Risk areas`).
- `employee_name` or `title` is empty or whitespace-only after trimming: rejected as validation error (`PRD § Rules`).
- Room ID does not exist or `is_active = false`: rejected as not found (`NOT_FOUND`) (`PRD § Edge cases`).
- All 0 rooms or 0 upcoming bookings match active filters: explicit empty state with option to clear filters (`Application Workflow § 2–3`, `PRD § Edge cases`).

## Requirements *(mandatory)*

### Functional Requirements

#### Access & Roles (`PRD § Target user`, `Application Workflow § Authentication flow`)
- **FR-001**: System MUST operate in V1 with no user authentication, registration, login, logout, password reset, session management, or role-based access restriction; any user who reaches the application can view, create, edit, or cancel any booking, and employee name is treated purely as descriptive text.

#### Navigation & Pages (`Application Workflow § Application pages`, `Application Workflow § Page-by-page details`)
- **FR-002**: System MUST provide a single-page web interface with shared navigation bar (app name, links to Dashboard `/`, Rooms `/rooms`, Bookings `/bookings`, active route highlight, and **Book a room** button to `/bookings/new`) and six routes: `/`, `/rooms`, `/bookings`, `/bookings/new`, `/bookings/:id/edit`, and fallback `*` (Not Found).
- **FR-003**: System MUST synchronize Rooms (`min_capacity`) and Bookings (`date`, `room_id`) filter values with URL query parameters so browser refresh and Back/Forward navigation preserve filter state (`Application Workflow § Dependencies`).

#### Rooms Directory (`PRD § Feature list`, `Application Workflow § 2. Rooms`)
- **FR-004**: System MUST list only active rooms (`is_active = true`), displaying each room's `name`, `capacity`, and `location`, and support filtering by `min_capacity` (`>= 1` integer validation on invalid filter values).
- **FR-005**: System MUST seed 5–6 realistic active meeting rooms idempotently so initial setup provides usable rooms without duplicating rows when run repeatedly (`PRD § Feature list`, `TRD § Database schema`, User Decision #8).

#### Bookings Lifecycle & Business Rules (`PRD § Business rules, data and API`, `TRD § Backend responsibilities`, User Decisions #4–#7)
- **FR-006**: System MUST validate every create and edit booking request authoritatively on the backend:
  - Trim leading/trailing whitespace from `employee_name` and `title` and require both to be non-empty (within length bounds `1..100` and `1..200`).
  - Require `attendees` to be a strict integer from `1` through the selected active room's `capacity` (reject decimals and out-of-range values).
  - Require `start_at` and `end_at` to represent timezone-aware instants in `Asia/Kolkata`, with `end_at > start_at`, both sharing the exact same calendar date in `Asia/Kolkata` (reject cross-midnight bookings), and `start_at >= floor_to_minute(now)` using the server clock.
  - Require the target `room_id` to exist and have `is_active = true`.
- **FR-007**: System MUST enforce non-overlapping active bookings using half-open `[start_at, end_at)` intervals at the database level so concurrent requests for overlapping slots in the same room can never produce double bookings (`PRD § Concurrency`, `TRD § Database schema`).
- **FR-008**: System MUST list upcoming and ongoing active bookings (`status = 'active'` and `end_at > now`) sorted by `start_at` ascending, supporting optional filtering by `room_id` and `date=YYYY-MM-DD` evaluated in `Asia/Kolkata` (`PRD § API`, `TRD § API structure`, User Decision #7).
- **FR-009**: System MUST retrieve a single booking by ID (`GET /api/bookings/{id}`), returning not-found when absent (`PRD § API`).
- **FR-010**: System MUST allow editing a booking (`PUT /api/bookings/{id}`) only when `status = 'active'` and `now < start_at` (not yet started), locking the booking row for update, rechecking all validation rules, and excluding the booking itself from overlap conflicts (`PRD § Edit a booking`, `TRD § Backend responsibilities`).
- **FR-011**: System MUST allow cancelling a booking (`POST /api/bookings/{id}/cancel`) only via confirmation in the UI and only when `status = 'active'` and `now < end_at` (upcoming or ongoing), locking the booking row for update and setting `status = 'cancelled'` (soft delete, preserving the row and freeing the slot immediately) (`PRD § Cancel a booking`, `TRD § Backend responsibilities`).

#### Dashboard & Health (`PRD § Dashboard definitions`, `TRD § API structure`, `Application Workflow § 1. Dashboard`, User Decision #4)
- **FR-012**: System MUST provide Dashboard metrics calculated against the server clock in `Asia/Kolkata`:
  - `total_rooms`: count of rooms where `is_active = true`
  - `todays_bookings`: count of `status = 'active'` bookings dated today in `Asia/Kolkata` (including bookings already finished today)
  - `occupied_now`: count of rooms with an `active` booking where `start_at <= now < end_at`
  - `available_now`: `total_rooms - occupied_now`
- **FR-013**: Dashboard UI MUST refresh automatically every 30–60 seconds and immediately after any create, edit, or cancel mutation (`Application Workflow § 1. Dashboard`, `Implementation Roadmap § State management plan`).
- **FR-014**: System MUST expose a health check endpoint (`GET /api/health`) returning `200` when the service and database are healthy and `503` when the database is unavailable (`TRD § API structure`, User Decision #4).

#### Error Contract & UI States (`TRD § API structure`, `Application Workflow § Page-by-page details`, User Decision #6)
- **FR-015**: Backend MUST return a single consistent JSON error envelope for every error (including request validation errors): `{"error": {"code": "<SCREAMING_SNAKE_CASE>", "message": "<text>", "fields": {"<field>": "<message>"}}}` using `dict[str, str]` for `fields` and standard codes `VALIDATION_ERROR` (`422`), `BOOKING_CONFLICT` (`409`), `INVALID_BOOKING_STATE` (`409`), `NOT_FOUND` (`404`), and `SERVICE_UNAVAILABLE` (`503`).
- **FR-016**: Frontend MUST display explicit loading, empty, success, and error/retry states on read views, render field-level validation errors beside matching form fields and conflict/general errors above the submit button, preserve form input on failure, disable submit controls during mutations, perform no optimistic updates, and disable automatic retries for mutations (`PRD § MVP`, `TRD § Frontend responsibilities`, `Implementation Roadmap § State management plan`).

### Non-Functional Requirements

- **NFR-001 (Concurrency & Data Integrity):** Database MUST enforce `CHECK` constraints (`capacity > 0`, non-blank trimmed `employee_name` and `title`, `attendees > 0`, `end_at > start_at`, same `Asia/Kolkata` date, valid `status`), foreign key `ON DELETE RESTRICT`, partial/composite indexes (`ix_bookings_upcoming`, `ix_bookings_room_start`), and `EXCLUDE USING gist` (`no_room_overlap`) via `btree_gist` (`TRD § Database schema`).
- **NFR-002 (Time Zone Determinism):** All timestamps MUST be stored as `TIMESTAMPTZ`, transmitted in ISO 8601 with offset (`+05:30`), and evaluated in `Asia/Kolkata` using an injectable server clock so midnight/boundary tests are deterministic (`TRD § Scalability and stability`, `Implementation Roadmap § Risk areas`).
- **NFR-003 (Automated Testing):** Automated tests MUST execute against real PostgreSQL (not SQLite) and verify validation rules, back-to-back boundaries, edit/cancel state transitions, row locking, and 10 simultaneous conflicting booking requests yielding exactly 1 creation (`201`) and 9 conflicts (`409`) (`TRD § Scalability and stability`, `PRD § Success metrics`).
- **NFR-004 (Local Deployment & Reproducibility):** Full stack (frontend, backend, PostgreSQL) MUST be runnable locally via Docker Compose using environment variables for database configuration/CORS and documented in a `README.md` enabling fresh setup in under 10 minutes (`PRD § MVP`, `PRD § Success metrics`, `TRD § Authentication strategy`).
- **NFR-005 (Security Hygiene):** Application MUST restrict CORS to the configured frontend origin, use parameterised ORM queries, keep database credentials out of Git via environment variables, and clearly document the V1 no-auth trusted-network boundary (`TRD § Authentication strategy`).

### Key Entities

- **Room**: Represents a physical meeting room (`id`, unique `name`, positive `capacity`, `location`, `is_active` flag). Has zero-to-many `Booking` records.
- **Booking**: Represents a reservation for one `Room` (`id`, `room_id`, `employee_name`, `title`, `attendees`, `start_at`, `end_at`, `status` [`active` | `cancelled`], `created_at`, `updated_at`).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Overlapping active bookings stored in the database under any sequential or concurrent load equals `0` (`PRD § Success metrics`).
- **SC-002**: Under 10 simultaneous booking requests for the same room and time slot against real PostgreSQL, exactly `1` request returns `201` and `9` return `409` (`PRD § Success metrics`).
- **SC-003**: 100% of edge cases defined in `PRD § Edge cases` (past start, end <= start, cross-midnight, decimal/out-of-range attendees, blank trimmed text, missing/inactive room, invalid edit/cancel states) are rejected by the backend API with the documented status codes and structured error shape (`PRD § Success metrics`).
- **SC-004**: A first-time user can browse rooms and complete a booking in under 1 minute (`PRD § Success metrics`).
- **SC-005**: A fresh workspace clone can be started and verified using only the repository `README.md` and Docker Compose in under 10 minutes (`PRD § Success metrics`, `Implementation Roadmap § Phase 7`).

## Assumptions & Traceability Summary

### Explicit Requirements vs. Resolved Clarifications vs. Pending Technical Choices
- **Explicit in Original Docs:** Modular monolith architecture, 6-route SPA, no V1 login/roles, all booking business rules, PostgreSQL `btree_gist` exclusion constraint, `SELECT ... FOR UPDATE`, `Asia/Kolkata` timezone, soft-delete cancel, Dashboard definitions, 8-phase Roadmap order.
- **Clarified via User Decisions (2026-12-16):**
  - Repository layout keeps `backend/alembic/` and `backend/scripts/seed.py`, with `database/` reserved for optional Postgres init SQL/docs.
  - All PRD "Recommended" items are mandatory V1 scope (including `GET /api/health` 200/503 and 30–60s polling).
  - Start-time lower bound is `start_at >= floor_to_minute(now)`.
  - Structured error envelope uses `code` (`VALIDATION_ERROR`, `BOOKING_CONFLICT`, `INVALID_BOOKING_STATE`, `NOT_FOUND`, `SERVICE_UNAVAILABLE`), `message`, and `fields: dict[str, str]`.
  - `GET /api/bookings?date=&room_id=` evaluates `date` in `Asia/Kolkata` and restricts results to `end_at > now`.
  - Frontend uses React.js + Vite + **JavaScript** (not TypeScript) + CSS (Tailwind optional); 5–6 realistic seeded rooms with documented defaults.
- **Remaining Technical Recommendations (Deferred to Architecture Plan Review):** Exact Postgres/Python/Node versions, sync vs. async SQLAlchemy/psycopg driver choice, CSS approach (plain CSS/CSS Modules vs. Tailwind CSS), local host port bindings, and exact names/capacities/locations of the 5–6 seeded rooms.
