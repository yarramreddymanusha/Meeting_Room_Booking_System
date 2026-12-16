# Implementation Roadmap: Meeting Room Booking (V1)

Dec 16, 2026 · @Yarramreddy Manusha

## Starting point and target structure

No existing codebase was supplied, so this roadmap starts from an empty repository and follows the TRD.

```text
backend/
  app/
    main.py          app, CORS, routers, error handlers
    core/            config, database, clock, errors
    models/          room.py, booking.py
    schemas/         room.py, booking.py, dashboard.py
    services/        rooms.py, bookings.py, dashboard.py
    routers/         rooms.py, bookings.py, dashboard.py, health.py
  alembic/
  scripts/seed.py
  tests/
frontend/
  src/
    api/             client, rooms, bookings, dashboard
    features/        rooms, bookings, dashboard
    components/      loading, empty, error, dialog
    App.tsx
docker-compose.yml
README.md
```

## Dependency order

Database first, backend rules second, screens last.

*Diagram: Booking rules must be proven before the screens that write (dependency order · 8 phases)*

## Step-by-step phases

Do not start a phase until the previous exit check passes. Commit at the end of each one.

| Phase | Build | Exit check |
| --- | --- | --- |
| 0. Setup | Repo, folders, PostgreSQL in Docker Compose, env file example | App connects to the database |
| 1. Database | Models, migration, constraints, seed script | Overlapping SQL insert is rejected; seed runs twice safely |
| 2. Backend base | Config, session, clock, error format, health, rooms API | Rooms list and capacity filter work in `/docs` |
| 3. Booking core | Create booking, all rules, conflict mapping | Rule tests pass; 10 parallel requests give one 201, nine 409 |
| 4. Booking management | List, get, edit, cancel, dashboard | Edit and cancel state tests pass |
| 5. Frontend reads | API client, rooms, bookings list, dashboard | Loading, empty and error states visible |
| 6. Frontend writes | Create, edit, cancel | 409 keeps form values; double click makes one booking |
| 7. Release | Full Docker Compose, README, screenshots or video | Fresh clone runs using only the README |

Write tests inside phases 1, 3 and 4, not at the end. If time runs short, cut Docker for the app before cutting conflict tests.

## Backend wiring order

Wire from the database outward, so each file imports only things that already exist.

1. `core/config.py`: database URL, time zone, allowed origin.
2. `core/database.py`: engine, session per request.
3. `models/`: rooms, then bookings.
4. Alembic migration, including `btree_gist` and the exclusion constraint.
5. `scripts/seed.py`.
6. `core/clock.py` and `core/errors.py`.
7. `main.py` with error handlers, CORS and the health router.
8. Rooms: schema, service, router.
9. Bookings create: schema, service rules, `23P01` to 409 mapping, router.
10. Bookings list and get.
11. Edit and cancel with row locking.
12. Dashboard.

## State management plan

The server is the source of truth. No Redux or global store.

| State | Where it lives |
| --- | --- |
| Rooms | TanStack Query, key `['rooms', minCapacity]` |
| Bookings | TanStack Query, key `['bookings', date, roomId]` |
| One booking | TanStack Query, key `['booking', id]` |
| Dashboard | TanStack Query, key `['dashboard']`, refetch every 30–60 seconds |
| Filters | URL query parameters |
| Form values | Local component state |
| Submitting, errors | The mutation's own state |

- After create, edit or cancel, invalidate `bookings`, `booking` and `dashboard`.
- On 409, invalidate `bookings` and keep the form open.
- No optimistic updates. A booking appears only after the server accepts it.
- Turn off automatic retry for mutations.

## Data flow mapping

| Action | Frontend | API | Backend and database | Screen result |
| --- | --- | --- | --- | --- |
| Browse rooms | Capacity filter | `GET /api/rooms` | Select active rooms | Room list |
| View bookings | Date and room filters | `GET /api/bookings` | Select active, not ended | Booking list |
| Create | Submit form | `POST /api/bookings` | Validate, insert, constraint check | Success or field error |
| Edit | Load then save | `GET`, `PUT /api/bookings/{id}` | Lock, check state, validate, update | Updated list or unchanged |
| Cancel | Confirm | `POST /api/bookings/{id}/cancel` | Lock, check state, set `cancelled` | Booking removed, slot free |
| Dashboard | Timed refetch | `GET /api/dashboard` | Count using the server clock | Four metrics |

Times leave the browser with `+05:30`, are stored as `timestamptz`, and are shown in Asia/Kolkata.

## Risk areas

Highest risk first.

| Risk | Control | Phase |
| --- | --- | --- |
| Exclusion constraint missing from the migration | Hand-write it; test with a direct insert | 1 |
| Concurrency test shares one session and proves nothing | Separate sessions against real PostgreSQL | 3 |
| Time zone shifts date or past-time checks | Timezone-aware values only; test around midnight | 2–4 |
| Constraint error becomes a 500 | Catch `23P01`, roll back, return 409 | 3 |
| Edit and cancel race | `SELECT ... FOR UPDATE` | 4 |
| `2.0` or `"5"` accepted as attendees | Strict integer type and tests | 3 |
| FastAPI default errors differ from yours | Override the validation error handler | 2 |
| Stale screen after a write | Invalidate queries | 6 |
| Scope creep from bonus features | Nothing from Future before phase 7 passes | All |

**Interview prep:** be ready to explain the constraint and the `[)` range, and to add a small rule live.
