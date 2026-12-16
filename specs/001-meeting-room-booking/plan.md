# Implementation Plan & Technical Architecture: Meeting Room Booking System (V1)

**Branch**: `001-meeting-room-booking` | **Date**: 2026-12-16 | **Spec**: [spec.md](./spec.md)

## Summary

The Mirafra Meeting Room Booking System (V1) is a modular monolith consisting of a **React.js + Vite (JavaScript)** single-page application communicating over **JSON REST APIs** with a **Python + FastAPI** backend backed by **PostgreSQL (`btree_gist`)**. All business rules, `Asia/Kolkata` time evaluation, row locking (`SELECT ... FOR UPDATE`), and database exclusion constraints (`no_room_overlap` on `[start_at, end_at)`) are owned server-side so concurrent overlapping bookings are impossible even under simultaneous requests.

---

## Technical Context

- **Frontend Language/Runtime:** JavaScript (ES2022+, React.js 18/19, Vite, Node.js 22 LTS) — **no TypeScript** (`User Decision #8`; overrides `App.tsx` filename note in `Implementation Roadmap`).
- **Frontend Dependencies:** `react`, `react-dom`, `react-router-dom`, `@tanstack/react-query`, plain CSS with CSS variables/modules (recommended; Tailwind CSS optional).
- **Backend Language/Runtime:** Python 3.12+ (Docker `python:3.12-slim`; local Python 3.14 compatible).
- **Backend Dependencies:** `fastapi`, `uvicorn[standard]`, `pydantic`, `sqlalchemy`, `psycopg[binary]`, `alembic`, `pydantic-settings`, `pytest`, `httpx`.
- **Storage:** PostgreSQL 16 (`postgres:16-alpine`) with `btree_gist` extension.
- **Testing:** `pytest` + `httpx` against real PostgreSQL (never SQLite), including injected server clock fixtures and multi-threaded 10-request concurrency tests; Vite production build + E2E verification for frontend.
- **Target Platform:** Local development & Docker Compose containers (`frontend`, `backend`, `db`).
- **Project Type:** Full-stack web application (modular monolith).
- **Constraints:** Single time zone (`Asia/Kolkata`), no V1 authentication, `start_at >= floor_to_minute(now)`, no cross-midnight bookings, unified JSON error envelope, `< 10 minute` fresh-clone setup via `README.md`.
- **Scale/Scope:** Single-office deployment (6 routes, 2 database tables, 8 REST endpoints, 5–6 seeded rooms).

---

## Constitution Check

*Pre-Design & Post-Design Gate Evaluation against `.specify/memory/constitution.md` (v1.0.0):*

| Principle | Gate Requirement | Status |
| --- | --- | --- |
| I. Database-Enforced Concurrency & Integrity | `btree_gist` exclusion constraint `no_room_overlap`, `[start_at, end_at)` range, `SELECT ... FOR UPDATE`, `23P01` -> `409` | **PASS** — Designed in `data-model.md` and `services/bookings.py` |
| II. Backend Rule Authority & Layered Boundaries | Strict Routers -> Services -> Models/Queries separation; injectable `Asia/Kolkata` clock; `floor_to_minute(now)` | **PASS** — Enforced in backend module layout |
| III. Real-Database Testing & Phase-Gated Delivery | `pytest` + `httpx` against real PostgreSQL; 10-parallel-request test; tests in Phases 1, 3, 4 | **PASS** — Covered in Testing Strategy & Quickstart |
| IV. Explicit Error Contract & Honest UI State | Unified JSON envelope with `dict[str, str]` `fields`; TanStack Query; no optimistic updates; no mutation auto-retry | **PASS** — Covered in `api-contract.md` and Frontend Architecture |
| V. Modular Monolith Simplicity & Authoritative Stack | React.js + Vite + JS, FastAPI, PostgreSQL, REST, Git, Docker Compose; no V1 auth or unapproved infra | **PASS** — Strictly adheres to TRD + User Decision #8 |

---

## 1. Frontend Architecture & Routing

- **Entry & Shell (`src/main.jsx`, `src/App.jsx`):**
  - Wraps app in `QueryClientProvider` (TanStack Query with `retry: false` on mutations, sensible read retries) and `BrowserRouter`.
  - Shared `Layout` component renders the persistent navigation bar (`App Name`, `Dashboard`, `Rooms`, `Bookings`, active route highlight, and **Book a room** CTA button to `/bookings/new`).
