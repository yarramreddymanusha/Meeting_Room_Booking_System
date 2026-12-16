# Mirafra — Meeting Room Booking System (V1)
## Revised Antigravity Sequential Execution Prompts

**Version:** 2.0  
**Prepared from:** the complete `Meeting_Room_Booking_System.zip` supplied on 16 December 2026  
**Purpose:** Resume the project from its current documentation/specification state and build the V1 application without repeating completed work or introducing unapproved scope.

---

## 0. How to use this document

Run these prompts **one at a time** in Google Antigravity. Do not paste the entire document as one master prompt.

For each stage:

1. Start from the project root.
2. Paste only the current prompt's fenced block.
3. Let Antigravity inspect and work.
4. Review the changed files, command output and test evidence.
5. Approve the checkpoint explicitly before running the next implementation stage.
6. If a prompt stops for a decision, answer that decision; do not ask the agent to guess.
7. Commit at the stage boundaries described below.

This is a revised continuation plan, not a claim that implementation already exists.

### Current audited starting point

The supplied ZIP is the authoritative project snapshot. It contains:

- `Docs/` with the PRD, TRD, application workflow, implementation roadmap, `DESIGN.md`, `Memory.md`, and the previous sequential prompt document.
- `.specify/` with Spec Kit setup, templates, workflows, integration manifests, and the constitution.
- `specs/001-meeting-room-booking/` with `spec.md`, `plan.md`, `research.md`, `data-model.md`, `contracts/api-contract.md`, `quickstart.md`, and `checklists/requirements.md`.
- `.agents/skills/` with project skills, including Graphify, frontend-design, Spec Kit skills, and UI/code review skills.
- `graphify-out/` with generated cache/output files.

The ZIP contains **no application implementation**: no frontend source, backend application, migrations, seed script, Docker Compose file, dependency manifests, or application test suite. The Git history contains only the initial commit; the `main` and `vikshith-work` refs point to the same initial snapshot. The supplied ZIP is therefore the baseline for implementation.

**Do not recreate or overwrite the existing PRD, TRD, workflow, roadmap, DESIGN, constitution, specification, architecture plan, API contract, data model, or research artifacts just because a prompt says to create an artifact. Inspect and reuse them.**

### Recommended first action

Run **Prompt 0 — Baseline verification and continuity repair**. It is deliberately a verification stage, not another discovery exercise. After Prompt 0, proceed to Prompt 1 only if the approved requirements and architecture still match the files.

---

# Permanent project rules — apply to every prompt

1. **Read before changing.** Read `Docs/Memory.md`, the relevant original documents, approved Spec Kit artifacts, and the actual files involved before making changes.
2. **The files are the evidence.** Do not infer implementation from a plan, a Graphify cache, a checklist, or a Memory statement. Verify the actual source files, Git state, command output and test results.
3. **Memory is append-only.** Append a dated entry to `Docs/Memory.md` after every meaningful stage. Never delete or rewrite history. If an earlier entry is inaccurate, append a correction that names the entry and explains the evidence.
4. Every Memory entry must record: stage/date, purpose, files changed, decisions, commands and outcomes, tests and results, failures, unresolved questions, and next safe action. Clearly distinguish `PASS`, `FAIL`, `NOT RUN`, and `BLOCKED`.
5. **No false completion claims.** A generated file is not a verified feature. A test file is not a passing test. A graph folder is not proof of graph coverage. Never claim success without evidence.
6. **Respect approved scope.** V1 has no login, authentication, users, roles, permissions, admin screens, room-management screens, notifications, recurring bookings, calendar integration, Redis, queues, WebSockets, Kubernetes, or microservices. Do not add them.
7. **No silent architecture changes.** If source documents conflict or an implementation choice materially affects data integrity, API behaviour, security, scope or architecture, stop and ask the user. Do not treat an agent's recommendation as user approval.
8. **Do not overwrite user work.** Inspect Git status and diffs first. Do not reset, clean, force-checkout, delete or replace user files without explicit approval.
9. **Use the project's installed skills only when relevant.** Read the exact local `SKILL.md` before using a skill. Skill names in a prompt do not prove the skill ran. If a skill is unavailable or blocked, report that and use a transparent manual alternative only if permitted.
10. **Graphify is supplementary.** Follow `.agents/skills/graphify/SKILL.md` exactly. Verify actual requirements and implementation coverage. Do not invent Graphify commands or claim that a cache is a current project graph.
11. **Preserve design intent.** Read `Docs/DESIGN.md` completely before frontend implementation. Translate its Notion-inspired visual language into a meeting-room booking product; do not copy unrelated marketing sections literally.
12. **One stage at a time.** Do only the current prompt's work. Stop at its checkpoint.
13. **Tests are part of implementation.** Add tests alongside the feature, not only at the end. Use real PostgreSQL for database integrity and concurrency tests; never substitute SQLite.
14. **Protect secrets.** Use environment variables and `.env.example`; never expose or commit real credentials.
15. **Use explicit file ownership** when agents work in parallel. No two agents may edit the same file at the same time. Shared contracts and integration files are coordinator-owned.
16. At every stage, report changed files, exact commands, test results, known limitations and the next approval required.

---

# Authoritative V1 decisions and contracts

These decisions are already recorded in `Docs/Memory.md`, `.specify/memory/constitution.md`, and the Spec Kit artifacts. Treat them as the current baseline unless the user explicitly changes them.

## Product scope

