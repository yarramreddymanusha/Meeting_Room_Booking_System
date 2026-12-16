# Tasks: Meeting Room Booking System (V1)

**Input**: Design documents from `specs/001-meeting-room-booking/`
**Prerequisites**: [spec.md](./spec.md), [plan.md](./plan.md), [research.md](./research.md), [data-model.md](./data-model.md), [api-contract.md](./contracts/api-contract.md), [quickstart.md](./quickstart.md), [.specify/memory/constitution.md](../../.specify/memory/constitution.md), [Docs/DESIGN.md](../../Docs/DESIGN.md), [Docs/ANTIGRAVITY_MULTI_AGENT_RUNBOOK.md](../../Docs/ANTIGRAVITY_MULTI_AGENT_RUNBOOK.md)

**Scope Guardrails (V1 Mandatory)**:
- JavaScript (`.jsx`/`.js`, **no TypeScript**) on frontend; Python + FastAPI + SQLAlchemy (sync) + `psycopg[binary]` + Alembic on backend; PostgreSQL 16 (`btree_gist`) only (**never substitute SQLite**).
- Exactly 6 UI routes (`/`, `/rooms`, `/bookings`, `/bookings/new`, `/bookings/:id/edit`, `*`), 8 API endpoints (`/api/health`, `/api/rooms`, `/api/bookings`, `/api/bookings/{id}`, `POST /api/bookings`, `PUT /api/bookings/{id}`, `POST /api/bookings/{id}/cancel`, `/api/dashboard`), and 2 database tables (`rooms`, `bookings`).
- No login, authentication, roles, admin UI, room CRUD, recurring bookings, notifications, calendar integrations, or extra infrastructure.

> **PostgreSQL 16 & Docker Verification Gate (Active Environment Blocker):**
> Docker Desktop and local PostgreSQL 16 are currently unavailable in this environment. Per Constitution III and project rules, **SQLite MUST NOT be substituted**, and **no unexecuted test may be reported as passing**.
> - Static implementation artifacts (`.gitignore`, `.env.example`, `docker-compose.yml`, ORM models, Alembic migration, seed script, backend modules, and test files) may be authored when their milestone is approved, **but** every task or milestone gate requiring PostgreSQL execution (`T003` Compose validation, `T008` migration run, `T009` seed execution, `T010`, `T015`, `T018`, `T019`, `T023`, and `T036`) **MUST remain `BLOCKED`** until real PostgreSQL 16 with `btree_gist` (via Docker Desktop or local PostgreSQL 16) is available and verified.
> - Frontend full-stack integration (`T032`–`T034`, `T036`) cannot be marked verified until the backend + PostgreSQL 16 gate passes.

---

## Exclusive File Ownership Matrix

| Workstream Owner | Exclusive Owned Files / Paths | Shared / Read-Only Restrictions |
|---|---|---|
| **Coordinator** | `Docs/Memory.md`, `specs/001-meeting-room-booking/tasks.md`, `.gitignore`, `.env.example`, `docker-compose.yml`, `README.md` | Must not edit specialist files concurrently |
| **Database** | `backend/alembic/**`, `backend/scripts/**`, `backend/app/__init__.py` (creates in M1), `backend/app/models/**` (creates in M1; hands off to Backend after M1), `backend/tests/test_db_constraints.py`, `database/**` | Must not edit routers, services, schemas, frontend, or frozen contracts |
| **Backend** | `backend/requirements.txt`, `backend/Dockerfile`, `backend/app/core/**`, `backend/app/schemas/**`, `backend/app/services/**`, `backend/app/routers/**`, `backend/app/main.py`, `backend/tests/conftest.py`, `backend/tests/test_rooms_health.py`, `backend/tests/test_booking_rules.py`, `backend/tests/test_concurrency.py`, `backend/tests/test_booking_mgmt.py` | Must not edit Alembic migrations, `frontend/**`, or frozen contracts |
| **Frontend** | `frontend/**` | Must not edit `backend/**`, `database/**`, `docker-compose.yml`, or frozen contracts |
| **QA** | Verification execution, `specs/001-meeting-room-booking/qa-report.md` (if needed), E2E verification runs | Must not alter product scope, API contracts, or architecture |

---

## Phase 1: Setup — Repository & Runtime Foundation (Milestone 1, Group A)

**Purpose**: Create repository hygiene, environment configuration, backend dependency manifest/Dockerfile, and Docker Compose orchestration without real credentials.

- [x] T001 [P] Create root `.gitignore` excluding `.env`, `__pycache__/`, `.venv/`, `node_modules/`, `frontend/dist/`, `.pytest_cache/`, and local OS/IDE noise in `.gitignore`
  - **Owner**: Coordinator | **Prerequisites**: M0 approved | **Parallel**: Yes (with T002, T004)
  - **Traces to**: NFR-005, Constitution V
  - **Acceptance & Verification**: `git status` shows `.env` and build/cache artifacts ignored; no secrets tracked.
- [x] T002 [P] Create root `.env.example` defining `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `DATABASE_URL`, `TEST_DATABASE_URL`, `APP_TIMEZONE=Asia/Kolkata`, `CORS_ORIGINS=http://localhost:5173`, `LOG_LEVEL=INFO`, and `VITE_API_BASE_URL=/api` in `.env.example`
  - **Owner**: Coordinator | **Prerequisites**: M0 approved | **Parallel**: Yes (with T001, T004)
  - **Traces to**: NFR-004, NFR-005, Plan § 7 & § 10
  - **Acceptance & Verification**: All required config keys documented with safe local/placeholder values; zero real credentials.
