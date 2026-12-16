# Phase 0 Research & Architectural Decisions: Meeting Room Booking System (V1)

**Feature:** `001-meeting-room-booking` | **Date:** 2026-12-16

This document records all resolved architectural decisions and marks recommendations where the TRD/PRD left implementation details open, ready for user approval before Phase 2/implementation.

---

## 1. Confirmed Authoritative Decisions (No Alternatives Needed)

- **Architecture Pattern:** Modular monolith — React.js SPA (Vite, JavaScript) → FastAPI REST API (3-layer: Routers → Services → Models/Queries) → PostgreSQL with `btree_gist` (`TRD § System architecture overview`, `User Decision #8`).
- **Frontend State & Routing:** React Router for 6 routes (`/`, `/rooms`, `/bookings`, `/bookings/new`, `/bookings/:id/edit`, `*`) + TanStack Query for server state (30–60s Dashboard polling, no global Redux store, no optimistic updates, no automatic retry on mutations) + URL query parameters for filters (`TRD § Frontend responsibilities`, `Implementation Roadmap § State management plan`).
- **Concurrency & Row Locking:** PostgreSQL `EXCLUDE USING gist` (`no_room_overlap`) on `(room_id WITH =, tstzrange(start_at, end_at, '[)') WITH &&) WHERE (status = 'active')`, mapping SQLSTATE `23P01` to HTTP `409 BOOKING_CONFLICT`; `SELECT ... FOR UPDATE` inside edit and cancel transactions (`TRD § Backend responsibilities`, `TRD § Database schema`).
- **Timezone & Start-Time Boundary:** All timestamps persisted as `TIMESTAMPTZ`, transmitted in ISO 8601 with `+05:30`, evaluated against `Asia/Kolkata` via an injectable server clock, enforcing `start_at >= floor_to_minute(now)` and rejecting cross-midnight intervals (`User Decision #5`, `User Decision #7`).
- **Error Envelope:** `{"error": {"code": "<SCREAMING_SNAKE_CASE>", "message": "<text>", "fields": {"<field>": "<message>"}}}` with `dict[str, str]` and codes `VALIDATION_ERROR`, `BOOKING_CONFLICT`, `INVALID_BOOKING_STATE`, `NOT_FOUND`, `SERVICE_UNAVAILABLE` (`User Decision #6`).
- **Repository Layout:** `backend/app/` + `backend/alembic/` + `backend/scripts/seed.py` + `backend/tests/`, `frontend/src/`, `database/` (optional Postgres init SQL & DB docs), `docker-compose.yml`, `README.md` (`User Decision #3`).

---

## 2. Open Technical Choices (Recommendations Pending User Approval)

### Decision R-1: SQLAlchemy & `psycopg` Execution Mode (Sync vs. Async)
- **Recommendation:** **Synchronous SQLAlchemy 2.x + `psycopg` (v3, `psycopg[binary]`)** with FastAPI synchronous route handlers (`def`) and `QueuePool` (`pool_size=10, max_overflow=10`).
- **Rationale:** Matches TRD (`SQLAlchemy, psycopg`), keeps Alembic migrations (`env.py`) simple and unified with the app engine, makes `SELECT ... FOR UPDATE` and explicit `rollback()` on `IntegrityError` (`23P01`) straightforward, and allows multi-threaded real-PostgreSQL concurrency tests (10 parallel HTTP/service requests) without async driver/event-loop contention.
- **Alternatives Considered:** Async SQLAlchemy (`create_async_engine` + `psycopg_async`/`asyncpg`) — adds async session/migration complexity with no throughput benefit for a single-office booking app (`TRD § Scalability and stability`).

### Decision R-2: Frontend Styling Approach
- **Recommendation:** **Plain CSS with CSS custom properties (`src/styles/tokens.css`, `global.css`, and feature/component `.css` files)** (or CSS Modules `.module.css`), without Tailwind CSS.
- **Rationale:** User Decision #8 explicitly confirmed *"Use CSS or another suitable styling approach based on the UI requirements. Tailwind CSS is optional, not mandatory"* and cautioned against introducing extra frameworks unnecessarily. Vanilla CSS with design tokens requires zero extra build plugins and fits a 6-page application cleanly.
- **Alternatives Considered:** Tailwind CSS v4 — faster utility styling if preferred, adds Tailwind/PostCSS build dependencies.

### Decision R-3: Frontend Date/Time Formatting & Serialization
- **Recommendation:** **Native JavaScript `Intl.DateTimeFormat` (`timeZone: 'Asia/Kolkata'`) + dedicated `src/utils/datetime.js` helper** producing `YYYY-MM-DDTHH:MM:00+05:30` strings.
- **Rationale:** Zero external date-library dependencies (`dayjs`/`luxon`/`date-fns` not needed for single-timezone IST formatting and date input wiring) and guarantees identical `+05:30` payloads regardless of browser local timezone (`TRD § Frontend responsibilities`).
- **Alternatives Considered:** `luxon` or `date-fns-tz` — adds package footprint when only one fixed timezone (`Asia/Kolkata`) is supported in V1.

### Decision R-4: Container Image Versions & Local Ports
- **Recommendation:**
  - PostgreSQL: `postgres:16-alpine` (port `5432`, includes `btree_gist` extension)
  - Backend: `python:3.12-slim` in Docker (compatible with Python 3.12+ locally; port `8000`)
  - Frontend: `node:22-alpine` for Vite dev/build (port `5173` dev, `3000` or `5173` in Docker Compose; served via Vite preview or lightweight Nginx proxy in production container)
- **Rationale:** `postgres:16-alpine` and `python:3.12-slim` provide stable prebuilt wheels for `psycopg[binary]` and `pydantic-core`, minimizing Docker build times for the `< 10 minute` README setup target.
- **Alternatives Considered:** `python:3.14-slim` (some wheels still catching up in container builds), `postgres:17-alpine` (also viable; 16 is widely available and mature).

### Decision R-5: Seeded Office Meeting Rooms (6 Rooms)
- **Recommendation:** Seed 6 realistic active rooms idempotently (`ON CONFLICT (name) DO NOTHING`):
  1. `Huddle Pod A` — capacity `4`, `Floor 1 - North Wing`
  2. `Focus Room B` — capacity `4`, `Floor 1 - South Wing`
  3. `Synergy Room` — capacity `8`, `Floor 2 - East Wing`
  4. `Sprint Lab` — capacity `10`, `Floor 2 - West Wing`
  5. `Boardroom` — capacity `16`, `Floor 3 - Executive Suite`
  6. `Townhall Annex` — capacity `24`, `Floor 3 - Central Atrium`
- **Rationale:** Covers small (4), medium (8–10), and large (16–24) capacity filter brackets across multiple floors (`PRD § MVP`, `User Decision #8`).
- **Alternatives Considered:** 5 rooms with generic `Room 1..5` labels — less realistic for demos/screenshots.

### Decision R-6: Frontend Verification Strategy
- **Recommendation:** Backend `pytest` + `HTTPX` suite against real PostgreSQL for all API/rule/concurrency tests, paired with Vite production build check + browser E2E verification (and optional Vitest + React Testing Library only if unit tests for form/client validation are desired).
- **Rationale:** Keeps JavaScript dependencies lean while directly verifying all Roadmap Phase 5–6 UI states and Phase 7 fresh-clone runnability.
- **Alternatives Considered:** Adding Playwright + Vitest suites upfront — increases setup weight before MVP completion.