- A single-office meeting-room booking application.
- No login or registration. `employee_name` is a typed label, not an identity.
- Anyone who can reach the application can view, edit or cancel bookings.
- Run locally or on a trusted network only; CORS restriction is not authentication.
- Six routes:
  - `/` — Dashboard
  - `/rooms` — Rooms
  - `/bookings` — Bookings
  - `/bookings/new` — New booking
  - `/bookings/:id/edit` — Edit booking
  - `*` — Not found
- Cancel confirmation is a dialog on the Bookings page. Create and edit use one shared form.
- No room CRUD or admin page.

## Approved technology

- Frontend: React + Vite + **JavaScript** (not TypeScript), React Router, TanStack Query, CSS variables/plain CSS. Tailwind is optional, not mandatory.
- Backend: Python + FastAPI + Uvicorn + Pydantic + SQLAlchemy + psycopg + Alembic.
- Database: PostgreSQL 16 with `btree_gist`.
- Tests: pytest + HTTPX against real PostgreSQL; frontend production build and browser/E2E checks.
- Runtime: Node.js 22+, Python 3.12+ (the plan also records local Python 3.14 compatibility), Docker Compose.
- Architecture: modular monolith. No additional infrastructure unless the user approves it.

**Conflict resolution:** the TRD's “TypeScript recommended” and the roadmap's `App.tsx` example are superseded by the explicit Memory decision and the current `specs/001-meeting-room-booking/plan.md`: use JavaScript and `.jsx` files. Do not create `.ts` or `.tsx` application files.

## Booking rules

- `employee_name` and `title` are required after trimming; max lengths 100 and 200 respectively.
- `attendees` must be a strict whole integer, greater than zero and no greater than the selected room capacity. Reject decimals and numeric strings; do not round or coerce.
- The room must exist and be active.
- `end_at > start_at`.
- Start and end must fall on the same calendar date in `Asia/Kolkata`; reject cross-midnight bookings.
- `start_at >= floor_to_minute(now)` using the injected server clock in `Asia/Kolkata`.
- Booking interval is half-open `[start_at, end_at)`: adjacent bookings are allowed.
- Cancelled bookings do not block slots and do not count in dashboard metrics.
- Booking cancellation is soft-delete: set `status = 'cancelled'`.
- Edit only if the booking is active and has not started (`now < start_at`).
- Cancel if active and not completed (`now < end_at`); cancelling an ongoing booking is allowed.
- Completed or already-cancelled bookings cannot be edited or cancelled.
- List bookings only when active and `end_at > now`, sorted by `start_at`.
- `date=YYYY-MM-DD` is interpreted in `Asia/Kolkata`; optional `room_id` filters by room.
- Dashboard:
  - `total_rooms`: active rooms.
  - `todays_bookings`: non-cancelled bookings dated today, including finished bookings.
  - `occupied_now`: active rooms with a booking where `start_at <= now < end_at`.
  - `available_now = total_rooms - occupied_now`.
- No office-hour restriction or maximum booking duration is specified.

## Database rules

Two tables only: `rooms` and `bookings`.

- `rooms`: integer identity PK, unique name, capacity CHECK `> 0`, location, `is_active`.
- `bookings`: integer identity PK, FK `room_id` with `ON DELETE RESTRICT`, employee name, title, attendees, `start_at`, `end_at`, status (`active` or `cancelled`), `created_at`, `updated_at`.
- Use timezone-aware `TIMESTAMPTZ`.
- Add `btree_gist`.
- Add PostgreSQL exclusion constraint `no_room_overlap` using room equality and `tstzrange(start_at, end_at, '[)') WITH &&`, applying only to `status = 'active'`.
- Add CHECK constraints for nonblank trimmed name/title, attendees > 0, end > start, same Asia/Kolkata date, and valid status.
- Add indexes from `data-model.md`: `ix_bookings_upcoming` and `ix_bookings_room_start`.
- Alembic migrations live in `backend/alembic/`.
- Idempotent seed script lives in `backend/scripts/seed.py`.
- `database/` is reserved for optional PostgreSQL init SQL and database documentation; it is not a second migration system.

## API contract

Base path `/api`; JSON; timezone `Asia/Kolkata` (`+05:30`).

Exactly these eight endpoints:

| Method and path | Purpose | Success |
|---|---|---:|
| `GET /api/health` | API/database health | 200; 503 if DB probe fails |
| `GET /api/rooms?min_capacity=` | Active rooms and optional minimum capacity | 200 |
| `GET /api/bookings?date=&room_id=` | Upcoming and ongoing active bookings | 200 |
| `GET /api/bookings/{id}` | One booking | 200 |
| `POST /api/bookings` | Create | 201 |
| `PUT /api/bookings/{id}` | Edit | 200 |
| `POST /api/bookings/{id}/cancel` | Soft cancel | 200 |
| `GET /api/dashboard` | Four dashboard metrics | 200 |

