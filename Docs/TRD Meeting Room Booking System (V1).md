# TRD: Meeting Room Booking System (V1)

Dec 16, 2026 · @Yarramreddy Manusha

## System architecture overview

A React single-page app calls one FastAPI service, which stores everything in one PostgreSQL database. This is a modular monolith: simple to run, test and explain.

*Diagram: The database is the final guard against double booking (system architecture · 3 components)*

## Frontend responsibilities

The React app (built with Vite, TypeScript recommended) displays data and collects input. It is never the authority on whether a booking is valid.

- **Views:** dashboard, rooms with capacity filter, upcoming bookings with date and room filters, and one booking form for create and edit.
- **Server data:** TanStack Query handles fetching, loading and error states, retries and the 30–60 second dashboard refresh. No global state library.
- **Validation:** check required fields, time order and attendee count for quick feedback. Show backend errors beside the matching field.
- **Conflicts:** on 409, keep the typed values, show the message and refetch bookings.
- **Safety:** disable the form while submitting and confirm before cancelling. Do not auto-retry writes.
- **Time:** display and send times in Asia/Kolkata, whatever the browser's zone.
- **Structure:** `api/` (one typed client), `features/rooms`, `features/bookings`, `features/dashboard`, `components/`.

## Backend responsibilities

FastAPI owns every business rule. It is split into three layers, so rules can be tested without HTTP.

| Layer | Does | Does not |
| --- | --- | --- |
| Routers | Parse requests, set status codes | Contain rules or SQL |
| Services | Apply booking rules, manage transactions | Know about HTTP |
| Models and queries | Read and write PostgreSQL | Decide what is allowed |

**Create a booking**

1. Pydantic validates shape and types. Strings are trimmed; attendees uses a strict integer.
2. The service checks the room is active, capacity, time order, same date and past time.
3. It inserts the row. There is no check-then-insert overlap test, because two requests can both pass it.
4. PostgreSQL rejects an overlap with SQLSTATE `23P01`. The service rolls back and returns 409.

**Edit and cancel:** lock the booking row with `SELECT ... FOR UPDATE`, check its state, then update. This stops a cancel and an edit from overwriting each other. Updating the same row does not conflict with itself.

**Also owned by the backend:** one clock and time zone setting, one error handler, request logging, configuration from environment variables, and `GET /api/health`.

## Database schema

Two tables are enough. The database enforces integrity and overlap rules even if application code has a bug.

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE rooms (
  id        INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name      VARCHAR(100) NOT NULL UNIQUE,
  capacity  INTEGER NOT NULL CHECK (capacity > 0),
  location  VARCHAR(150) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE bookings (
  id            INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  room_id       INTEGER NOT NULL REFERENCES rooms(id) ON DELETE RESTRICT,
  employee_name VARCHAR(100) NOT NULL CHECK (btrim(employee_name) <> ''),
  title         VARCHAR(200) NOT NULL CHECK (btrim(title) <> ''),
  attendees     INTEGER NOT NULL CHECK (attendees > 0),
  start_at      TIMESTAMPTZ NOT NULL,
  end_at        TIMESTAMPTZ NOT NULL,
  status        VARCHAR(10) NOT NULL DEFAULT 'active'
                CHECK (status IN ('active', 'cancelled')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_at > start_at),
  CHECK ((start_at AT TIME ZONE 'Asia/Kolkata')::date
       = (end_at AT TIME ZONE 'Asia/Kolkata')::date),
  CONSTRAINT no_room_overlap EXCLUDE USING gist (
    room_id WITH =,
    tstzrange(start_at, end_at, '[)') WITH &&
  ) WHERE (status = 'active')
);

CREATE INDEX ix_bookings_upcoming ON bookings (end_at) WHERE status = 'active';
CREATE INDEX ix_bookings_room_start ON bookings (room_id, start_at);
```

- Apply the schema through Alembic migrations. Write the exclusion constraint by hand and check it exists in a test.
- The migration user needs permission to create `btree_gist`.
- The application sets `updated_at` on every change.
- Seed at least five rooms with a script that is safe to run twice.

## API structure

JSON over REST under `/api`. Timestamps are ISO 8601 with offset. FastAPI generates the OpenAPI reference at `/docs`.

| Endpoint | Success | Errors |
| --- | --- | --- |
| `GET /api/rooms?min_capacity=` | 200 | 422 |
| `GET /api/bookings?date=&room_id=` | 200 | 422 |
| `GET /api/bookings/{id}` | 200 | 404 |
| `POST /api/bookings` | 201 | 404, 409, 422 |
| `PUT /api/bookings/{id}` | 200 | 404, 409, 422 |
| `POST /api/bookings/{id}/cancel` | 200 | 404, 409 |
| `GET /api/dashboard` | 200 |  |
| `GET /api/health` | 200 | 503 |

The bookings list returns upcoming, non-cancelled bookings sorted by start time.

**Create request**

```json
{
  "room_id": 2,
  "employee_name": "Asha",
  "title": "Sprint planning",
  "attendees": 6,
  "start_at": "2026-12-17T10:00:00+05:30",
  "end_at": "2026-12-17T11:00:00+05:30"
}
```

**Error response** (the same shape for every error, including FastAPI's own validation errors)

```json
{
  "error": {
    "code": "BOOKING_CONFLICT",
    "message": "This room is already booked for that time.",
    "fields": {}
  }
}
```

## Authentication strategy

V1 has no authentication, as the brief states. Anyone who can reach the app can change any booking, so run it only locally or on a trusted network.

- Restrict CORS to the frontend origin. CORS is not access control.
- Validate all input and use parameterised queries through the ORM.
- Keep database credentials in environment variables, out of Git.

**When login is needed:** use the company's single sign-on (OpenID Connect), not custom passwords. Add a `users` table and a nullable `bookings.created_by`, then allow edits only by the owner or an admin. Existing rows stay valid.

## Third-party dependencies

No external services are needed. Use current stable releases and commit lockfiles.

| Dependency | Purpose |
| --- | --- |
| React, Vite | UI and build |
| TanStack Query | Server data and request states |
| React Router | Page navigation |
| FastAPI, Uvicorn | API and server |
| Pydantic | Input validation |
| SQLAlchemy, psycopg | Database access |
| Alembic | Migrations |
| PostgreSQL with `btree_gist` | Storage and overlap protection |
| pytest, HTTPX | Tests |
| Docker Compose | One-command local setup |

## Scalability and stability

One API process and one PostgreSQL instance are enough for one office. The API keeps no state, so more instances can be added without changing booking logic.

**Do now**

- Keep overlap protection in the database, so it holds with any number of API instances.
- Use one database session per request with a small connection pool.
- Test against real PostgreSQL, not SQLite: conflicts, back-to-back slots, edits, cancellations and simultaneous requests.
- Inject the clock in services, so past-time and occupancy tests are repeatable.
- Back up the database if the app holds real bookings.

**Add only when measured**

| Signal | Response |
| --- | --- |
| Booking lists become large or slow | Add pagination and tune indexes |
| API is CPU-bound | Run more instances |
| Database connections run out | Add PgBouncer |
| Dashboard polling loads the database | Cache for a few seconds |

**Not needed:** microservices, message queues, Redis, WebSockets, Kubernetes or table partitioning.
