# Quickstart & Architecture Validation Guide: Meeting Room Booking System (V1)

**Feature:** `001-meeting-room-booking` | **Date:** 2026-12-16
**Links:** [spec.md](./spec.md) | [plan.md](./plan.md) | [data-model.md](./data-model.md) | [api-contract.md](./contracts/api-contract.md)

---

## 1. Prerequisites (For Upcoming Implementation Phases)

- Docker & Docker Compose (for one-command PostgreSQL + full-stack verification)
- Python 3.12+ (backend FastAPI, Alembic, pytest)
- Node.js 22+ & npm (frontend Vite + React.js JavaScript)

## 2. Planned Local Verification Flow (Gated by Roadmap Phases)

1. **Database Boot & Migration (Phases 0–1):**
   - Start PostgreSQL via `docker compose up -d db`.
   - Run `alembic upgrade head` in `backend/` to create `btree_gist`, `rooms`, `bookings`, constraints, and indexes from [data-model.md](./data-model.md).
   - Run `python -m scripts.seed` twice to verify idempotent creation of the 6 default rooms.
   - Verify overlapping direct SQL `INSERT` into `bookings` raises SQLSTATE `23P01`.
2. **Backend API & Concurrency Suite (Phases 2–4):**
   - Run `pytest` against a dedicated test PostgreSQL database (never SQLite).
   - Confirm `GET /api/health` (`200` when healthy, `503` when DB unreachable), `GET /api/rooms?min_capacity=`, all `422`/`404`/`409` cases in [api-contract.md](./contracts/api-contract.md), clock-injected `floor_to_minute(now)` and midnight IST boundaries, `SELECT ... FOR UPDATE` edit/cancel guards, and 10 parallel requests yielding 1 `201` + 9 `409`.
3. **Frontend & Full-Stack E2E (Phases 5–7):**
   - Start full stack via `docker compose up --build`.
   - Verify all 6 routes (`/`, `/rooms`, `/bookings`, `/bookings/new`, `/bookings/:id/edit`, `*`), URL filter persistence, 30–60s Dashboard polling, double-submit lock, `409` form value retention, and cancel confirmation dialog.