- [ ] T003 Create `docker-compose.yml` defining `db` (`postgres:16-alpine` with `pg_isready` healthcheck and named volume), `backend` (`python:3.12-slim`, port `8000`, depends on `db` healthy), and `frontend` (`node:22-alpine`, port `5173`, depends on `backend`; expects `frontend/Dockerfile` from T024 before full build in T036) in `docker-compose.yml`
  - **Owner**: Coordinator | **Prerequisites**: T002, T004 | **Parallel**: No
  - **Traces to**: NFR-004, Plan § 10, Research R-4
  - **Acceptance & Verification**: Compose YAML references exact env vars from `.env.example` (`T002`) and `backend/Dockerfile` (`T004`); `docker compose config` verification remains **`BLOCKED`** until Docker Desktop is available.
- [x] T004 [P] Create `backend/requirements.txt` and `backend/Dockerfile` pinning `fastapi`, `uvicorn[standard]`, `pydantic`, `pydantic-settings`, `sqlalchemy`, `psycopg[binary]`, `alembic`, `pytest`, `httpx` in `backend/requirements.txt` and `backend/Dockerfile`
  - **Owner**: Backend | **Prerequisites**: M0 approved | **Parallel**: Yes (with T001, T002)
  - **Traces to**: Plan § Technical Context, § 10, § 12
  - **Acceptance & Verification**: `pip install -r backend/requirements.txt` inside a local Python virtual environment succeeds and all declared packages import cleanly.

**Checkpoint (Group A)**: `.gitignore`, `.env.example`, `backend/requirements.txt`, `backend/Dockerfile`, and `docker-compose.yml` exist with zero secrets; `docker compose config` marked `BLOCKED` if Docker is unavailable.

---

## Phase 2: Foundational — PostgreSQL Schema, Migrations, Seed & DB Integrity Tests (Milestone 1, Group B)

**Purpose**: Establish authoritative PostgreSQL schema, `btree_gist` exclusion constraint, ORM models, idempotent 6-room seed, and real-PostgreSQL constraint proofs.
**CRITICAL GATE**: Backend DB integration and booking implementation tests MUST remain **`BLOCKED`** until `T008`–`T010` pass against real PostgreSQL 16 (never SQLite).

- [x] T005 [P] Create optional PostgreSQL initialization SQL (`CREATE EXTENSION IF NOT EXISTS btree_gist;`) and database operations documentation in `database/init/01_extensions.sql` and `database/README.md`
  - **Owner**: Database | **Prerequisites**: T003 | **Parallel**: Yes (with T006–T009 after T003)
  - **Traces to**: NFR-001, Plan § 3, Memory Decision (Alembic authoritative; `database/` init/docs only)
  - **Acceptance & Verification**: `database/` contains no competing migration runner; clearly states `backend/alembic/` is authoritative.
- [x] T006 Create package marker `backend/app/__init__.py`, SQLAlchemy ORM `Base` in `backend/app/models/__init__.py`, and `Room` model covering `data-model.md` `rooms.id`, `rooms.name`, `rooms.capacity`, `rooms.location`, and `rooms.is_active` in `backend/app/models/room.py`
  - **Owner**: Database | **Prerequisites**: T004 | **Parallel**: No
  - **Traces to**: FR-004, NFR-001, `data-model.md` (`rooms.id`, `rooms.name`, `rooms.capacity`, `rooms.location`, `rooms.is_active`)
  - **Acceptance & Verification**: `Room` maps to `rooms` with `INTEGER` identity PK, unique `name` (`VARCHAR(100)`), `capacity > 0` CHECK, `location` (`VARCHAR(150)`), `is_active` (`BOOLEAN DEFAULT TRUE`); `python -c "from app.models import Room"` succeeds.
- [x] T007 Create `Booking` SQLAlchemy ORM model covering `data-model.md` `bookings.id`, `bookings.room_id`, `bookings.employee_name`, `bookings.title`, `bookings.attendees`, `bookings.start_at`, `bookings.end_at`, `bookings.status`, `bookings.created_at`, `bookings.updated_at`, `no_room_overlap`, and indexes in `backend/app/models/booking.py`
  - **Owner**: Database | **Prerequisites**: T006 | **Parallel**: No
  - **Traces to**: FR-006, FR-007, FR-010, FR-011, NFR-001, `data-model.md` (`bookings.id`, `bookings.room_id`, `bookings.employee_name`, `bookings.title`, `bookings.attendees`, `bookings.start_at`, `bookings.end_at`, `bookings.status`, `bookings.created_at`, `bookings.updated_at`)
  - **Acceptance & Verification**: `Booking` matches every `CHECK`, `FK ON DELETE RESTRICT`, `TIMESTAMPTZ`, `ExcludeConstraint` (`no_room_overlap`), and partial/composite index in `data-model.md`; `python -c "from app.models import Booking"` succeeds.
- [ ] T008 Initialize Alembic configuration and hand-write initial migration creating `btree_gist`, `rooms`, `bookings`, all `CHECK` constraints, `no_room_overlap` (`EXCLUDE USING gist (room_id WITH =, tstzrange(start_at, end_at, '[)') WITH &&) WHERE (status = 'active')`), `ix_bookings_upcoming`, and `ix_bookings_room_start` in `backend/alembic.ini`, `backend/alembic/env.py`, and `backend/alembic/versions/0001_initial_schema.py`
  - **Owner**: Database | **Prerequisites**: T007 | **Parallel**: No
  - **Traces to**: FR-007, NFR-001, NFR-002, `data-model.md` § 2
  - **Acceptance & Verification**: Offline SQL/syntax check passes; live `alembic upgrade head` and `downgrade base` against clean PostgreSQL 16 remain **`BLOCKED`** until PostgreSQL 16 is available.
- [ ] T009 Implement idempotent 6-room seed script (`Huddle Pod A`, `Focus Room B`, `Synergy Room`, `Sprint Lab`, `Boardroom`, `Townhall Annex` using `ON CONFLICT (name) DO NOTHING`) in `backend/scripts/__init__.py` and `backend/scripts/seed.py`
  - **Owner**: Database | **Prerequisites**: T008 | **Parallel**: No
  - **Traces to**: FR-005, `data-model.md` § 5, Research R-5
  - **Acceptance & Verification**: Script imports and compiles cleanly; executing `python -m scripts.seed` twice against real PostgreSQL 16 remains **`BLOCKED`** until PostgreSQL 16 is available.
