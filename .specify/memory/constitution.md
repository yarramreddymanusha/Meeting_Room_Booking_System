<!--
Sync Impact Report
- Version change: initial -> 1.0.0
- Modified principles: initial ratification from PRD, TRD, Application Workflow, Implementation Roadmap, and approved 2026-12-16 user decisions
- Added sections: Core Principles (I–V), Authoritative Stack & Constraints, Development Workflow & Quality Gates, Governance
- Removed sections: none
- Follow-up TODOs: none
-->
# Mirafra Meeting Room Booking System Constitution

## Core Principles

### I. Database-Enforced Concurrency & Integrity
PostgreSQL MUST be the final authority against double bookings and invalid state. Active room overlaps MUST be prevented by a `btree_gist` exclusion constraint (`no_room_overlap` over `room_id WITH =` and `tstzrange(start_at, end_at, '[)') WITH && WHERE (status = 'active')`), never by check-then-insert application queries. Edit and cancel operations MUST lock the target booking row with `SELECT ... FOR UPDATE`, verify lifecycle state (`now < start_at` for edits, `now < end_at` for cancellations), and treat SQLSTATE `23P01` as a `409` conflict after transaction rollback.

### II. Backend Rule Authority & Layered Boundaries
The FastAPI backend MUST own every business rule and re-validate all inputs regardless of client-side checks. Backend code MUST maintain strict three-layer separation: Routers (HTTP parsing, status codes, no business rules or SQL), Services (business rules, transaction boundaries, clock injection, no HTTP awareness), and Models/Queries (PostgreSQL persistence, no policy decisions). All time comparisons and persistence MUST use timezone-aware `TIMESTAMPTZ` evaluated in `Asia/Kolkata` via an injectable server clock, enforcing `start_at >= floor_to_minute(now)` and rejecting cross-midnight intervals.

### III. Real-Database Testing & Phase-Gated Delivery
Automated tests MUST execute against real PostgreSQL—never SQLite—to prove exclusion constraints, back-to-back `[start_at, end_at)` intervals, midnight/timezone boundaries, row locking, and simultaneous-request safety (10 parallel requests producing exactly one `201` and nine `409` responses). Tests MUST be written inside Phases 1, 3, and 4 alongside the code they verify, and no Roadmap phase may begin until the prior phase's exit check passes.

### IV. Explicit Error Contract & Honest UI State
Every API error—including FastAPI/Pydantic request validation errors—MUST return the unified JSON envelope `{"error": {"code": "<SCREAMING_SNAKE_CASE>", "message": "<text>", "fields": {"<field>": "<message>"}}}` with `dict[str, str]` field errors and standard codes (`VALIDATION_ERROR`, `BOOKING_CONFLICT`, `INVALID_BOOKING_STATE`, `NOT_FOUND`, `SERVICE_UNAVAILABLE`). The React frontend MUST treat the server as the single source of truth via TanStack Query, perform no optimistic updates, disable auto-retry on mutations, lock forms during submission, preserve user input on errors, and expose explicit loading, empty, success, and retry states.

### V. Modular Monolith Simplicity & Authoritative Stack
The system MUST remain a clean modular monolith using the approved stack: React.js with Vite and JavaScript (no TypeScript) on the frontend, Python with FastAPI on the backend, PostgreSQL as the primary database, REST APIs over JSON, Git for version control, and Docker Compose for reproducible local setup. Unapproved infrastructure or scope creep (authentication/roles, Redis, message queues, WebSockets, Kubernetes, or Future PRD items) MUST NOT be introduced before V1 release gates pass and explicit user approval is obtained.

## Authoritative Stack & Constraints

- **Frontend:** React.js, Vite, JavaScript, CSS (Tailwind CSS optional), React Router, TanStack Query.
- **Backend:** Python, FastAPI, Uvicorn, Pydantic, SQLAlchemy, `psycopg`, Alembic, `pytest`, `HTTPX`.
- **Database:** PostgreSQL with `btree_gist` extension; migrations in `backend/alembic/`; idempotent seed script in `backend/scripts/seed.py`; optional Postgres init SQL and DB docs in `database/`.
- **Security & Access Boundary:** V1 intentionally has no authentication or role model; run only locally or on a trusted network, restrict CORS to the configured frontend origin, use parameterised ORM queries, and keep database credentials in environment variables outside Git.

## Development Workflow & Quality Gates

- **Source-of-Truth Traceability:** Every requirement, design artifact, and implementation task MUST trace back to `Docs/` specifications, `specs/001-meeting-room-booking/spec.md`, and user decisions recorded in `Docs/Memory.md`.
- **Approval Checkpoints:** Architecture and plan artifacts MUST be reviewed and approved before task breakdown or application implementation begins.
- **Memory Logging:** Significant decisions, verification results, and state transitions MUST be appended to `Docs/Memory.md` without erasing prior history.

## Governance

This constitution supersedes ad-hoc implementation shortcuts and governs all architecture plans, task lists, and code reviews for the Mirafra Meeting Room Booking System (V1). Amendments require user approval, a semantic version bump (`MAJOR` for incompatible principle changes, `MINOR` for added principles/constraints, `PATCH` for clarifications), and a dated log entry in `Docs/Memory.md`.

**Version**: 1.0.0 | **Ratified**: 2026-12-16 | **Last Amended**: 2026-12-16