- **Routes (6 total, matching `Application Workflow`):**
  - `/` → `DashboardPage` (4 metric cards, 30–60s `refetchInterval`, **Book a room**, **View bookings**, **Retry**).
  - `/rooms` → `RoomsPage` (URL-synced `?min_capacity=`, active room cards, **Book** button linking to `/bookings/new?room_id=<id>`, **Clear filter**, **Retry**).
  - `/bookings` → `BookingsPage` (URL-synced `?date=&room_id=`, upcoming/ongoing list sorted by `start_at`, row actions **Edit** when `now < start_at` and **Cancel** when `now < end_at`, in-page `CancelBookingDialog`, success banner).
  - `/bookings/new` → `CreateBookingPage` (reads optional `?room_id=`, renders shared `BookingForm` in create mode).
  - `/bookings/:id/edit` → `EditBookingPage` (fetches `GET /api/bookings/{id}`; renders shared `BookingForm` in edit mode if `status === 'active'` and `now < start_at`, otherwise shows non-editable explanation card with **Back to bookings**).
  - `*` → `NotFoundPage` (recovery view with **Go to dashboard**).
- **State Ownership (`Implementation Roadmap § State management plan`):**
  - Server cache in TanStack Query: `['rooms', minCapacity]`, `['bookings', date, roomId]`, `['booking', id]`, `['dashboard']`.
  - Mutations (`create`, `edit`, `cancel`) invalidate `['bookings']`, `['booking', id]`, and `['dashboard']` on success; on `409`, invalidate `['bookings']` and keep form values open.
  - Filter state lives in `useSearchParams()` URL query params; form values and field/submit errors live in local component state + mutation state.
- **Timezone Helper (`src/utils/datetime.js`):** Formats all API timestamps in `Asia/Kolkata` (`Intl.DateTimeFormat`) and serializes form date + `HH:MM` values explicitly with `+05:30` offset.

---

## 2. Backend Architecture & Module Boundaries

Three-layer modular monolith inside `backend/app/` (`TRD § Backend responsibilities`, `Implementation Roadmap § Backend wiring order`):

1. **`core/` (Cross-Cutting Infrastructure):**
   - `config.py`: Pydantic `BaseSettings` reading `DATABASE_URL`, `APP_TIMEZONE` (`Asia/Kolkata`), `CORS_ORIGINS`, `LOG_LEVEL`, `DB_POOL_SIZE`.
   - `database.py`: Synchronous SQLAlchemy engine + `SessionLocal` factory + `get_db` request-scoped session dependency (commit/rollback/close lifecycle).
   - `clock.py`: `Clock` dependency (`now()` returning timezone-aware `datetime` in `Asia/Kolkata`, plus `floor_to_minute(dt)`) injectable via FastAPI `Depends` and direct service arguments for deterministic tests.
   - `errors.py`: Domain exception hierarchy (`AppError` -> `ValidationDomainError` `422`, `NotFoundDomainError` `404`, `BookingConflictError` `409`, `InvalidBookingStateError` `409`, `ServiceUnavailableError` `503`) + FastAPI handlers overriding `RequestValidationError`, `HTTPException`, and unhandled errors into the single JSON error envelope.
   - `logging.py`: Structured request/error logging middleware (`method`, `path`, `status_code`, `duration_ms`, error code).
2. **`models/` (SQLAlchemy ORM Layer — persistence only, no policy logic):**
   - `room.py`: `Room` ORM model mapped to `rooms`.
   - `booking.py`: `Booking` ORM model mapped to `bookings` (with `CheckConstraint` and `ExcludeConstraint` declarations matching Alembic).
3. **`schemas/` (Pydantic v2 Contracts):**
   - `room.py`: `RoomResponse`, `RoomFilterParams`.
   - `booking.py`: `BookingCreate`, `BookingUpdate`, `BookingResponse`, `BookingFilterParams` (whitespace trimming, `StrictInt` for `attendees` to reject `2.0`/`"5"`, timezone-aware `datetime` checks).
   - `dashboard.py`: `DashboardResponse`, `HealthResponse`, `ErrorEnvelope`.