- [ ] T010 Write real-PostgreSQL database integrity tests (self-contained using `TEST_DATABASE_URL`, independent of `conftest.py`) covering `btree_gist` existence, `no_room_overlap` existence, overlapping active insert rejection (`SQLSTATE 23P01`), adjacent `[10:00,11:00)` + `[11:00,12:00)` acceptance, cancelled-booking non-blocking, cross-midnight CHECK rejection, `btrim` blank text CHECK, `ON DELETE RESTRICT` FK, indexes, and idempotent seed in `backend/tests/test_db_constraints.py`
  - **Owner**: Database | **Prerequisites**: T008, T009 | **Parallel**: No
  - **Traces to**: FR-005, FR-007, NFR-001, NFR-003, SC-001
  - **Acceptance & Verification**: `pytest backend/tests/test_db_constraints.py` passes 100% against real PostgreSQL 16 (**never SQLite**); execution remains **`BLOCKED`** until PostgreSQL 16 is available.

**Checkpoint (Milestone 1 Exit Gate)**: Static DB artifacts (`T005`–`T010`) reviewed; **Milestone 1 verification gate remains `BLOCKED` until `T008`–`T010` execute and pass against real PostgreSQL 16.**

---

## Phase 3: Backend Core & User Story 2 API — Health & Rooms Directory (Milestone 2, Group C)

**Purpose**: Build FastAPI layered infrastructure (`core/`, `schemas/`, `main.py`), unified error envelope, `GET /api/health`, and `GET /api/rooms?min_capacity=` (`[US2]` backend).

- [x] T011 Implement backend configuration, database engine/session dependency, injectable `Asia/Kolkata` clock (`now()`, `floor_to_minute()`), and structured request/error logging middleware in `backend/app/core/__init__.py`, `backend/app/core/config.py`, `backend/app/core/database.py`, `backend/app/core/clock.py`, and `backend/app/core/logging.py`
  - **Owner**: Backend | **Prerequisites**: T004, T007 | **Parallel**: No
  - **Traces to**: NFR-002, NFR-005, Plan § 2 & § 8, Constitution II
  - **Acceptance & Verification**: Settings load from env; `get_db` yields/closes sessions safely; `clock.floor_to_minute` truncates seconds/microseconds in `Asia/Kolkata`; request logs include method, path, status, and duration without leaking SQL/tracebacks.
- [x] T012 Implement unified JSON error envelope schema, domain exception classes (`ValidationDomainError` `422`, `NotFoundDomainError` `404`, `BookingConflictError` `409`, `InvalidBookingStateError` `409`, `ServiceUnavailableError` `503`), and FastAPI handlers overriding `RequestValidationError`, `HTTPException`, and unhandled `500` errors in `backend/app/schemas/__init__.py`, `backend/app/schemas/common.py`, and `backend/app/core/errors.py`
  - **Owner**: Backend | **Prerequisites**: T011 | **Parallel**: No
  - **Traces to**: FR-015, `api-contract.md` § 1, Constitution IV
  - **Acceptance & Verification**: Every error returns `{"error": {"code": "<CODE>", "message": "<text>", "fields": {...}}}` with `dict[str, str]` for `fields`.
- [x] T013 [US2] Implement `RoomResponse` / `RoomFilterParams` schemas, `HealthResponse` schema, `list_active_rooms` service (sorted `capacity ASC, name ASC`, filtering `is_active = true` and optional `min_capacity >= 1`), and `GET /api/rooms` + `GET /api/health` (`200` / `503 SERVICE_UNAVAILABLE`) routers in `backend/app/schemas/room.py`, `backend/app/schemas/dashboard.py`, `backend/app/services/__init__.py`, `backend/app/services/rooms.py`, `backend/app/routers/__init__.py`, `backend/app/routers/health.py`, and `backend/app/routers/rooms.py`
  - **Owner**: Backend | **Prerequisites**: T007, T012 | **Parallel**: No
  - **Traces to**: FR-004, FR-014, `api-contract.md` § 2, `data-model.md` (`rooms.id`, `rooms.name`, `rooms.capacity`, `rooms.location`, `rooms.is_active`)
  - **Acceptance & Verification**: Routers contain zero SQL or business rules; `GET /api/rooms` excludes `is_active = false` rooms and validates `min_capacity`.
- [x] T014 Wire FastAPI application entrypoint with restricted `CORS_ORIGINS`, request logging middleware, unified exception handlers, and `/api` router mounts (`health`, `rooms`) in `backend/app/main.py`
  - **Owner**: Backend | **Prerequisites**: T012, T013 | **Parallel**: No
  - **Traces to**: FR-014, FR-015, NFR-005, Plan § 2
  - **Acceptance & Verification**: FastAPI app imports cleanly (`from app.main import app`); OpenAPI route table includes `/api/health` and `/api/rooms`; CORS restricts to configured frontend origin.
- [ ] T015 [US2] Create real-PostgreSQL pytest fixture infrastructure (DB table truncation/cleanup and clock overrides) and tests for `GET /api/health` (200/503), `GET /api/rooms` active filtering/sorting, `min_capacity` 422 envelope, and CORS headers in `backend/tests/conftest.py` and `backend/tests/test_rooms_health.py`
  - **Owner**: Backend | **Prerequisites**: T010 (PostgreSQL gate), T014 | **Parallel**: No
  - **Traces to**: FR-004, FR-014, FR-015, NFR-003, NFR-005
  - **Acceptance & Verification**: `pytest backend/tests/test_rooms_health.py` passes against real PostgreSQL 16 (**`BLOCKED`** until PostgreSQL 16 is available).

