# Meeting Room Booking System

A full-stack meeting room reservation application for scheduling office rooms, checking attendee availability, and preventing double bookings under concurrent requests.

## Table of Contents

- [1. Project Overview](#1-project-overview)
- [2. Architecture Overview](#2-architecture-overview)
- [3. Technology Stack](#3-technology-stack)
- [4. Prerequisites](#4-prerequisites)
- [5. Installation and Setup](#5-installation-and-setup)
- [6. Running Locally](#6-running-locally)
- [7. Project Structure](#7-project-structure)
- [8. Development Guidelines](#8-development-guidelines)
- [9. Testing](#9-testing)
- [10. Contribution Guidelines](#10-contribution-guidelines)
- [11. Environment Variables and Security](#11-environment-variables-and-security)
- [12. Troubleshooting](#12-troubleshooting)

---

## 1. Project Overview

The Meeting Room Booking System lets employees browse active meeting rooms, check real-time occupancy, schedule or modify reservations in `Asia/Kolkata` (IST), validate attendee availability, and receive ranked alternative room suggestions when a room is booked or too small.

It solves two core scheduling problems:
- **Zero double bookings under concurrency:** Overlapping room and attendee reservations are rejected at the PostgreSQL constraint level rather than relying solely on application checks.
- **Conflict visibility and recovery:** Validation errors and scheduling conflicts return structured field-level and conflict-level feedback so users can resolve attendee clashes or switch to an available room without losing form input.

---

## 2. Architecture Overview

The system is structured as a modular monolith with three runtime tiers (also defined in [`docker-compose.yml`](./docker-compose.yml)):

1. **Frontend (`frontend/`, port `5173`)**
   A React single-page application built with Vite and JavaScript. It manages routing with React Router, server-state fetching and caching with TanStack Query, and normalizes `/api/*` requests and errors through a shared API client. In local development, Vite proxies `/api` requests to the FastAPI backend.

2. **Backend (`backend/`, port `8000`)**
   A FastAPI service organized into thin **routers** (HTTP parsing and status codes), **services** (business rules, `Asia/Kolkata` clock logic, row locking, and transactions), and **models/schemas** (SQLAlchemy ORM models and Pydantic validation). A global exception handler serializes all errors into a consistent `ErrorEnvelope` JSON shape.

3. **Database (`PostgreSQL 16`, port `5432`)**
   Stores `rooms`, `bookings`, `employees`, and `booking_attendees`. Schema migrations are managed by Alembic (`backend/alembic/`). PostgreSQL's `btree_gist` extension powers half-open `[start_at, end_at)` GiST exclusion constraints (`no_room_overlap` and `no_attendee_overlap`) for active reservations, while edits and cancellations lock target rows with `SELECT ... FOR UPDATE`.

---

## 3. Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18, Vite 6, JavaScript (`.jsx`/`.js`), React Router 6, TanStack Query 5, `date-fns`, `lucide-react`, `framer-motion`, plain CSS with CSS variables |
| **Backend** | Python 3.12+, FastAPI, Uvicorn, Pydantic v2, `pydantic-settings` |
| **Database** | PostgreSQL 16 (`postgres:16-alpine`) with `btree_gist` extension |
| **ORM & Migrations** | SQLAlchemy 2.x, `psycopg[binary]` v3, Alembic |
| **Authentication** | None in V1 (trusted local/internal network; `employee_name` is descriptive text) |
| **Testing** | `pytest`, `httpx` (backend against real PostgreSQL); Vitest, React Testing Library, `jsdom` (frontend) |
| **Development Tools** | Docker Compose, `uv` (in backend container build), npm |

---

## 4. Prerequisites

- **Git**
- **Python 3.12+** (with `venv` and `pip`)
- **Node.js 22+** and **npm**
- **PostgreSQL 16** with permission to enable the `btree_gist` extension (or **Docker** with **Docker Compose** to run the full stack or database container)

---

## 5. Installation and Setup

### 1. Clone the Repository

```bash
git clone https://github.com/yarramreddymanusha/Meeting_Room_Booking_System.git
cd Meeting_Room_Booking_System
```

### 2. Configure Environment Variables

Copy the example environment file and replace placeholder values for your local setup:

```bash
cp .env.example .env
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

See [Environment Variables and Security](#11-environment-variables-and-security) for variable descriptions.

### 3. Option A: Setup via Docker Compose (Recommended for Quick Boot)

If Docker and Docker Compose are installed, a single command builds images, boots PostgreSQL 16 with `btree_gist`, applies Alembic migrations, runs the idempotent seed script, and starts both servers:

```bash
docker compose up --build
```

### 4. Option B: Manual Local Setup

#### Database Setup

Ensure PostgreSQL 16 is running locally and create the application database (and a separate test database if running `pytest`):

```sql
CREATE DATABASE meeting_rooms;
CREATE DATABASE meeting_rooms_test;
```

If needed by your PostgreSQL role, enable `btree_gist` (also included in [`database/init/01_extensions.sql`](./database/init/01_extensions.sql) and Alembic migration `0001_initial_schema`):

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;
```

#### Backend Setup

From `backend/`:

```bash
cd backend
python -m venv .venv
```

Activate the virtual environment:

- **macOS/Linux:**
  ```bash
  source .venv/bin/activate
  ```
- **Windows PowerShell:**
  ```powershell
  .\.venv\Scripts\Activate.ps1
  ```

Install dependencies:

```bash
pip install -r requirements.txt
```

Export `DATABASE_URL` in your shell (Alembic and `scripts.seed` read `DATABASE_URL` from the process environment), run migrations, and seed initial rooms and employees:

- **macOS/Linux:**
  ```bash
  export DATABASE_URL="postgresql+psycopg://<user>:<password>@localhost:5432/meeting_rooms"
  alembic upgrade head
  python -m scripts.seed
  ```
- **Windows PowerShell:**
  ```powershell
  $env:DATABASE_URL="postgresql+psycopg://<user>:<password>@localhost:5432/meeting_rooms"
  alembic upgrade head
  python -m scripts.seed
  ```

#### Frontend Setup

From `frontend/`:

```bash
cd frontend
npm install
```

---

## 6. Running Locally

If using Docker Compose (`docker compose up --build`), all services start together. For manual local development, run PostgreSQL and open two terminals:

### Terminal 1: Start the Backend (`backend/`)

With `.venv` activated:

```bash
cd backend
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

### Terminal 2: Start the Frontend (`frontend/`)

```bash
cd frontend
npm run dev
```

### Local URLs

| Service | URL |
|---|---|
| **Frontend Application** | `http://localhost:5173` |
| **Backend Health Check** | `http://localhost:8000/api/health` |
| **Interactive API Docs (Swagger UI)** | `http://localhost:8000/docs` |
| **PostgreSQL** | `localhost:5432` |

---

## 7. Project Structure

```text
.
├── backend/                  # FastAPI application, Alembic migrations, seed script, and pytest suite
│   ├── alembic/              # Database migration environment and versioned migration scripts
│   ├── app/
│   │   ├── core/             # Settings, SQLAlchemy engine/session, IST clock, logging, and error handlers
│   │   ├── models/           # SQLAlchemy ORM models (rooms, bookings, employees, booking_attendees)
│   │   ├── routers/          # FastAPI route handlers under /api
│   │   ├── schemas/          # Pydantic request/response and error envelope models
│   │   └── services/         # Domain validation, availability checks, locking, and DB queries
│   ├── scripts/              # Idempotent room and employee seed CLI (python -m scripts.seed)
│   └── tests/                # PostgreSQL-backed API, constraint, and concurrency tests
├── database/                 # Optional PostgreSQL container init SQL and DB operations README
├── Docs/                     # Product, technical, design, and workflow specifications
├── frontend/                 # React + Vite JavaScript SPA
│   └── src/
│       ├── api/              # Fetch client wrapper and endpoint request helpers
│       ├── components/       # Reusable UI components (Navbar, MeetingScheduler, ConflictDialog, ConfirmDialog)
│       ├── features/         # Route-level pages (dashboard, rooms, bookings, not-found)
│       ├── styles/           # Design tokens (tokens.css) and global application styles (global.css)
│       ├── tests/            # Vitest + React Testing Library test suites
│       └── utils/            # Asia/Kolkata date/time formatting and ISO helpers
├── specs/                    # Feature specs, API contracts, data model, and task breakdowns
├── docker-compose.yml        # Multi-container local setup (db, backend, frontend)
└── .env.example              # Template environment variables
```

---

## 8. Development Guidelines

Follow the conventions already established in the codebase:

- **Three-layer backend separation:**
  - Keep HTTP parsing, query params, and status codes in `backend/app/routers/`.
  - Keep business rules, `Asia/Kolkata` timezone validation, row locks (`with_for_update()`), and transaction commits/rollbacks in `backend/app/services/`.
  - Keep table definitions, check constraints, and exclusion constraints in `backend/app/models/` and mirror every schema change in a new revision under `backend/alembic/versions/`.
- **Error handling:** Raise subclasses of `AppError` (such as `ValidationDomainError`, `NotFoundDomainError`, `BookingConflictError`, `AttendeeConflictError`, `InvalidBookingStateError`) so all endpoints return the unified `ErrorEnvelope` JSON format (`{"error": {"code", "message", "fields", ...}}`).
- **Time zone determinism:** Store timestamps as `TIMESTAMPTZ`, serialize ISO 8601 strings with explicit `+05:30` offset, and inject `Clock` (`app/core/clock.py`) into services rather than calling `datetime.now()` directly.
- **Frontend stack & styling:** Keep components in plain JavaScript (`.jsx`/`.js`) without introducing TypeScript, Tailwind CSS, or global state libraries. Use TanStack Query for server state and place shared tokens/styles in `frontend/src/styles/tokens.css` and `frontend/src/styles/global.css`.
- **Frontend API & forms:** Route all HTTP requests through `apiRequest` (`frontend/src/api/client.js`), disable form controls while mutations are pending, never auto-retry write mutations, and preserve user input on validation or `409` conflict errors.
- **Naming:** Python modules, functions, and columns use `snake_case`; React component files use `PascalCase.jsx`; utility/API modules use `camelCase` exports.

---

## 9. Testing

### Backend Tests (`pytest`)

Backend tests **require a real PostgreSQL 16 database** (SQLite is explicitly rejected in `backend/tests/conftest.py`). Point `TEST_DATABASE_URL` (or `DATABASE_URL`) to your test database and run from `backend/`:

- **macOS/Linux:**
  ```bash
  cd backend
  export TEST_DATABASE_URL="postgresql+psycopg://<user>:<password>@localhost:5432/meeting_rooms_test"
  pytest -q
  ```
- **Windows PowerShell:**
  ```powershell
  cd backend
  $env:TEST_DATABASE_URL="postgresql+psycopg://<user>:<password>@localhost:5432/meeting_rooms_test"
  .\.venv\Scripts\python.exe -m pytest -q
  ```

`pytest` automatically runs `alembic upgrade head` once per test session and truncates tables before each test.

> **Observed backend baseline note:** In the latest verified run against PostgreSQL 16 (`51` tests total), `50` tests passed and `tests/test_db_constraints.py::test_seed_is_idempotent` failed (`assert -1 == 6`) due to `result.rowcount` returning `-1` on `seed_rooms`'s multi-row `INSERT ... ON CONFLICT DO NOTHING` in SQLAlchemy/psycopg3.

### Frontend Tests (`Vitest`) and Production Build

Run from `frontend/`:

```bash
cd frontend
npm test
npm run build
```

> **Observed frontend test & build status:** `29` Vitest tests across `2` test files (`read-pages.test.jsx` and `booking-flows.test.jsx`, using mocked `fetch`) passed, and `vite build` succeeded.

---

## 10. Contribution Guidelines

1. **Sync the latest `main` branch:**
   ```bash
   git checkout main
   git pull origin main
   ```
2. **Create a feature branch:**
   ```bash
   git checkout -b feat/<short-description>
   ```
3. **Implement your changes** following the conventions in [Development Guidelines](#8-development-guidelines). Add an Alembic migration for any database model changes.
4. **Run tests and build checks:**
   - Backend: `pytest -q` in `backend/` with `TEST_DATABASE_URL` set.
   - Frontend: `npm test` and `npm run build` in `frontend/`.
5. **Review your diff:**
   ```bash
   git status
   git diff
   ```
6. **Commit with a clear message:**
   ```bash
   git add <files>
   git commit -m "feat: <concise summary>"
   ```
7. **Push and open a pull request:**
   ```bash
   git push -u origin feat/<short-description>
   ```
   Open a pull request targeting `main` describing the change, any migrations, and the test results you ran.

---

## 11. Environment Variables and Security

Copy `.env.example` to `.env` at the repository root for local development. Never commit `.env` or `.env.*` files (already excluded in [`.gitignore`](./.gitignore)).

| Variable | Purpose | Default / Example |
|---|---|---|
| `POSTGRES_USER` | PostgreSQL username (Docker Compose) | `mirafra` |
| `POSTGRES_PASSWORD` | PostgreSQL password (Docker Compose) | `change_me_local_only` (replace locally) |
| `POSTGRES_DB` | PostgreSQL database name | `meeting_rooms` |
| `DATABASE_URL` | SQLAlchemy connection string (`postgresql+psycopg://...`) | `postgresql+psycopg://<user>:<password>@localhost:5432/meeting_rooms` |
| `TEST_DATABASE_URL` | Dedicated PostgreSQL URL for `pytest` | `postgresql+psycopg://<user>:<password>@localhost:5432/meeting_rooms_test` |
| `APP_TIMEZONE` | Application business timezone | `Asia/Kolkata` |
| `CORS_ORIGINS` | Comma-separated allowed frontend origins | `http://localhost:5173` |
| `LOG_LEVEL` | Backend logging verbosity | `INFO` |
| `DB_POOL_SIZE` | SQLAlchemy `QueuePool` size | `10` |
| `VITE_API_BASE_URL` | Frontend API base path | `/api` |
| `VITE_PROXY_TARGET` | Vite dev server proxy target for `/api` (optional; set in Compose) | `http://localhost:8000` |

**Security notes:**
- Keep database credentials in `.env` or runtime environment variables; never hardcode credentials in source files or commit `.env`.
- Restrict `CORS_ORIGINS` to trusted frontend origins.
- V1 has no user authentication or role-based access control; run the app only on localhost or a trusted internal network.

---

## 12. Troubleshooting

- **`RuntimeError: TEST_DATABASE_URL or DATABASE_URL must be set to a real PostgreSQL 16 database.`**
  - **Cause:** `pytest` or `alembic` cannot find `TEST_DATABASE_URL` / `DATABASE_URL` in the shell environment (`alembic/env.py` and `tests/conftest.py` read OS env vars directly rather than parsing `.env`).
  - **Fix:** Export `DATABASE_URL` or `TEST_DATABASE_URL` in the current terminal before running `alembic`, `scripts.seed`, or `pytest`:
    ```powershell
    $env:TEST_DATABASE_URL="postgresql+psycopg://<user>:<password>@localhost:5432/meeting_rooms_test"
    ```

- **`SQLite is not supported; PostgreSQL is required.`**
  - **Cause:** A `sqlite://` URL was supplied. Exclusion constraints (`btree_gist`) and `TIMESTAMPTZ` range checks require PostgreSQL 16.
  - **Fix:** Use a `postgresql+psycopg://...` connection string pointing to PostgreSQL 16.

- **Migration fails creating `btree_gist`**
  - **Cause:** The connected PostgreSQL user lacks permission to create extensions.
  - **Fix:** Pre-create the extension as a PostgreSQL superuser on the target database:
    ```sql
    CREATE EXTENSION IF NOT EXISTS btree_gist;
    ```

- **Frontend shows `"Unable to reach the server"` or `/api/*` returns proxy errors**
  - **Cause:** The FastAPI backend is not running on port `8000`, or `VITE_PROXY_TARGET` points to the wrong host/port.
  - **Fix:** Start `uvicorn app.main:app --reload --host 0.0.0.0 --port 8000` in `backend/` and verify `http://localhost:8000/api/health` returns `{"status":"ok","database":"ok"}`.

- **`pip install` times out inside Docker build**
  - **Cause:** Slow PyPI network download during backend image build.
  - **Fix:** [`backend/Dockerfile`](./backend/Dockerfile) uses `uv` with `UV_HTTP_TIMEOUT=300`; retry `docker compose up --build`.
