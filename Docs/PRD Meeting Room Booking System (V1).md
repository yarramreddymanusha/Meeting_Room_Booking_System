# PRD: Meeting Room Booking System (V1)

Dec 16, 2026 · @Yarramreddy Manusha

## Problem statement

Employees need to see which meeting rooms are free and book one without clashing with others. V1 must make double booking impossible, even when two requests arrive at the same moment.

## Target user

**Primary:** an employee booking a meeting room for their team. They want to find a room that fits, book it, and change or cancel it later.

V1 has no login or admin role. Anyone can view, edit or cancel any booking; employee name is a typed label, not an identity.

## Core user flows

**Book a room**

1. View rooms with name, capacity and location. Optionally filter by minimum capacity.
2. Pick a room and enter employee name, meeting title, date, start, end and attendees.
3. Submit. The button and form are disabled while the request runs.
4. On success, show confirmation and refresh the list. On failure, show the reason and keep the entered values.

**View bookings**

1. Open upcoming bookings (not cancelled, end time in the future).
2. Filter by date, room or both.

**Edit a booking**

1. Choose a booking that has not started. The form opens pre-filled.
2. Save. All rules are checked again, ignoring the booking being edited.
3. If it fails, the original booking stays unchanged.

**Cancel a booking**

1. Choose an upcoming or ongoing booking and confirm.
2. It is marked cancelled, not deleted, and the slot becomes free.

**Check the dashboard**

1. See total rooms, today's bookings, occupied now and available now.

## Feature list

### MVP (must ship)

| Area | Features |
| --- | --- |
| Rooms | List with name, capacity, location; capacity filter; at least 5 seeded rooms |
| Booking | Create, view upcoming, filter by date and room, edit, cancel (soft delete) |
| Validation | All rules enforced in the backend; clear error messages |
| Concurrency | PostgreSQL exclusion constraint prevents overlaps |
| Database | Migrations, foreign keys, CHECK constraints |
| Dashboard | Total rooms, today's bookings, occupied now, available now |
| Frontend | Loading, empty, success and error states; no double submission |
| API | REST endpoints with 200, 201, 404, 409, 422 |
| Submission | Git repo, README (setup, assumptions, limitations, incomplete features), screenshots or demo video |

### Recommended (after MVP works)

- pytest cases for booking conflicts, including a simultaneous-request test
- Docker Compose for the full app
- Dashboard refresh every 30–60 seconds
- One structured error format
- Reject cross-midnight bookings
- Block edits to ongoing or completed bookings
- Allow cancelling ongoing meetings
- `is_active` flag on rooms
- Indexes on frequently queried columns

The flows and rules in this PRD assume the recommended behaviour for cross-midnight, editing, cancelling and `is_active`. These are cheap and remove ambiguity, so build them with the MVP.

### Future

- Calendar booking view
- Alternative room suggestions on conflict
- Login, roles and booking ownership
- Room management screens
- Recurring bookings
- Email or calendar notifications

## Business rules, data and API

### Rules

- Employee name and meeting title are required after trimming spaces.
- Attendees is a whole number from 1 to room capacity.
- End is later than start, on the same date.
- Start is not before the current minute.
- A booking occupies `[start, end)`, so 10:00–11:00 and 11:00–12:00 do not overlap.
- Cancelled bookings never block a slot or count in metrics.
- One app time zone (Asia/Kolkata); timestamps stored as `timestamptz`.

### Data model

- `rooms`: id, name (unique), capacity (CHECK > 0), location, is\_active.
- `bookings`: id, room\_id (foreign key), employee\_name, title, attendees (CHECK > 0), start\_at, end\_at (CHECK > start\_at), status (`active` or `cancelled`), created\_at, updated\_at.

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE bookings ADD CONSTRAINT no_room_overlap
EXCLUDE USING gist (
  room_id WITH =,
  tstzrange(start_at, end_at, '[)') WITH &&
) WHERE (status = 'active');
```

The capacity and past-time rules stay in backend code, because a simple CHECK cannot enforce them reliably.

### API

| Endpoint | Purpose | Success | Errors |
| --- | --- | --- | --- |
| `GET /api/rooms?min_capacity=` | List active rooms | 200 | 422 |
| `GET /api/bookings?date=&room_id=` | Upcoming bookings | 200 | 422 |
| `GET /api/bookings/{id}` | One booking | 200 | 404 |
| `POST /api/bookings` | Create | 201 | 404, 409, 422 |
| `PUT /api/bookings/{id}` | Edit | 200 | 404, 409, 422 |
| `POST /api/bookings/{id}/cancel` | Cancel | 200 | 404, 409 |
| `GET /api/dashboard` | Metrics | 200 |  |

422 means invalid input or a broken rule. 409 means an overlap or a booking state that forbids the action.

### Dashboard definitions

- **Total rooms:** active rooms.
- **Today's bookings:** non-cancelled bookings dated today, including finished ones.
- **Occupied now:** rooms with an active booking where start ≤ now < end.
- **Available now:** total rooms minus occupied.

## Edge cases

| Case | Expected result |
| --- | --- |
| Two users book the same slot at once | One gets 201, the other 409 |
| New booking starts when another ends | Allowed |
| New booking contains, sits inside or partly overlaps another | 409 |
| Edit keeps the same time | Allowed; does not conflict with itself |
| Edit moves into a taken slot | 409; original unchanged |
| Start in the past, or end not after start | 422 |
| Attendees 0, negative, decimal or above capacity | 422; decimals are not rounded |
| Name or title is only spaces | 422 |
| Room missing or inactive | 404 |
| Edit an ongoing, completed or cancelled booking | 409 |
| Cancel a completed or already cancelled booking | 409 |
| Booking starts while its edit form is open | Save returns 409 |
| Double click on submit | One booking |
| Server unreachable | Error state with retry; form values kept |
| No rooms or no bookings match filters | Empty state |

## Non-goals

V1 will not include:

- Authentication or permissions
- Multiple time zones
- Creating, editing or deleting rooms in the UI
- Recurring or multi-day bookings
- Approvals, waitlists or check-in
- Notifications or external calendar sync
- Payments, equipment booking or analytics reports
- A native mobile app

## Success metrics

This is a take-home with no live users, so success means passing checks. Targets below are proposed.

| Metric | Target |
| --- | --- |
| Overlapping active bookings in the database | 0 |
| 10 simultaneous requests for one slot | Exactly one 201 and nine 409 |
| Invalid cases in the edge case table rejected by the API | 100% |
| MVP features demonstrable | 100% |
| Fresh setup using only the README | Under 10 minutes |
| First-time user completes a booking | Under 1 minute |

## Assumptions and limitations

- "Available rooms" in the room list means all active rooms. Time availability is checked at booking.
- Without login, anyone can change anyone's booking.
- Cancelling an ongoing meeting frees the room at once. The record stays, but the time actually used is not stored.
- There are no office hours or maximum booking length.
- Lowering a room's capacity later (database only) does not recheck existing bookings.