**Checkpoint (Milestone 2 Exit Gate)**: Backend startup, OpenAPI `/docs`, `/api/health`, `/api/rooms`, CORS, and unified error envelope verified against PostgreSQL 16.

---

## Phase 4: User Story 1 — Booking Creation, Validation Rules & Concurrency (Milestone 3, Group D)

**Purpose**: Deliver `POST /api/bookings` with authoritative rule enforcement, `23P01` exclusion conflict mapping, edge-case tests, and 10-request parallel concurrency proof.
**Independent Test**: Submit valid, back-to-back, invalid (trimmed blank, strict integer, past minute, cross-midnight, inactive room), and 10 simultaneous overlapping requests against PostgreSQL 16.

- [x] T016 [US1] Implement `BookingCreate` / `BookingResponse` Pydantic schemas enforcing whitespace trimming on `employee_name` (`1..100`) and `title` (`1..200`), `StrictInt` on `attendees` (`>= 1`, rejecting `2.0` and `"5"`), and timezone-aware ISO 8601 `start_at`/`end_at` serialization in `+05:30` in `backend/app/schemas/booking.py`
  - **Owner**: Backend | **Prerequisites**: T012 | **Parallel**: No
  - **Traces to**: FR-006, FR-015, NFR-002, `api-contract.md`, `data-model.md` (`bookings.room_id`, `bookings.employee_name`, `bookings.title`, `bookings.attendees`, `bookings.start_at`, `bookings.end_at`, `bookings.status`, `bookings.created_at`, `bookings.updated_at`)
  - **Acceptance & Verification**: Naive datetimes, float/string `attendees`, and whitespace-only strings produce `422 VALIDATION_ERROR` with exact `fields` map.
- [x] T017 [US1] Implement `create_booking` service (active room lookup -> `404`, `1 <= attendees <= room.capacity`, `end_at > start_at`, same `Asia/Kolkata` date, `start_at >= floor_to_minute(clock.now())`, no check-then-insert overlap query, `23P01` -> rollback -> `409 BOOKING_CONFLICT`) and `POST /api/bookings` (`201`) in `backend/app/services/bookings.py` and `backend/app/routers/bookings.py`, registering router in `backend/app/main.py`
  - **Owner**: Backend | **Prerequisites**: T013, T014, T016 | **Parallel**: No
  - **Traces to**: FR-001, FR-006, FR-007, FR-015, `api-contract.md`, `data-model.md` (`bookings.id`, `bookings.room_id`, `bookings.employee_name`, `bookings.title`, `bookings.attendees`, `bookings.start_at`, `bookings.end_at`, `bookings.status`, `bookings.created_at`, `bookings.updated_at`)
  - **Acceptance & Verification**: Valid create returns `201` with joined room fields; `23P01` rolls back cleanly and returns `409 BOOKING_CONFLICT`.
- [ ] T018 [P] [US1] Write comprehensive `POST /api/bookings` rule and edge-case tests (`floor_to_minute(now)` boundary, 1 minute earlier rejected, cross-midnight IST rejected, back-to-back `[10:00,11:00)` + `[11:00,12:00)` accepted, containment/partial overlap `409`, inactive/missing room `404`, strict `attendees`, trimmed blanks) in `backend/tests/test_booking_rules.py`
  - **Owner**: Backend | **Prerequisites**: T015, T017 | **Parallel**: Yes (with T019)
  - **Traces to**: FR-006, FR-007, NFR-002, NFR-003, SC-003
  - **Acceptance & Verification**: `pytest backend/tests/test_booking_rules.py` passes 100% against real PostgreSQL 16 (**`BLOCKED`** until PostgreSQL 16 is available).
- [ ] T019 [P] [US1] Write 10-simultaneous-request concurrency test using 10 independent DB sessions/connections and barrier-synchronized parallel requests verifying **exact 1 × `201` and 9 × `409 BOOKING_CONFLICT`** and 0 overlapping rows in `backend/tests/test_concurrency.py`
  - **Owner**: Backend | **Prerequisites**: T015, T017 | **Parallel**: Yes (with T018)
  - **Traces to**: FR-007, NFR-003, SC-001, SC-002
  - **Acceptance & Verification**: `pytest backend/tests/test_concurrency.py` passes consistently against real PostgreSQL 16 (**`BLOCKED`** until PostgreSQL 16 is available).

---

## Phase 5: User Stories 3 & 4 — Booking Management & Dashboard APIs (Milestone 3, Group E)

**Purpose**: Complete the remaining 5 API endpoints (`GET /api/bookings`, `GET /api/bookings/{id}`, `PUT /api/bookings/{id}`, `POST /api/bookings/{id}/cancel`, `GET /api/dashboard`) with `SELECT ... FOR UPDATE` row locking and lifecycle guards.
**Independent Test**: Exercise list filtering in IST, get-by-id, edit-keeps-own-slot, edit state blocks, cancel ongoing/upcoming, edit-vs-cancel lock race, and exact dashboard metric counts against PostgreSQL 16.

- [x] T020 [US3] Extend `backend/app/schemas/booking.py`, `backend/app/services/bookings.py`, and `backend/app/routers/bookings.py` with `BookingUpdate`, `BookingFilterParams`, `list_bookings` (`status = 'active'` and `end_at > now`, sorted `start_at ASC`, IST `date` and `room_id` filters, empty query values treated as omitted, nonexistent valid `room_id` returns `[]`), and `get_booking` (`404` if missing)
  - **Owner**: Backend | **Prerequisites**: T017 | **Parallel**: No
  - **Traces to**: FR-008, FR-009, FR-015, `api-contract.md`
  - **Acceptance & Verification**: `GET /api/bookings` filters accurately in `Asia/Kolkata`, hides cancelled and ended bookings, and validates malformed `date`/`room_id` (`422`).