4. **`services/` (Pure Business Rules & Transaction Boundaries — no HTTP/FastAPI imports):**
   - `rooms.py`: List active rooms with optional `min_capacity`.
   - `bookings.py`:
     - `create_booking(db, payload, clock)`: Verify active room (`404` if missing/inactive), validate capacity, `end_at > start_at`, same IST date, `start_at >= floor_to_minute(clock.now())`, insert and flush/commit; catch `IntegrityError` with SQLSTATE `23P01` → rollback → raise `BookingConflictError` (`409`).
     - `list_bookings(db, date_filter, room_id, clock)` & `get_booking(db, booking_id)`.
     - `update_booking(db, booking_id, payload, clock)`: Begin transaction, `SELECT ... FOR UPDATE` on `bookings`, verify `404`, check `status == 'active'` and `clock.now() < start_at` (`409 INVALID_BOOKING_STATE` otherwise), verify active room (`404`), revalidate all rules, update fields + `updated_at = clock.now()`, commit; map `23P01` → `409 BOOKING_CONFLICT`.
     - `cancel_booking(db, booking_id, clock)`: Begin transaction, `SELECT ... FOR UPDATE`, verify `404`, check `status == 'active'` and `clock.now() < end_at` (`409 INVALID_BOOKING_STATE` otherwise), set `status = 'cancelled'` + `updated_at`, commit.
   - `dashboard.py`: Single consistent read against `clock.now()` in `Asia/Kolkata` computing `total_rooms`, `todays_bookings`, `occupied_now`, `available_now`.
5. **`routers/` (HTTP Boundary — no SQL, no business rules):**
   - `health.py`, `rooms.py`, `bookings.py`, `dashboard.py` mounted under `/api` in `main.py`.

---

## 3. Database Architecture, Entities, Relationships & Integrity Rules

Fully specified in [data-model.md](./data-model.md):
- Two tables: `rooms` (1) → `bookings` (many, `ON DELETE RESTRICT`).
- `btree_gist` extension enabled in the initial Alembic migration (`backend/alembic/versions/`), with hand-written `no_room_overlap` exclusion constraint (`room_id WITH =, tstzrange(start_at, end_at, '[)') WITH && WHERE (status = 'active')`), `CHECK` constraints (capacity > 0, trimmed non-empty strings, attendees > 0, `end_at > start_at`, same `Asia/Kolkata` date, valid `status`), and indexes `ix_bookings_upcoming` and `ix_bookings_room_start`.
- Idempotent seed script at `backend/scripts/seed.py` inserting 6 default office rooms (`ON CONFLICT (name) DO NOTHING`).
- `database/` holds optional Postgres initialization SQL (e.g., ensuring `btree_gist` on DB init if needed) and database schema/operations documentation (`database/README.md`).

---

## 4. Authentication, Authorization, Roles & Permissions

- **V1 Posture (`PRD § Non-goals`, `Application Workflow § Authentication flow`):** No login, registration, password reset, JWT/session, or role-based access control.
- Any user reaching the application can view rooms, view bookings, create bookings, edit unstarted bookings, and cancel non-ended bookings. `employee_name` is descriptive text only.
- **Future Evolution Path (`TRD § Authentication strategy`):** OpenID Connect SSO + `users` table + nullable `bookings.created_by` preserving existing rows.

---

## 5. API Design & Frontend/Backend Communication

- Specified completely in [api-contract.md](./contracts/api-contract.md).
- Single typed/structured fetch wrapper in `frontend/src/api/client.js` normalizing network failures vs. structured API error envelopes (`error.code`, `error.message`, `error.fields`) so components distinguish "Server unreachable / connection lost" from `422` field errors and `409` state/overlap conflicts.
- `VITE_API_BASE_URL` configures the API origin (defaulting to `/api` via Vite dev proxy or `http://localhost:8000`).

---

## 6. Validation & Error-Handling Strategy

- **Two-tier validation:**
  - Frontend (`BookingForm` + filters): instant feedback for required trimmed text, `end > start`, `start >= floor_to_minute(now)`, whole number `1 <= attendees <= room.capacity`.
  - Backend (Pydantic + Service + PostgreSQL): authoritative enforcement of every rule; Pydantic `RequestValidationError` handler maps `loc` paths to `error.fields: dict[str, str]` with HTTP `422 VALIDATION_ERROR`.
- **Conflict & State Handling:**
  - Postgres `23P01` (`ExclusionViolation` on `no_room_overlap`) is caught in `services/bookings.py`, triggers `db.rollback()`, and maps to `409 BOOKING_CONFLICT`.
  - Invalid lifecycle transitions (`edit` when `now >= start_at` or cancelled; `cancel` when `now >= end_at` or cancelled) raise `409 INVALID_BOOKING_STATE`.
  - Frontend locks submit controls (`isPending`), never auto-retries mutations, keeps user input intact on `409`/`422`/network error, and renders `error.fields` inline next to matching inputs while placing non-field/conflict errors above the action button.