Standard error envelope:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Please correct the highlighted fields.",
    "fields": {
      "attendees": "Attendees cannot exceed room capacity."
    }
  }
}
```

Standard codes: `VALIDATION_ERROR` (422), `NOT_FOUND` (404), `BOOKING_CONFLICT` (409), `INVALID_BOOKING_STATE` (409), `SERVICE_UNAVAILABLE` (503). The API contract also describes dashboard server/DB failures; keep all error responses in the unified envelope. Do not invent extra public endpoints.

A PostgreSQL exclusion violation SQLSTATE `23P01` must be rolled back and mapped to `409 BOOKING_CONFLICT`. Do not rely on a check-then-insert availability query to prevent races.

## UI and design contract

Read `Docs/DESIGN.md` before frontend work. Key design tokens and principles:

- Warm page canvas `#f6f5f4`; white cards and input surfaces.
- Primary blue `#0075de`; pressed blue `#005bab`.
- Near-black text; secondary charcoal and muted stone text.
- Decorative sticker colours (purple, pink, orange, teal, green, sky) are for decorative illustrations/category accents only, not structural CTAs.
- Inter font fallback stack; clear weight/size hierarchy.
- Cards generally 12px radius; utility controls 8px; form fields 4px; primary CTAs pill-shaped.
- Subtle hairlines and very restrained shadows.
- Generous whitespace, responsive layout, 44×44px minimum touch targets.
- The design file is a Notion marketing-site analysis. Adapt its tokens and restraint to a functional enterprise booking application. Do not add a full-width dark marketing hero, pricing plans, cart metaphors, marketing footer or unrelated illustrations unless the actual workflow requires them.
- Preserve functional clarity, accessible contrast, semantic controls, keyboard operation and visible focus states. Accessibility is not a reason to invent product scope.

---

# Prompt 0 — Baseline verification and continuity repair

**Run first.** This prompt validates the ZIP baseline and corrects continuity gaps. It must not generate application code.

```text
We are resuming the Mirafra Meeting Room Booking System V1 from the supplied complete project snapshot.

This is a baseline verification stage. Do not generate application code, install/upgrade dependencies, run destructive Git commands, or overwrite existing documents.

1. Inspect the actual project root, Git branch/status/log, and all existing folders. Do not rely on prior Memory statements without checking.
2. Confirm whether application source exists. Search for frontend source, backend app modules, migrations, seed scripts, Docker Compose, dependency manifests, and tests. Report exact paths found and missing.
3. Read completely:
   - Docs/Memory.md
   - Docs/PRD Meeting Room Booking System (V1).md
   - Docs/TRD Meeting Room Booking System (V1).md
   - Docs/Application Workflow Meeting Room Booking (V1).md
   - Docs/Implementation Roadmap Meeting Room Booking (V1).md
   - Docs/DESIGN.md
   - Docs/Mirafra_Antigravity_Sequential_Prompts.md
   - .specify/memory/constitution.md
   - specs/001-meeting-room-booking/spec.md
   - specs/001-meeting-room-booking/plan.md
   - specs/001-meeting-room-booking/research.md
   - specs/001-meeting-room-booking/data-model.md
   - specs/001-meeting-room-booking/contracts/api-contract.md
   - specs/001-meeting-room-booking/quickstart.md
   - specs/001-meeting-room-booking/checklists/requirements.md
4. Read the local Graphify skill at .agents/skills/graphify/SKILL.md. Determine the real supported workflow and whether the existing graph is current. Do not run an invented command.
5. Verify relevant local Spec Kit skills and their prerequisites. In particular, inspect the local skill instructions and .specify integration state. Do not assume a globally installed skill is available in this workspace.
6. Reconcile Memory against actual files. Record these known continuity questions:
   - Memory's discovery entry describes a workspace without .specify, graphify-out or .git; the ZIP now contains them.
   - Memory records Spec Kit initialization and Graphify installation, while the current archive includes generated Spec Kit and Graphify artifacts.
   - Existing specification/plan/contracts exist, but no tasks.md and no application implementation exists.
   Append a dated correction/reconciliation entry. Never rewrite the earlier Memory history.
7. Report the authoritative stack and scope from the approved constitution and plan:
   React + Vite + JavaScript (not TypeScript), FastAPI, PostgreSQL 16 + btree_gist, no V1 authentication/roles, six UI routes, eight API endpoints, two DB tables.
8. Identify document conflicts, but do not change approved decisions. The known resolution is JavaScript over the older TRD TypeScript recommendation and roadmap App.tsx example.
9. Confirm whether Prompt 1 specification artifacts are present and whether Prompt 2 constitution/plan artifacts are present. Presence is not approval: identify what still needs human review.
10. Do not create tasks or implementation files in this prompt.

Append a dated entry to Docs/Memory.md with exact inspected files, Git state, implementation-source inventory, skill status, Graphify status, corrections, commands and outcomes. State explicitly that no application code was changed.

Return:
- verified baseline,
- existing artifacts,
- missing implementation artifacts,
- continuity corrections,
- unresolved decisions (if any),
- recommended next prompt.

STOP and wait for my approval.
```

**Checkpoint 0:** Verify the report against the actual repository. Approve the baseline and confirm the architecture/requirements artifacts can be used as the implementation authority.

---

# Prompt 1 — Requirements and architecture consistency gate

This stage is a **review and correction gate**, not a fresh specification-generation exercise. Existing artifacts must be reused.