- [x] T021 [US3] Implement `update_booking` (`PUT /api/bookings/{id}`) and `cancel_booking` (`POST /api/bookings/{id}/cancel`) in `backend/app/services/bookings.py` and `backend/app/routers/bookings.py` using `SELECT ... FOR UPDATE`, deterministic check order (`422` schema -> `404` booking -> `409 INVALID_BOOKING_STATE` -> `404` active room -> `422` rules -> `409 BOOKING_CONFLICT` on `23P01`), and explicit `updated_at = clock.now()`
  - **Owner**: Backend | **Prerequisites**: T020 | **Parallel**: No
  - **Traces to**: FR-010, FR-011, FR-015, NFR-001, `data-model.md` (`bookings.status`, `bookings.updated_at`, `bookings.start_at`, `bookings.end_at`)
  - **Acceptance & Verification**: Edit succeeds only when `status == 'active'` and `now < start_at` (allowing unchanged slot); cancel succeeds when `status == 'active'` and `now < end_at` (allowing ongoing); completed/cancelled return `409 INVALID_BOOKING_STATE`.
- [x] T022 [P] [US4] Extend `backend/app/schemas/dashboard.py` with `DashboardResponse`, implement `get_dashboard_metrics` service (`total_rooms`, `todays_bookings` in IST including finished active bookings, `occupied_now`, `available_now`, `as_of`), and wire `GET /api/dashboard` router in `backend/app/services/dashboard.py`, `backend/app/routers/dashboard.py`, and `backend/app/main.py`
  - **Owner**: Backend | **Prerequisites**: T013, T017 | **Parallel**: Yes (with T021)
  - **Traces to**: FR-012, `api-contract.md`
  - **Acceptance & Verification**: Single consistent DB read using injected IST clock; matches all 4 metric definitions across ongoing, finished, future, and cancelled bookings.
- [ ] T023 [US3] [US4] Write real-PostgreSQL tests for list/IST-date/room filtering, `GET /api/bookings/{id}`, edit-keeps-own-slot, edit-into-conflict preserves original row, edit-blocked-when-started/ongoing/completed/cancelled, cancel-upcoming-and-ongoing frees slot, concurrent edit-vs-cancel `FOR UPDATE` race, and dashboard metric states in `backend/tests/test_booking_mgmt.py`
  - **Owner**: Backend | **Prerequisites**: T015, T021, T022 | **Parallel**: No
  - **Traces to**: FR-008, FR-009, FR-010, FR-011, FR-012, NFR-002, NFR-003
  - **Acceptance & Verification**: Full backend `pytest` suite (`test_db_constraints.py`, `test_rooms_health.py`, `test_booking_rules.py`, `test_concurrency.py`, `test_booking_mgmt.py`) passes against PostgreSQL 16 (**`BLOCKED`** until PostgreSQL 16 is available).

**Checkpoint (Milestone 3 Exit Gate)**: All 8 API endpoints implemented, OpenAPI contract matches `api-contract.md`, and all backend/DB/concurrency tests pass against real PostgreSQL 16.

---

## Phase 6: Frontend Shell, Design System & Read Pages (Milestone 4, Group F)

**Purpose**: Bootstrap Vite + React + JavaScript app, translate `Docs/DESIGN.md` tokens into CSS, implement API client + shared states + 6 routes, and deliver read views (`/`, `/rooms`, `/bookings`, `*`).
*(Note: Shell/design/read-page UI and mocked-transport unit tests can start in parallel after M0 freezes contracts; live API integration awaits M2/M3.)*

- [x] T024 [P] Initialize Vite + React (JavaScript only, **no TypeScript**) frontend project (`react`, `react-dom`, `react-router-dom`, `@tanstack/react-query`, plus `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom` for UI tests), Vite `/api` proxy, `Dockerfile`, and `index.html` in `frontend/package.json`, `frontend/vite.config.js`, `frontend/Dockerfile`, and `frontend/index.html`
  - **Owner**: Frontend | **Prerequisites**: M0 approved | **Parallel**: Yes (with Phase 1–5 backend/DB tracks)
  - **Traces to**: FR-002, NFR-004, Plan § 1 & § 10, Research R-6
  - **Acceptance & Verification**: `npm install` generates `frontend/package-lock.json`; `npm run build` and `npm test` execute cleanly; zero `.ts`/`.tsx` files exist.
- [x] T025 [P] Translate `Docs/DESIGN.md` into CSS custom properties and responsive base/component styles (`#f6f5f4` warm canvas, `#ffffff` cards/inputs, `#0075de`/`#005bab` primary CTA, Inter stack, 4px/8px/12px/pill radii, hairline borders, restrained shadows, decorative-only accents, 44×44px touch targets, visible focus rings) in `frontend/src/styles/tokens.css` and `frontend/src/styles/global.css`
  - **Owner**: Frontend | **Prerequisites**: T024 | **Parallel**: Yes (with T026)
  - **Traces to**: FR-002, FR-016, `Docs/DESIGN.md`
  - **Acceptance & Verification**: Responsive breakpoints (`<=600px`, `768-840px`, `1080px+`) and accessible contrast/focus styles verified; no Notion marketing hero/pricing/cart/footer clones.
- [x] T026 [P] Implement `Asia/Kolkata` date/time formatting and `+05:30` serialization helpers (`formatIstDate`, `formatIstTimeRange`, `toIstIsoString`, `todayIstDate`, `extractIstDateAndTimes`) and unified API client wrapper (`ApiError` distinguishing network failures vs structured JSON `error` envelope) plus API client modules in `frontend/src/utils/datetime.js`, `frontend/src/api/client.js`, `frontend/src/api/rooms.js`, `frontend/src/api/dashboard.js`, and `frontend/src/api/bookings.js`
  - **Owner**: Frontend | **Prerequisites**: T024 | **Parallel**: Yes (with T025)
  - **Traces to**: FR-015, FR-016, NFR-002, `api-contract.md`
  - **Acceptance & Verification**: Client normalizes `422`/`404`/`409`/`503`/network errors without shipping mock data as final app state.