---

## 7. Security & Configuration

- **CORS:** Restricted via `CORS_ORIGINS` env variable to the frontend origin (`http://localhost:5173` locally).
- **SQL Injection Prevention:** Parameterised queries exclusively via SQLAlchemy ORM/Core.
- **Secrets & Environment Management:** `.env.example` committed; `.env` ignored by `.gitignore`. No hardcoded DB passwords in application code.
- **Network Boundary Notice:** Documented in `README.md` that V1 has no authentication and must run locally or on a trusted internal network.

---

## 8. Logging & Observability

- Backend configures standard Python `logging` (configurable `LOG_LEVEL`, default `INFO`) with request middleware logging HTTP method, path, status code, and latency (`ms`), plus structured error-code logging on `4xx`/`5xx` and full stack trace logging only on unexpected `500`s (never leaking internal SQL/tracebacks to API clients).
- `GET /api/health` executes `SELECT 1` against PostgreSQL and returns `200` or `503 SERVICE_UNAVAILABLE` for container healthchecks and setup verification.

---

## 9. Testing Strategy

Aligned with `Implementation Roadmap` Phases 1, 3, 4 and `TRD § Scalability and stability`:
- **Real PostgreSQL Only:** Test suite (`backend/tests/`) connects to a dedicated PostgreSQL test database (never SQLite) with Alembic migrations applied and table truncation/cleanup between tests.
- **Phase 1 DB Tests:** Verify `btree_gist` extension exists, `no_room_overlap` constraint exists, direct overlapping SQL `INSERT` raises `23P01`, back-to-back `[10:00, 11:00)` + `[11:00, 12:00)` succeeds, cross-midnight CHECK fails, and `seed.py` is idempotent.
- **Phase 3 Core Booking & Concurrency Tests:** Test all `422`/`404` edge cases (blank trimmed strings, `attendees` = `0` / `-1` / `2.0` / `"5"` / `> capacity`, `start_at < floor_to_minute(now)`, `start_at == floor_to_minute(now)` accepted, `end_at <= start_at`, cross-midnight, inactive room), plus **10-thread parallel booking test** using independent DB sessions/HTTP clients proving exactly **one `201`** and **nine `409`**.
- **Phase 4 Management & Dashboard Tests:** Clock-injected tests for `start_at <= now < end_at` (edit blocked `409`, cancel allowed `200`), `now >= end_at` (edit & cancel blocked `409`), edit-keeps-own-slot allowed, `SELECT ... FOR UPDATE` concurrent edit/cancel race, `GET /api/bookings?date=&room_id=` in `Asia/Kolkata`, and Dashboard metric counts across active/cancelled/finished/ongoing states.
- **Frontend Verification:** `npm run build` check + E2E verification across all 6 routes, double-submit lock, `409` value retention, URL filter persistence, and 30–60s polling.

---

## 10. Local Development & Deployment Approach

- **Docker Compose (`docker-compose.yml`):** Defines `db` (`postgres:16-alpine` with healthcheck and named volume), `backend` (runs migrations + optional seed/start Uvicorn on `:8000`, `depends_on: db` healthy), and `frontend` (`node:22-alpine` on `:5173`, `depends_on: backend`).
- **Local Dev Workflow:** `docker compose up -d db` + local `uvicorn app.main:app --reload` in `backend/` + `npm run dev` in `frontend/` (with Vite `/api` proxy to `http://localhost:8000`).
- **Fresh-Clone Runbook:** `README.md` documents prerequisites, `.env` copy, single-command `docker compose up --build`, seed verification, and test execution in under 10 minutes.

---

## 11. Folder Structure (`frontend/`, `backend/`, `database/`)