```text
Continue the Mirafra Meeting Room Booking System V1.

Read Docs/Memory.md, the original PRD/TRD/workflow/roadmap/DESIGN, .specify/memory/constitution.md, and all files under specs/001-meeting-room-booking/ before making changes.

The current specification and plan already exist. Do not regenerate them from scratch.

1. Verify every functional requirement in spec.md against the PRD and Application Workflow.
2. Verify non-functional requirements, constraints, success criteria and edge cases.
3. Verify the API contract against PRD, TRD and workflow. Confirm the eight endpoints and unified error envelope.
4. Verify data-model.md against the TRD schema, including btree_gist, no_room_overlap, half-open intervals, timezone, indexes, foreign keys and lifecycle states.
5. Verify the architecture plan against the constitution and approved decisions.
6. Explicitly check that V1 excludes authentication, authorization, user accounts, roles, admin pages, room CRUD, recurring bookings, notifications and calendar integrations.
7. Explicitly check JavaScript (not TypeScript), React/Vite, FastAPI, PostgreSQL 16, real-PostgreSQL tests and Docker Compose.
8. Check the six UI routes and the eight API endpoints. Do not add endpoints to support convenience features.
9. Identify missing, duplicated or contradictory statements. Separate:
   - verified and consistent,
   - inconsistent but already resolved by an approved decision,
   - genuinely unresolved and requiring the user's decision.
10. Only make documentation corrections that are directly supported by approved decisions. For any change affecting product behaviour or architecture, ask first.
11. Do not create application code or tasks in this stage.

Use /speckit-analyze only if its local SKILL.md is available and its workflow fits this review. Otherwise perform a manual traceability review and state that the skill was not run.

Append a dated Memory entry with findings, exact files changed, skill execution status and unresolved decisions.

Return a requirement-to-source consistency report and request approval to finalize the architecture and create the implementation task plan. STOP.
```

**Checkpoint 1:** Approve the requirement baseline. No feature implementation begins until this checkpoint is accepted.

---

# Prompt 2 — Finalize architecture and engineering plan

This is the point where the earlier work became stuck. The ZIP already contains a constitution, `plan.md`, data model, API contract and research. **Review and finish those artifacts; do not start architecture from a blank page.**

```text
Continue the Mirafra Meeting Room Booking System V1 after the requirements baseline has been approved.

Read Docs/Memory.md, .specify/memory/constitution.md, specs/001-meeting-room-booking/spec.md, plan.md, research.md, data-model.md, contracts/api-contract.md, quickstart.md, the original TRD and roadmap.

Use /speckit-constitution and /speckit-plan only after reading their actual local SKILL.md instructions. If the skill workflow is blocked, stop and report the exact blocker; do not bypass PowerShell policy or improvise hidden workarounds.

Your task is to finalize the existing constitution and architecture plan, not recreate them.

Review and finalize:
1. Frontend: React + Vite + JavaScript, React Router, TanStack Query, six routes, URL-synced filters, shared create/edit form, no global state library.
2. Backend: FastAPI modular monolith with Routers -> Services -> Models/Queries boundaries.
3. Database: PostgreSQL 16, two tables, Alembic in backend/alembic, idempotent seed in backend/scripts/seed.py, optional init/docs under database/.
4. Booking concurrency: btree_gist exclusion constraint for active `[start_at, end_at)` intervals; SQLSTATE 23P01 -> rollback -> 409; row locks for edit/cancel.
5. Time: one Asia/Kolkata clock, timezone-aware timestamps, start_at >= floor_to_minute(now), same-local-date bookings only.
6. Error handling: one JSON error envelope and the five standard error codes.
7. Security: no V1 login/auth/roles; trusted-network/local-use warning; restricted CORS; environment secrets; ORM parameterization.
8. Logging: request method/path/status/duration and structured error code; do not leak stack traces or SQL to clients.
9. Testing: real PostgreSQL, deterministic injected clock, direct constraint tests, 10 simultaneous requests -> exactly one 201 and nine 409, API tests, frontend build and E2E checks.
10. Local run: Docker Compose for db/backend/frontend and a README fresh-start path.
11. Dependencies and exact folder layout.
12. Scope boundaries and deferred features.

Check and explicitly resolve known document differences:
- JavaScript is authoritative; no TypeScript files.
- `backend/alembic/` and `backend/scripts/seed.py` are authoritative migration/seed locations.
- `database/` is only for optional DB initialization SQL and DB documentation.
- No V1 authentication or role-aware UI.
- The approved API contract contains eight endpoints.
- Do not introduce additional services or infrastructure.

Do not implement application code. Do not create a second schema or duplicate API contract.

Update existing architecture artifacts only where the approved requirements require it. If a proposed change alters product behaviour, ask first.

At the end, provide:
- final architecture summary,
- final folder tree,
- module responsibilities,
- API/data ownership,
- risks and mitigations,
- explicit list of decisions inherited versus newly recommended,
- files changed and skill/command outcomes.

Append a dated Memory entry. STOP for my architecture approval.
```

**Checkpoint 2:** User approves the final architecture, folder structure, API contract and data model.

---

# Prompt 3 — Create implementation tasks and dependency graph