- [x] T027 Implement shared UI components (`Navbar` with app title, Dashboard/Rooms/Bookings links, active route highlight, and **Book a room** CTA; `LoadingState`, `EmptyState`, `ErrorState` with **Retry**, `ConfirmDialog`) and `App.jsx`/`main.jsx` wiring `QueryClientProvider` (`retry: false` on mutations) and `BrowserRouter` with all 6 routes in `frontend/src/components/Navbar.jsx`, `frontend/src/components/LoadingState.jsx`, `frontend/src/components/EmptyState.jsx`, `frontend/src/components/ErrorState.jsx`, `frontend/src/components/ConfirmDialog.jsx`, `frontend/src/App.jsx`, and `frontend/src/main.jsx`
  - **Owner**: Frontend | **Prerequisites**: T025, T026 | **Parallel**: No
  - **Traces to**: FR-001, FR-002, FR-016, `Application Workflow` § Application pages
  - **Acceptance & Verification**: All 6 routes (`/`, `/rooms`, `/bookings`, `/bookings/new`, `/bookings/:id/edit`, `*`) resolve; keyboard navigation and focus states work across navbar and dialog.
- [x] T028 [P] [US4] [US5] Implement `DashboardPage` (`/`) with 4 metric cards (`Total rooms`, `Today's bookings`, `Occupied now`, `Available now`), zero-value display, 45s polling (`refetchInterval: 45000`), **Book a room**, **View bookings**, and error **Retry**, plus `NotFoundPage` (`*`) with **Go to dashboard** in `frontend/src/features/dashboard/DashboardPage.jsx` and `frontend/src/features/not-found/NotFoundPage.jsx`
  - **Owner**: Frontend | **Prerequisites**: T027 | **Parallel**: Yes (with T029)
  - **Traces to**: FR-002, FR-012, FR-013, FR-016, US4, US5
  - **Acceptance & Verification**: Loading, zero-value, error/retry, and 30–60s refetch verified; `*` route recovers cleanly to `/`.
- [x] T029 [P] [US2] Implement `RoomsPage` (`/rooms`) with URL-synced `?min_capacity=`, active room cards (name, capacity, location), **Book** button linking to `/bookings/new?room_id=<id>`, **Clear filter**, empty state ("No rooms match this capacity"), and **Retry** in `frontend/src/features/rooms/RoomsPage.jsx`
  - **Owner**: Frontend | **Prerequisites**: T027 | **Parallel**: Yes (with T028)
  - **Traces to**: FR-003, FR-004, US2
  - **Acceptance & Verification**: URL `?min_capacity=` persists across refresh/Back; invalid filter input shows clear feedback; **Book** passes `?room_id=`.
- [x] T030 [US3] Implement `BookingsPage` (`/bookings`) read view with URL-synced `?date=&room_id=`, upcoming/ongoing list sorted by `start_at`, row metadata, conditional **Edit** (`now < start_at`) and **Cancel** (`now < end_at`) buttons, **Clear filters**, **Book a room**, empty state ("No upcoming bookings"), **Retry**, and read-flow Vitest tests covering T026–T030 in `frontend/src/features/bookings/BookingsPage.jsx` and `frontend/src/tests/read-pages.test.jsx`
  - **Owner**: Frontend | **Prerequisites**: T027, T028, T029 | **Parallel**: No
  - **Traces to**: FR-003, FR-008, FR-016, US3
  - **Acceptance & Verification**: `npm test` and `npm run build` pass; URL filters survive refresh/Back; all read states verified.

**Checkpoint (Milestone 4 Exit Gate)**: Frontend design system, 6 routes, API client, and read pages (`DashboardPage`, `RoomsPage`, `BookingsPage`, `NotFoundPage`) reviewed and unit-tested (`npm test` + `npm run build` green).

---

## Phase 7: User Stories 1, 3 & 5 — Frontend Booking Flows & Full-Stack Integration (Milestone 5, Group G)

**Purpose**: Implement shared `BookingForm`, `/bookings/new`, `/bookings/:id/edit`, in-page cancel confirmation dialog, mutation locking, error retention, query invalidation, and real full-stack integration.

- [x] T031 [US1] [US3] Implement shared `BookingForm` component for create and edit modes (fields: `employee_name`, `title`, `room_id` showing selected room capacity, `date`, `start_time`, `end_time`, `attendees`; client-side usability validation matching backend rules; pending submit lock disabling button/inputs; field-level `error.fields` beside fields; non-field `409`/network/unknown-outcome banner above submit button; full value retention on error; **Back to bookings**) in `frontend/src/features/bookings/BookingForm.jsx`
  - **Owner**: Frontend | **Prerequisites**: T026, T027 | **Parallel**: No
  - **Traces to**: FR-006, FR-010, FR-015, FR-016, US1, US3, US5
  - **Acceptance & Verification**: Double-click while pending triggers only 1 mutation; `409`/`422`/network failure retains all entered values; unknown connection-drop outcome instructs user to check Bookings before resubmitting.
- [ ] T032 [P] [US1] Implement `CreateBookingPage` (`/bookings/new`) reading optional `?room_id=` query parameter, rendering `BookingForm`, wiring `POST /api/bookings` mutation (`retry: false`), invalidating `['bookings']` and `['dashboard']` on success (and `['bookings']` on `409`), and navigating to `/bookings` with confirmation banner in `frontend/src/features/bookings/CreateBookingPage.jsx`
  - **Owner**: Frontend | **Prerequisites**: T023 (PostgreSQL-verified backend), T031 | **Parallel**: Yes (with T033, T034)
  - **Traces to**: FR-006, FR-013, FR-016, US1, `Application Workflow` § 4
  - **Acceptance & Verification**: Preselects room when `?room_id=` is present; disables submit when no active rooms exist; redirects to `/bookings` with success message on `201`.