```text
Mirafra/
├── backend/
│   ├── alembic/
│   │   ├── env.py
│   │   └── versions/
│   │       └── 0001_initial_schema.py
│   ├── alembic.ini
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py                  # FastAPI app, CORS, middleware, error handlers, routers
│   │   ├── core/
│   │   │   ├── config.py            # Environment settings (DB URL, Asia/Kolkata, CORS)
│   │   │   ├── database.py          # SQLAlchemy engine, SessionLocal, get_db
│   │   │   ├── clock.py             # Injectable IST clock & floor_to_minute
│   │   │   ├── errors.py            # Domain exceptions & unified error envelope handlers
│   │   │   └── logging.py           # Request/error logging setup
│   │   ├── models/
│   │   │   ├── room.py              # Room ORM model
│   │   │   └── booking.py           # Booking ORM model
│   │   ├── schemas/
│   │   │   ├── common.py            # ErrorEnvelope schema
│   │   │   ├── room.py              # RoomResponse, RoomFilterParams
│   │   │   ├── booking.py           # BookingCreate/Update/Response, BookingFilterParams
│   │   │   └── dashboard.py         # DashboardResponse, HealthResponse
│   │   ├── services/
│   │   │   ├── rooms.py             # Active rooms query & filtering
│   │   │   ├── bookings.py          # Create, list, get, update, cancel + FOR UPDATE + 23P01
│   │   │   └── dashboard.py         # Dashboard metric aggregation
│   │   └── routers/
│   │       ├── health.py            # GET /api/health
│   │       ├── rooms.py             # GET /api/rooms
│   │       ├── bookings.py          # GET/POST/PUT/cancel booking endpoints
│   │       └── dashboard.py         # GET /api/dashboard
│   ├── scripts/
│   │   └── seed.py                  # Idempotent 6-room seed script
│   ├── tests/
│   │   ├── conftest.py              # Real Postgres fixtures & clock overrides
│   │   ├── test_db_constraints.py   # Phase 1 migration, btree_gist, seed idempotency
│   │   ├── test_rooms_health.py     # Phase 2 health & rooms API
│   │   ├── test_booking_rules.py    # Phase 3 rules, edge cases, IST midnight/minute boundary
│   │   ├── test_concurrency.py      # Phase 3 10-parallel-request Postgres conflict proof
│   │   └── test_booking_mgmt.py     # Phase 4 list/filter, edit/cancel locks, dashboard
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js               # React plugin + /api dev proxy
│   ├── Dockerfile
│   └── src/
│       ├── main.jsx                 # App bootstrap, QueryClientProvider, BrowserRouter
│       ├── App.jsx                  # 6 routes + shared Layout
│       ├── styles/
│       │   ├── tokens.css           # Color, spacing, typography variables
│       │   └── global.css           # Base layout & shared styles
│       ├── utils/
│       │   └── datetime.js          # Asia/Kolkata formatting & +05:30 serialization
│       ├── api/
│       │   ├── client.js            # Fetch wrapper & normalized ApiError
│       │   ├── rooms.js             # fetchRooms
│       │   ├── bookings.js          # fetchBookings, fetchBooking, createBooking, updateBooking, cancelBooking
│       │   └── dashboard.js         # fetchDashboard
│       ├── components/
│       │   ├── Navbar.jsx
│       │   ├── LoadingState.jsx
│       │   ├── EmptyState.jsx
│       │   ├── ErrorState.jsx
│       │   └── ConfirmDialog.jsx
│       └── features/
│           ├── dashboard/
│           │   └── DashboardPage.jsx
│           ├── rooms/
│           │   └── RoomsPage.jsx
│           ├── bookings/
│           │   ├── BookingsPage.jsx
│           │   ├── BookingForm.jsx
│           │   ├── CreateBookingPage.jsx
│           │   └── EditBookingPage.jsx
│           └── not-found/
│               └── NotFoundPage.jsx
├── database/
│   ├── init/
│   │   └── 01_extensions.sql        # Optional Postgres init SQL (CREATE EXTENSION btree_gist)
│   └── README.md                    # Database design, backup & migration notes
├── docker-compose.yml
├── .env.example
└── README.md
```

---

## 12. External Integrations & Dependencies

- **External Integrations:** None in V1 (`TRD § Third-party dependencies`, `PRD § Non-goals` — no SSO, email, calendar sync, Redis, queues, or external APIs).
- **Approved Dependencies:**
  - Frontend: `react`, `react-dom`, `react-router-dom`, `@tanstack/react-query`, `vite`, `@vitejs/plugin-react`
  - Backend: `fastapi`, `uvicorn[standard]`, `pydantic`, `pydantic-settings`, `sqlalchemy`, `psycopg[binary]`, `alembic`, `pytest`, `httpx`
  - Infrastructure: `PostgreSQL` (`btree_gist`), `Docker Compose`

---

## Complexity Tracking

No Constitution Check violations; all boundaries remain strictly within the modular monolith architecture.