```text
Continue after the architecture has been approved.

Read Docs/Memory.md, the approved constitution, spec.md, plan.md, data-model.md, api-contract.md, quickstart.md and the implementation roadmap.

Use /speckit-tasks and /speckit-analyze only after reading their local SKILL.md instructions.

1. Inspect whether specs/001-meeting-room-booking/tasks.md exists. It was absent from the supplied ZIP. If absent, create it using the existing Spec Kit task template and approved feature artifacts. Do not replace any existing task file.
2. Break implementation into small, ordered, verifiable tasks with IDs.
3. Organize tasks into:
   A. repository and runtime foundation,
   B. PostgreSQL/migrations/seed,
   C. backend foundation and health/rooms,
   D. booking creation and concurrency,
   E. booking list/get/edit/cancel/dashboard,
   F. frontend shell/design system/read pages,
   G. frontend create/edit/cancel flows,
   H. integration/E2E/release/docs.
4. For every task specify:
   - task ID and concise outcome,
   - exact files/modules owned,
   - prerequisites,
   - requirements it traces to,
   - acceptance criteria,
   - automated/manual verification,
   - whether it can run in parallel,
   - owner (coordinator/database/backend/frontend/QA).
5. Define task dependencies. Database migration and API/data contracts are gates; UI scaffolding can begin in parallel only after route and API contracts are frozen.
6. Identify shared files that must have a single owner.
7. Ensure all booking business rules have corresponding backend and database tests.
8. Ensure every UI route and meaningful user action has a frontend verification.
9. Ensure the ten-request concurrency test uses independent database sessions/connections against real PostgreSQL.
10. Do not create implementation files or start coding.
11. Run a consistency analysis between tasks, requirements, API contract, data model and architecture. Fix only traceability/task omissions, not product scope.
12. Update Graphify using its actual skill workflow if supported. Confirm that requirements, tasks, modules, APIs, entities and tests are represented; otherwise report precise coverage limitations.

Append a dated Memory entry with task file changes, dependencies, parallelization, analysis results and skill execution status.

Return the task plan and a proposed agent assignment. STOP for approval.
```

**Checkpoint 3:** Approve `tasks.md`, ownership boundaries and parallelization before implementation.

---

# Prompt 4 — Repository/runtime foundation and database

Database work is a prerequisite for backend integration. Do not allow frontend/backend agents to create competing schema definitions.

```text
Implement only the approved foundation and database tasks from tasks.md.

Read Memory, constitution, plan, data-model.md, quickstart.md and the exact task IDs assigned to this stage. Inspect Git status and existing files first.

Use /speckit-implement only if the local skill is available and its instructions match the task. Follow the approved database-agent ownership in Docs/ANTIGRAVITY_MULTI_AGENT_RUNBOOK.md (or the agreed ownership table).

Implement:
1. Root .gitignore and safe .env.example, without real credentials.
2. docker-compose.yml with PostgreSQL 16 and a healthcheck; keep service configuration aligned with the approved plan.
3. backend project skeleton and pinned/locked dependency declaration using the approved backend stack.
4. SQLAlchemy models for exactly rooms and bookings.
5. Alembic configuration and initial migration under backend/alembic/.
6. Explicit CREATE EXTENSION btree_gist and hand-written no_room_overlap exclusion constraint.
7. All approved CHECK, FK, status and index definitions from data-model.md.
8. Idempotent backend/scripts/seed.py for the six documented rooms:
   - Huddle Pod A — capacity 4 — Floor 1 - North Wing
   - Focus Room B — capacity 4 — Floor 1 - South Wing
   - Synergy Room — capacity 8 — Floor 2 - East Wing
   - Sprint Lab — capacity 10 — Floor 2 - West Wing
   - Boardroom — capacity 16 — Floor 3 - Executive Suite
   - Townhall Annex — capacity 24 — Floor 3 - Central Atrium
9. Optional database/init/01_extensions.sql and database/README.md only if they add useful documented initialization/help; Alembic remains the authoritative migration mechanism.

Tests in this stage:
- Migration upgrades a clean PostgreSQL database.
- btree_gist and no_room_overlap exist.
- Direct overlapping active inserts are rejected with SQLSTATE 23P01.
- Adjacent `[10:00,11:00)` and `[11:00,12:00)` bookings are both accepted.
- Cross-midnight constraint rejects invalid rows.
- FK, CHECK and indexes exist.
- Seed script can run twice without duplicates or destructive updates.
- Verify no SQLite is used for these tests.

Do not implement API routers, booking services or frontend features in this stage. Do not create extra tables.

Record exact commands and actual outcomes. If Docker/PostgreSQL is unavailable, mark database tests BLOCKED and do not claim they passed.

Append Memory and update the task checklist. STOP for database review and approval.
```

**Checkpoint 4:** Review migration SQL, schema, constraints, seed data and test evidence.

---

# Prompt 5 — Backend foundation and read APIs

```text
Implement the approved backend foundation and read/API-base tasks only.

Read Memory, constitution, plan, API contract, data model, tasks and the database implementation. Verify the migration and DB tests before proceeding.

Use /speckit-implement and relevant backend review skills only when their local instructions are available.

Implement:
1. `backend/app/core/config.py` — environment settings.
2. `backend/app/core/database.py` — SQLAlchemy engine, session factory and request-scoped session lifecycle.
3. `backend/app/core/clock.py` — injectable Asia/Kolkata clock and floor_to_minute().
4. `backend/app/core/errors.py` — domain exceptions and unified error envelope handlers.
5. `backend/app/core/logging.py` — request/error logging without leaking internals.
6. `backend/app/main.py` — FastAPI app, CORS, middleware, handlers and router registration.
7. Room and booking ORM models only if not already completed in the database stage; do not duplicate them.
8. Pydantic schemas for room, booking, dashboard and health contracts.
9. Room service and `GET /api/rooms?min_capacity=`.
10. Health service/router and `GET /api/health`.
11. OpenAPI docs at FastAPI `/docs`.

Use the exact standard error envelope for all errors, including FastAPI/Pydantic validation. Standard codes: VALIDATION_ERROR, NOT_FOUND, BOOKING_CONFLICT, INVALID_BOOKING_STATE, SERVICE_UNAVAILABLE.

Use only the approved API paths. Do not add authentication, user, admin, availability or room CRUD endpoints.

Tests:
- API starts and connects to PostgreSQL.
- Health returns 200 when DB probe succeeds and 503 SERVICE_UNAVAILABLE when DB is unavailable.
- Rooms endpoint returns only active rooms, sorted by capacity then name.
- min_capacity accepts valid positive integer and rejects invalid values with 422 envelope.
- Error envelope shape is identical for handled validation and domain errors.
- CORS permits only configured frontend origin.
- SQL queries use SQLAlchemy parameterization.

Do not implement booking create/edit/cancel/dashboard yet unless the approved task list explicitly groups a small shared foundation dependency here. Do not start frontend API integration until the contract is verified.

Append Memory, update tasks and report exact test commands/results. STOP.
```