- [ ] T033 [P] [US3] Implement `EditBookingPage` (`/bookings/:id/edit`) fetching `GET /api/bookings/{id}`, rendering `BookingForm` pre-filled only when `status === 'active'` and `now < start_at`, showing non-editable explanation card with **Back to bookings** when ongoing/completed/cancelled or `404`, wiring `PUT /api/bookings/{id}` (`retry: false`), and invalidating `['bookings']`, `['booking', id]`, and `['dashboard']` in `frontend/src/features/bookings/EditBookingPage.jsx`
  - **Owner**: Frontend | **Prerequisites**: T023 (PostgreSQL-verified backend), T031 | **Parallel**: Yes (with T032, T034)
  - **Traces to**: FR-009, FR-010, FR-013, FR-016, US3, `Application Workflow` § 5
  - **Acceptance & Verification**: Ongoing/completed/cancelled bookings cannot be edited; `409` on save (including started-while-open) preserves input and keeps original DB booking unchanged.
- [ ] T034 [P] [US3] Wire in-page `CancelBookingDialog` on `BookingsPage` showing meeting title, room, and time with **Keep booking** and **Cancel booking** (`POST /api/bookings/{id}/cancel`, `retry: false`, pending lock, invalidates `['bookings']`, `['booking', id]`, `['dashboard']`, refreshes and surfaces error if already cancelled/completed) in `frontend/src/features/bookings/BookingsPage.jsx`
  - **Owner**: Frontend | **Prerequisites**: T023 (PostgreSQL-verified backend), T030 | **Parallel**: Yes (with T032, T033)
  - **Traces to**: FR-011, FR-013, FR-016, US3, `Application Workflow` § 3
  - **Acceptance & Verification**: **Keep booking** closes dialog with no request; **Cancel booking** removes row from list and updates Dashboard metrics.
- [x] T035 [US1] [US3] [US5] Write frontend booking flow tests (validation rules, trimmed text, strict integer/capacity check, `?room_id=` preselect, `409`/`422`/network error retention, unknown submit outcome, double-click single mutation, edit state guards, cancel dialog keep/confirm, query invalidation, URL filter persistence) in `frontend/src/tests/booking-flows.test.jsx`
  - **Owner**: Frontend | **Prerequisites**: T032, T033, T034 | **Parallel**: No
  - **Traces to**: FR-003, FR-006, FR-010, FR-011, FR-013, FR-016, SC-003
  - **Acceptance & Verification**: `npm test` and `npm run build` pass with zero errors.

**Checkpoint (Milestone 5 Exit Gate)**: All 6 UI routes and 8 API endpoints integrated end-to-end with real FastAPI + PostgreSQL 16; frontend tests and production build pass.

---

## Phase 8: Independent QA, Hardening, README & Handover (Milestone 6, Group H)

**Purpose**: Run independent full-stack verification, Docker Compose fresh-start validation, security/scope audit, `README.md`, and final `Docs/Memory.md` handover.

- [ ] T036 Run full independent verification suite: clean `docker compose up --build`, Alembic upgrade, idempotent seed (twice), full `pytest` suite against real PostgreSQL 16 (including 10-request concurrency test), `npm test`, `npm run build`, and live browser E2E verification across all 6 routes, create -> list -> filter -> edit -> cancel, `409` conflict, unreachable server retry, responsive mobile/desktop breakpoints, and keyboard/focus checks
  - **Owner**: QA | **Prerequisites**: T003, T023, T035 (plus Docker Desktop & PostgreSQL 16 running) | **Parallel**: No
  - **Traces to**: SC-001, SC-002, SC-003, SC-004, SC-005, NFR-003, NFR-004
  - **Acceptance & Verification**: Every check recorded with exact command and output (`PASS` / `FAIL` / `BLOCKED` — never mark complete if Docker/PostgreSQL remains unavailable).
- [ ] T037 Perform scope, security, and design audit: verify no `.ts`/`.tsx` files, no `.env` or real credentials committed, restricted CORS, no SQL/stack-trace leakage, no auth/roles/admin/room-CRUD/Future features, and compliance with `Docs/DESIGN.md`
  - **Owner**: QA | **Prerequisites**: T036 | **Parallel**: No
  - **Traces to**: FR-001, NFR-005, Constitution V
  - **Acceptance & Verification**: Audit checklist 100% clean; any defects fixed and regression-tested.
- [ ] T038 Write comprehensive `README.md` (prerequisites, `.env` setup, Docker Compose startup, migrations, seed, local dev commands, `/docs` OpenAPI link, test commands, architecture & folder layout, V1 trusted-network assumptions, limitations, troubleshooting, verified screenshots/status only) in `README.md`
  - **Owner**: Coordinator | **Prerequisites**: T036, T037 | **Parallel**: No
  - **Traces to**: NFR-004, NFR-005, SC-005, `PRD § MVP`
  - **Acceptance & Verification**: Fresh-clone setup instructions verified under 10 minutes using only `README.md`.
- [ ] T039 Update Graphify knowledge graph (if `graphifyy` is installed in the environment; otherwise document exact limitation), synchronize all task statuses in `specs/001-meeting-room-booking/tasks.md`, and append final V1 handover entry to `Docs/Memory.md`
  - **Owner**: Coordinator | **Prerequisites**: T038 | **Parallel**: No
  - **Traces to**: `Docs/Mirafra_Antigravity_Sequential_Prompts_REVISED.md` Prompt 10 & Permanent Rule 3
  - **Acceptance & Verification**: `Docs/Memory.md` and `tasks.md` accurately reflect verified test evidence and final repository state.

---

## Dependencies & Execution Order

### Actual Dependency Graph