**Checkpoint 5:** Review backend startup, health, room list, validation and error contract.

---

# Prompt 6 — Booking services, lifecycle, concurrency and dashboard

```text
Implement the remaining approved booking API and business-rule tasks.

Read Memory, API contract, data model, constitution, backend implementation and task IDs. Do not alter the API contract without approval.

Implement services and routers for:
1. POST /api/bookings — create.
2. GET /api/bookings?date=&room_id= — list active upcoming/ongoing bookings, end_at > now, sorted start_at ASC.
3. GET /api/bookings/{id} — get one.
4. PUT /api/bookings/{id} — edit only active bookings where now < start_at.
5. POST /api/bookings/{id}/cancel — cancel active bookings where now < end_at; ongoing cancellation allowed.
6. GET /api/dashboard — exact four metrics and as_of timestamp.

Rules:
- Trim employee_name/title and reject blanks.
- Strict integer attendees; reject float and string coercion.
- Enforce 1 <= attendees <= active room capacity.
- Enforce room exists and is_active.
- Require timezone-aware timestamp inputs.
- Require end_at > start_at.
- Require same Asia/Kolkata local date.
- Require start_at >= floor_to_minute(injected_clock.now()).
- Treat intervals as [start_at, end_at).
- Do not perform check-then-insert as a concurrency guarantee.
- Let PostgreSQL no_room_overlap be authoritative.
- Map SQLSTATE 23P01 to rollback + 409 BOOKING_CONFLICT.
- Lock booking rows with SELECT ... FOR UPDATE for edit/cancel and re-check state after acquiring lock.
- Edit cannot change ongoing/completed/cancelled bookings.
- Cancel cannot change completed/already-cancelled bookings.
- Cancelled records remain in the database and no longer block intervals.

Tests against real PostgreSQL:
- Every PRD edge case and API contract error case.
- start_at exactly floor_to_minute(now) accepted; one minute earlier rejected.
- Asia/Kolkata date filter and midnight boundaries.
- Edit unchanged own slot succeeds; moving into occupied slot returns 409 and original row remains unchanged.
- Edit becomes invalid if booking starts while edit is open.
- Cancel upcoming and ongoing booking succeeds; completed and already cancelled fail.
- Race between edit and cancel respects row locking.
- Ten simultaneous create requests for the same room/interval, using independent DB sessions/connections: exactly one 201 and nine 409.
- Dashboard counts active/cancelled/finished/ongoing states correctly.

Do not add extra API routes, business rules, tables or infrastructure.

Append Memory and update task status with exact test evidence. STOP for backend approval.
```

**Checkpoint 6:** Review OpenAPI, service boundaries, transaction behaviour, concurrency evidence and lifecycle tests.

---

# Prompt 7 — Frontend foundation, design system and read pages

Frontend may be developed in parallel with backend only after the API contract and UI routes are frozen. If running in parallel, use the ownership rules in the companion runbook and do not edit backend/shared contract files.

```text
Implement the approved frontend foundation and read-page tasks.

Before coding, read completely:
- Docs/DESIGN.md
- Docs/Application Workflow Meeting Room Booking (V1).md
- Docs/PRD Meeting Room Booking System (V1).md
- specs/001-meeting-room-booking/plan.md
- specs/001-meeting-room-booking/contracts/api-contract.md
- tasks.md and Memory.md
- .agents/skills/frontend-design/SKILL.md and other relevant local UI skills.

Use the frontend-design skill if available. Do not claim it ran unless its workflow was actually used.

Stack: React + Vite + JavaScript (.jsx), React Router, TanStack Query and CSS. No TypeScript. Tailwind is optional.

Implement:
1. Frontend package/config, Vite proxy and app bootstrap.
2. QueryClient and BrowserRouter.
3. Shared app layout/navigation.
4. Six exact routes:
   /, /rooms, /bookings, /bookings/new, /bookings/:id/edit, *.
5. Design tokens and responsive base styles based on Docs/DESIGN.md.
6. One API client wrapper that normalizes structured API errors and network failures.
7. Room API and dashboard API client functions.
8. Dashboard read page with four metrics, loading/error/retry states, 30–60 second polling.
9. Rooms page with capacity filter, active room cards, clear filter, Book action and empty/error/loading states.
10. Bookings read/list page with date/room filters, URL-synced query parameters, upcoming/ongoing list and loading/error/empty states.
11. Shared navigation and not-found recovery view.

Design adaptation rules:
- Warm canvas #f6f5f4; white cards; primary blue #0075de.
- Decorative colours are not CTA colours.
- Use Inter fallback, appropriate text hierarchy, subtle hairlines/shadows and spacious layout.
- Use product-appropriate components, not Notion pricing/marketing/cart components.
- Keep the interface functional and information-dense enough for booking tasks.
- Responsive layouts; keyboard-accessible navigation and controls; visible focus states; 44px touch target minimum.

Do not use fake/mock data as the final app. If API is not ready, isolate a temporary fixture only for visual scaffolding, label it clearly, and remove it before integration. Do not silently ship mock data.

Do not implement create/edit/cancel mutations in this stage. Do not introduce login, roles or admin navigation.

Run npm install only if needed and permitted by the user/project environment. Commit lockfile. Run lint (if configured), tests and production build. Report responsive and accessibility checks actually performed.

Append Memory and update tasks. STOP for frontend read-page review.
```

**Checkpoint 7:** Review the six routes, visual adaptation, API client, filters and read states.

---

# Prompt 8 — Frontend booking flows and full-stack integration

```text
Implement the remaining approved frontend booking flows and integrate the full stack.

Read Memory, workflow, design, API contract, backend OpenAPI docs, frontend tasks and actual code. Confirm the backend endpoints are available and contract-compatible before wiring mutations.

Implement:
1. Shared BookingForm for create and edit.
2. New booking page with optional room_id query parameter.
3. Edit page that fetches booking and only presents editable form if active and now < start_at; otherwise explain why it cannot be edited and provide Back to bookings.
4. Client-side usability validation matching backend rules, while treating backend as authoritative.
5. Create and edit mutations using exact API contract.
6. Cancel confirmation dialog on Bookings page; no separate cancel page.
7. Mutation pending lock to prevent double submission.
8. On 409/422/network failure, preserve entered form values and show structured error.
9. Never automatically retry write mutations.
10. On success, invalidate/refetch bookings, individual booking and dashboard queries as appropriate.
11. After create/edit/cancel, navigate and display success feedback as documented.
12. Keep filter state in URL so refresh and browser Back preserve it.
13. Distinguish unknown outcome after a connection loss during submission; guide the user to check Bookings before resubmitting.

Integration:
- Connect all six UI routes to real API responses.
- Verify Vite proxy or configured API base URL.
- Verify timestamps are sent/displayed in Asia/Kolkata, with explicit +05:30 serialization.
- Verify no dead buttons, fake links, placeholder handlers or unimplemented controls remain.
- Verify no authentication, role checks, room CRUD or unapproved feature was introduced.

Tests:
- Form required fields, trimmed strings, attendee strictness and capacity.
- Create success and all server validation/conflict errors.
- Edit prefill, state guards, conflict handling and preservation of original record.
- Cancel confirmation, keep-booking action and successful cancel.
- Double-click submit produces one mutation.
- Query invalidation and refreshed dashboard/list.
- URL filter persistence and browser navigation.
- Responsive layout and keyboard/focus operation.

Run frontend tests, backend tests, production build and end-to-end workflows where environment allows. Record tests not run or blocked.

Append Memory and update tasks. STOP for integrated application review.
```

**Checkpoint 8:** Review complete booking journeys from browser UI through FastAPI to PostgreSQL.

---

# Prompt 9 — End-to-end QA, hardening and release readiness

```text
Perform a release-readiness verification of the V1 application. Do not assume earlier test reports are current; rerun them against the current code.

Read Memory, approved specs, plan, API contract, data model, quickstart, task status and all relevant implementation files.

Use /speckit-analyze and relevant review/test skills only after reading their local instructions. Do not make scope-expanding changes.

Run and record:
1. Clean Docker Compose build and startup.
2. PostgreSQL healthcheck, Alembic upgrade and idempotent seed.
3. Backend unit/integration tests against real PostgreSQL.
4. Direct SQL exclusion-constraint test.
5. Ten parallel requests -> exactly one 201 and nine 409.
6. All API success and error contract tests.
7. Frontend test suite and production build.
8. End-to-end verification of all six routes.
9. Full create, list/filter, edit, cancel and dashboard workflows.
10. Timezone, minute-boundary and cross-midnight cases.
11. Responsive UI and keyboard/focus checks.
12. Error, loading, empty and retry states.
13. Secret/configuration scan: no committed .env or real credential.
14. Confirm no login/auth/roles/admin/room CRUD/future features.
15. Fresh-clone README setup target under 10 minutes where measurable.

When a test fails:
- Preserve the failure output.
- Find the root cause.
- Add/update a regression test.
- Fix only within approved scope.
- Rerun the failed test and relevant regression suite.
- If the fix requires architecture or product changes, stop and ask.

Do not report 100% coverage unless measured. Do not say the app is complete if required tests are blocked or failing.

Append a dated Memory entry with exact commands, pass/fail/not-run results, fixes, files changed and remaining issues. Update tasks with actual status.

Return a release checklist and STOP for user approval.
```

**Checkpoint 9:** Approve only with evidence. If critical tests are blocked, the release is not verified.

---

# Prompt 10 — README, final audit and handover