```text
M0 (Memory + tasks.md approval)
  ├──► T001 (.gitignore) [P]
  ├──► T002 (.env.example) [P] ──────┐
  ├──► T004 (requirements/Dockerfile) [P] ──┼──► T003 (docker-compose.yml) ──► T005 (database/init & README) [P]
  │                                  │
  │                                  └──► T006 (app/__init__, Room) ──► T007 (Booking) ──► T008 (Alembic) ──► T009 (seed.py) ──► T010 (DB tests)
  │                                                                        │                                                           │
  │                                                                        ▼                                                           │
  │                                                                      T011 (core/) ──► T012 (errors/common) ──► T013 (rooms/health) ──► T014 (main.py)
  │                                                                                                                                    │
  │                                                                        ┌───────────────────────────────────────────────────────────┘
  │                                                                        ▼
  │                                                                      T015 (conftest + test_rooms_health.py) [Requires T010 PostgreSQL Gate]
  │                                                                        │
  │                                       ┌────────────────────────────────┼──────────────────────────────────────────────┐
  │                                       ▼                                                                               ▼
  │                                     T016 (Booking schemas) ──► T017 (POST /api/bookings) ──┬──► T018 (rules tests) [P]  │
  │                                                                                            ├──► T019 (10-req conc.) [P] │
  │                                                                                            └──► T020 (list/get) ──┬──► T021 (edit/cancel) ──┐
  │                                                                                                                    └──► T022 (dashboard) [P] ┴──► T023 (mgmt tests)
  │                                                                                                                                                      │
  └──► T024 (Vite/React JS) [P] ──┬──► T025 (DESIGN.md CSS) [P] ──┐                                                                                      │
                                  └──► T026 (IST + API client) [P]┴──► T027 (shared UI & 6 routes) ──┬──► T028 (Dashboard + 404) [P] ──┐                 │
                                                                                                     └──► T029 (RoomsPage) [P] ────────┴──► T030 (BookingsPage read + tests)
                                                                                                                                             │
                                                                       T026, T027 ──► T031 (BookingForm) ──┬──► T032 (CreateBookingPage) [P] ◄───────┼── (Requires T023)
                                                                                                           ├──► T033 (EditBookingPage) [P]   ◄───────┤
                                                                                                           └──► T034 (CancelDialog wiring) [P] ◄─────┘
                                                                                                                 │
                                                                                                                 ▼
                                                                                                               T035 (booking-flows tests)
                                                                                                                 │
                                                                                                                 ▼ (Requires T003, T023, T035 + Docker/PostgreSQL 16)
                                                                                                               T036 (E2E/Compose QA) ──► T037 (Audit) ──► T038 (README) ──► T039 (Handover)
```

- **Strict Sequential Gates:**
  - `T002` + `T004` -> `T003` (`docker-compose.yml` depends on `.env.example` keys and `backend/Dockerfile`).
  - `T004` -> `T006` -> `T007` -> `T008` -> `T009` -> `T010` (DB models, Alembic migration, seed, constraint tests).
  - **PostgreSQL 16 Gate:** `T010` (and live `T008`/`T009`) MUST execute and pass against real PostgreSQL 16 before `T015`, `T018`, `T019`, `T023`, and `T032`–`T034`/`T036` can pass. While PostgreSQL 16 is unavailable, all DB-dependent test tasks remain **`BLOCKED`**.
  - `T027` -> `T028`, `T029` -> `T030` (`read-pages.test.jsx` in `T030` covers `T026`–`T030`).
- **Safe Parallel Streams:**
  - In Phase 1: `T001`, `T002`, and `T004` run in parallel; `T003` runs after `T002` and `T004`.
  - After M0 freezes API/route contracts: **Frontend M4 (`T024`–`T030`)** runs in parallel with **Backend/DB M1–M3 (`T001`–`T023`)** with zero file overlap (`frontend/**` vs `backend/**` & `database/**`).
  - Inside M3: `T018` (`test_booking_rules.py`) and `T019` (`test_concurrency.py`) run in parallel; `T022` (`dashboard`) runs in parallel with `T021` (`edit/cancel`).
  - Inside M5: `T032` (`CreateBookingPage.jsx`), `T033` (`EditBookingPage.jsx`), and `T034` (`BookingsPage.jsx` cancel dialog) touch distinct files and run in parallel once `T023`, `T030`, and `T031` complete.

---

## Traceability & Data-Model Field Coverage Summary

| Requirement / Entity | Covering Tasks |
|---|---|
| `FR-001` (No V1 auth/roles) | T017, T027, T037 |
| `FR-002` (6 routes & shared nav) | T024, T025, T027, T028, T036 |
| `FR-003` (URL-synced filters) | T029, T030, T035 |
| `FR-004`, `FR-005` (Rooms & seed) | T006, T009, T013, T015, T029 |
| `FR-006`, `FR-007` (Booking validation & `no_room_overlap`) | T007, T008, T010, T016, T017, T018, T019, T031, T032 |
| `FR-008`, `FR-009`, `FR-010`, `FR-011` (List, get, edit, cancel) | T020, T021, T023, T030, T033, T034, T035 |
| `FR-012`, `FR-013`, `FR-014` (Dashboard, polling, health) | T013, T015, T022, T023, T028, T032–T034 |
| `FR-015`, `FR-016` (Error envelope & honest UI states) | T012, T015, T026, T027, T031, T035 |
| `NFR-001`..`NFR-005`, `SC-001`..`SC-005` | T001–T011, T018, T019, T023, T036–T038 |
| `data-model.md` `rooms.*` (`id`, `name`, `capacity`, `location`, `is_active`) | T006, T008, T009, T013 |
| `data-model.md` `bookings.*` (`id`, `room_id`, `employee_name`, `title`, `attendees`, `start_at`, `end_at`, `status`, `created_at`, `updated_at`) | T007, T008, T016, T017, T021 |