```text
Prepare the final V1 handover.

Read Memory, original documents, approved Spec Kit artifacts, current source, task list and latest test reports.

1. Compare each approved requirement to implementation and a passing test or documented manual verification.
2. Verify all six routes and eight API endpoints.
3. Verify database schema, migrations, constraints, seed and indexes.
4. Verify booking lifecycle, timezone and concurrency guarantees.
5. Verify no V1 authentication or roles were added.
6. Verify no unapproved Future features were implemented.
7. Review security, configuration, CORS, logging and error leakage.
8. Review UI against Docs/DESIGN.md and the workflow.
9. Run the relevant final tests again; record exact outputs.
10. Update README.md with prerequisites, .env setup, Docker Compose startup, migrations, seed, local development, API docs, tests, architecture, assumptions, limitations and troubleshooting.
11. Add screenshots/demo only if they are actually captured; do not fabricate.
12. Verify Graphify with its documented skill workflow. Report indexed/unindexed areas and stale relationships; Graphify is supplementary and cannot replace code/tests.
13. Preserve original PRD/TRD/workflow/roadmap/DESIGN. Do not overwrite them without approval.
14. Append a final Memory entry. Do not remove earlier entries.

Return a handover report:
- implemented features,
- requirement coverage,
- routes and APIs,
- database tables/migrations/constraints,
- test commands and results,
- setup/run instructions,
- known limitations,
- incomplete tasks,
- Graphify status,
- changed files.

Declare V1 complete only if all mandatory requirements are implemented and verified. Otherwise state exactly what remains and why. STOP.
```

---

# Prompt 11 — Resume a future Antigravity session

```text
Resume the Mirafra Meeting Room Booking System V1 from the current repository state.

Before changing anything:
1. Read Docs/Memory.md completely.
2. Read the PRD, TRD, workflow, roadmap, DESIGN.md, constitution and current Spec Kit artifacts.
3. Inspect Git status, current branch, recent commits and uncommitted diffs.
4. Inspect the actual implementation and tests. Do not trust Memory alone.
5. Read the local Graphify skill and inspect/update the graph only through its documented workflow.
6. Inspect tasks.md and identify completed, partially completed, blocked and unstarted tasks.
7. Rerun only the smallest relevant verification needed to validate the claimed current state.
8. Identify the last user-approved checkpoint and any decisions still pending.

Do not repeat completed work unnecessarily. Do not reset or overwrite changes. Do not alter approved scope, API, data model or architecture without approval.

Report:
- current verified stage,
- completed tasks with evidence,
- uncommitted work,
- failing/blocked tests,
- pending decisions,
- safest next task and why.

Wait for approval before implementation. Append a Memory entry after work is performed.
```

---

# Prompt 12 — Periodic Memory, task and Graphify audit

```text
Audit project continuity for Mirafra Meeting Room Booking System V1.

Read Memory, original project documents, constitution, Spec Kit artifacts, task list, actual source, Git history/status, test results and the local Graphify skill.

1. Compare each Memory entry with actual Git/files/command/test evidence.
2. Identify missing, inaccurate, stale, duplicated or contradictory records.
3. Never delete or rewrite history. Append corrections.
4. Verify task status against actual implementation and test results.
5. Verify requirement -> design -> task -> source file -> test traceability.
6. Verify Graphify coverage of requirements, routes, UI components, API endpoints, backend modules, DB entities and tests. Update only using the documented skill.
7. Identify untracked files, generated artifacts, secrets or accidental duplicate architecture.
8. Do not change product behaviour or refactor unrelated code.
9. Report the exact inconsistencies and recommend the next safe action.

Append an audit entry to Memory. Stop for approval before broader changes.
```

---

## Stage order and approval gates

| Order | Prompt | Output | Gate |
|---:|---|---|---|
| 1 | 0 | Verified baseline and continuity correction | Approve starting state |
| 2 | 1 | Requirements/architecture consistency report | Approve requirements |
| 3 | 2 | Final architecture and folder structure | Approve architecture |
| 4 | 3 | `tasks.md`, dependencies and agent ownership | Approve task plan |
| 5 | 4 | Runtime foundation, database, migration, seed and DB tests | Approve database |
| 6 | 5 | Backend foundation, health and rooms API | Approve backend base |
| 7 | 6 | Booking APIs, lifecycle, dashboard and concurrency tests | Approve backend |
| 8 | 7 | Frontend shell, design system and read pages | Approve read UI |
| 9 | 8 | Create/edit/cancel UI and full-stack integration | Approve integrated app |
| 10 | 9 | E2E, regression, security and release verification | Approve release |
| 11 | 10 | README and final handover | Accept V1 |
| As needed | 11 | Future-session recovery | Approve next task |
| Periodically | 12 | Memory/task/Graphify audit | Approve corrections |

**Parallelism rule:** Prompts 4–6 are backend/database work and should be sequential for the first implementation. Prompt 7 frontend scaffolding may run in parallel with backend work only after Prompt 3 ownership and API contracts are approved. Prompt 8 integration must wait until the required APIs are available. See `ANTIGRAVITY_MULTI_AGENT_RUNBOOK.md`.

---

## Final operating principles

- Never execute more than one stage prompt at a time in the primary coordinator conversation.
- Parallel agents must receive a narrow task, exact owned paths, frozen interfaces, and a clear handoff format.
- A reviewer must inspect the diff and run acceptance checks before a stage is accepted.
- Commit after each accepted stage. Do not commit secrets, generated cache noise or unreviewed agent work.
- Keep `Docs/Memory.md` append-only.
- Keep `specs/001-meeting-room-booking/tasks.md` synchronized with actual work.
- Keep API contract and data model changes coordinator-controlled.
- Treat Graphify as a navigation aid, not a substitute for source inspection, test evidence or human approval.
- If Antigravity or a model returns a capacity/503 error, treat it as service availability. Do not randomly alter dependencies or execution policies to work around it.
