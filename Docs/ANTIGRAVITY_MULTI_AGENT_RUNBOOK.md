# Mirafra Meeting Room Booking System — Antigravity Multi-Agent Runbook

**Purpose:** A practical multi-agent operating model for implementing the V1 project from its supplied documentation-only baseline.

This runbook supplements `Mirafra_Antigravity_Sequential_Prompts_REVISED.md`. The sequential prompts remain the source of truth for stage gates; this file defines agent responsibilities and coordination.

---

## 1. Recommended team

Use one coordinator and three specialist agents. Do not create a large team before the work justifies it.

| Role | Responsibility | May edit | Must not independently edit |
|---|---|---|---|
| Coordinator / Architect | Requirements, decisions, API/data contracts, task assignment, integration, approvals, Memory | `Docs/Memory.md`, `specs/001-meeting-room-booking/tasks.md`, shared root config, integration docs | Specialist-owned implementation files while that specialist is active |
| Database Engineer | PostgreSQL schema, Alembic, seed, DB integrity tests | `backend/alembic/**`, `backend/app/models/**` (coordinate with backend), `backend/scripts/**`, `backend/tests/test_db_constraints.py`, `database/**` | API contract, frontend, shared Compose config without coordinator approval |
| Backend Engineer | FastAPI config, schemas, services, routers, backend tests | `backend/app/core/**`, `backend/app/schemas/**`, `backend/app/services/**`, `backend/app/routers/**`, `backend/app/main.py`, assigned backend tests | Alembic migrations, ORM model files while DB agent owns them, API contract |
| Frontend Engineer | React/Vite app, CSS, routes, API client, UI tests | `frontend/**` | Backend, database, API contract, root Compose/env files |
| QA / Reviewer (can be coordinator) | Independent verification, regression/E2E, review reports | Test-only changes when assigned; QA reports | Unilateral product/architecture decisions |

**Start with 3 specialist agents maximum.** A separate QA agent is optional and should be introduced only when the test workload is large enough. The coordinator is not a fourth implementation agent.

### Why this structure

- The database and backend share ORM models and transaction behaviour; they need an explicit handoff.
- Frontend can scaffold independently once routes and API schemas are frozen.
- API contracts, data model and root integration files are shared high-risk interfaces. They need one decision owner.
- This project is a small modular monolith. More agents would increase merge conflicts and coordination overhead without proportionate benefit.

---

## 2. Frozen interfaces before parallel work

The coordinator must approve these contracts before assigning independent implementation tasks:

### Database contract

- Exactly two tables: `rooms`, `bookings`.
- `rooms.id` is referenced by `bookings.room_id`.
- `status` values: `active`, `cancelled`.
- Timestamps are timezone-aware `TIMESTAMPTZ`.
- `no_room_overlap` exclusion constraint uses `[start_at, end_at)` and applies only to active bookings.
- Alembic is authoritative for schema evolution.
- ORM model definitions and migration SQL must agree.

### Backend API contract

Use `specs/001-meeting-room-booking/contracts/api-contract.md` as the canonical endpoint contract. The eight endpoints are:

1. `GET /api/health`
2. `GET /api/rooms?min_capacity=`
3. `GET /api/bookings?date=&room_id=`
4. `GET /api/bookings/{id}`
5. `POST /api/bookings`
6. `PUT /api/bookings/{id}`
7. `POST /api/bookings/{id}/cancel`
8. `GET /api/dashboard`

No auth, users, roles, admin, room CRUD or availability endpoint.

### Frontend route contract

The six routes are fixed:

- `/`
- `/rooms`
- `/bookings`
- `/bookings/new`
- `/bookings/:id/edit`
- `*`

Create and edit share `BookingForm`; cancel is a dialog within Bookings.

### Error contract

All errors use:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Please correct the highlighted fields.",
    "fields": {}
  }
}
```

Codes: `VALIDATION_ERROR`, `NOT_FOUND`, `BOOKING_CONFLICT`, `INVALID_BOOKING_STATE`, `SERVICE_UNAVAILABLE`.

### UI design contract

`Docs/DESIGN.md` is mandatory input for frontend. Coordinator approves the translation into product-specific UI components before frontend polish.

---

## 3. File ownership and collision prevention

Use these ownership boundaries. If the actual approved architecture changes, update this table before agents start.

```text
Docs/
  Memory.md                                  Coordinator
specs/001-meeting-room-booking/
  tasks.md                                   Coordinator
  contracts/api-contract.md                 Coordinator (frozen)
  data-model.md                              Coordinator (frozen)
backend/
  alembic/**                                 Database Engineer
  scripts/**                                 Database Engineer
  app/models/**                              Database Engineer creates; Backend consumes
  app/core/**                                Backend Engineer
  app/schemas/**                             Backend Engineer
  app/services/**                            Backend Engineer
  app/routers/**                             Backend Engineer
  app/main.py                                Backend Engineer
  tests/test_db_constraints.py              Database Engineer
  tests/test_rooms_health.py                Backend Engineer
  tests/test_booking_rules.py                Backend Engineer
  tests/test_concurrency.py                  Backend Engineer (with DB support)
  tests/test_booking_mgmt.py                 Backend Engineer
frontend/**                                  Frontend Engineer
docker-compose.yml                           Coordinator (or one explicitly assigned owner)
.env.example                                 Coordinator
.gitignore                                   Coordinator
README.md                                    Coordinator; agents may submit proposed sections
```

Rules:

1. Never assign two agents the same file simultaneously.
2. A specialist may propose a contract change but must not directly edit the frozen contract.
3. If a shared file must change, agent submits a patch/proposal to coordinator.
4. Do not have two agents create separate `Booking` ORM models, database schemas, API clients or error types.
5. Do not let agents run destructive Git operations.
6. Avoid concurrent `git add`, commit, rebase or branch switching in a shared working tree.

---

## 4. Dependency and parallelization plan

```text
Baseline + requirements approval
            |
Architecture + API/data contracts frozen
            |
Task plan + ownership approval
            |
     +------+---------------------+
     |                            |
Database implementation     Frontend scaffolding
     |                       (only shell/design/read UI)
Database tests                    |
     |                            |
Backend foundation + read APIs   |
     |                            |
Booking services + API tests     |
     |                            |
     +-------------+--------------+
                   |
        Frontend API integration
        + create/edit/cancel flows
                   |
          Full-stack integration
                   |
       E2E + concurrency + release
```

### Safe parallel tasks

After Prompt 3 approval:

- Database Engineer: schema, Alembic migration, seed and DB constraint tests.
- Frontend Engineer: Vite bootstrap, app shell, CSS tokens, navigation and static route scaffolding.
- Coordinator: prepare root README outline, Compose design and environment-variable list; do not change agent-owned files.

After API contract and response schemas are frozen:

- Frontend can implement read-page components against the canonical API contract.
- Backend can implement health and rooms endpoints.
- Frontend must not invent a second contract or ship fake data as final implementation.

### Tasks that must remain sequential

- Migration must exist before backend integration tests depend on the schema.
- Database models and migration must be reconciled before booking services.
- Booking services and API tests must pass before frontend write-flow integration.
- Full-stack integration must wait for actual APIs.
- Release QA must test the integrated commit, not agents' separate local assumptions.

---

## 5. Antigravity agent setup and assignment workflow

Antigravity UI and agent controls may differ by version. Use the currently available agent/manager controls in the installed application; do not assume a specific menu label or feature if it is absent.

### Coordinator workflow

1. Open the project root as the Antigravity workspace.
2. Start with the sequential prompt for the current stage.
3. Read the agent's report and inspect the diff.
4. Before parallel work, approve `tasks.md`, ownership table and API/data contracts.
5. Create specialist agent tasks using the templates below.
6. Give each agent only its task, owned paths, relevant source files and acceptance criteria.
7. Require each agent to report exact files changed, commands run, tests passed/failed/not run, assumptions and blockers.
8. Review the changes and run integration checks yourself.
9. Accept/reject the work before moving the task status.
10. Append Memory and commit the accepted stage.

### Specialist assignment template

Copy this structure into each agent's task:

```text
ROLE:
[Database Engineer / Backend Engineer / Frontend Engineer]

PROJECT:
Mirafra Meeting Room Booking System V1.

AUTHORITATIVE INPUTS:
- Docs/Memory.md
- [relevant PRD/TRD/workflow/design sections]
- .specify/memory/constitution.md
- specs/001-meeting-room-booking/[relevant artifacts]
- approved task IDs: [IDs]

SCOPE:
[One clearly bounded deliverable.]

OWNED FILES:
[List exact paths/patterns.]

READ-ONLY FILES:
[List contracts/specs/other agent files that must not be edited.]

FROZEN INTERFACES:
[API/schema/routes/types/error shape.]

ACCEPTANCE CRITERIA:
[Observable conditions and exact tests.]

RULES:
- Do not implement outside the assigned task IDs.
- Do not change requirements, API contract or data model.
- Do not edit another agent's owned files.
- Do not add authentication, roles, admin, room CRUD or future features.
- Do not use mock data as final implementation.
- Do not run destructive Git commands.
- Record tests accurately; mark NOT RUN/BLOCKED when applicable.
- If a contract conflict appears, stop and report it instead of guessing.

HANDOFF:
1. Summary of implementation.
2. Exact files created/modified.
3. Commands run and outcomes.
4. Tests passed/failed/not run and evidence.
5. Decisions/assumptions.
6. Known defects and blockers.
7. Follow-up tasks.
8. Explicit confirmation that no out-of-scope files were edited.
```

---

## 6. Agent-specific instructions

### Agent A — Database Engineer

**Owned scope:** PostgreSQL schema, Alembic migration, seed, database constraints and DB integrity tests.

**Must deliver:**

- Migration creates `btree_gist`, `rooms`, `bookings`, checks, indexes and exclusion constraint.
- `backend/scripts/seed.py` inserts the six documented rooms idempotently.
- Tests verify overlap rejection, back-to-back acceptance, cross-midnight rejection, FK/checks and seed idempotency.
- Schema matches `specs/001-meeting-room-booking/data-model.md`.
- No separate SQL migration process under `database/`.

**Must not:**

- Implement FastAPI routers/services.
- Change API contract.
- Add users, roles, audit tables or other entities.
- Modify Docker Compose without coordinator assignment.

**Handoff:** ORM model names, column types, constraint names, migration revision, seed command, DB URL expectations and test evidence.

### Agent B — Backend Engineer

**Owned scope:** FastAPI app, schemas, services, routers and backend tests.

**Must deliver:**

- Clear Routers -> Services -> Models/Queries separation.
- Injectable Asia/Kolkata clock.
- Unified error envelope.
- Exactly eight documented endpoints.
- Correct validation, transactions, row locking and SQLSTATE 23P01 mapping.
- Real PostgreSQL tests, including independent-session concurrency test.

**Must not:**

- Change migrations/models while Database Engineer owns them.
- Add auth, users, roles, admin, room CRUD or unapproved endpoints.
- Implement availability with check-then-insert as a substitute for the exclusion constraint.
- Use SQLite for integrity/concurrency tests.

**Handoff:** OpenAPI route list, request/response schemas, error mapping, run/test commands and test evidence.

### Agent C — Frontend Engineer

**Owned scope:** all `frontend/**` files.

**Must deliver:**

- JavaScript React/Vite only (`.jsx`, `.js`, no TypeScript).
- Six routes and shared navigation.
- Design translation from `Docs/DESIGN.md`.
- TanStack Query server state and URL-synced filters.
- API client using canonical contracts.
- Loading, empty, success and error states.
- Real create/edit/cancel integration and double-submit protection.
- Accessible, responsive controls.

**Must not:**

- Change API contract or backend files.
- Add login/role-aware UI.
- Leave dead controls or final mock data.
- Add unrelated Notion marketing components.

**Handoff:** routes/screens implemented, API calls wired, build/test commands, screenshots only if actually captured, responsive/accessibility checks.

---

## 7. Shared integration protocol

Before merging an agent's work:

1. Check `git status --short` and `git diff --stat`.
2. Inspect the full diff, especially shared config and dependency files.
3. Confirm changed paths are within that agent's ownership.
4. Run that agent's targeted tests.
5. Check imports and naming against the frozen interface.
6. Run the combined relevant test suite.
7. Update task status only after evidence is reviewed.
8. Append Memory with the actual merge/acceptance result.
9. Commit the accepted unit of work.

### API/backend/frontend handshake

Backend agent publishes:
- route/method,
- request schema,
- success response schema,
- status codes,
- error envelope,
- timezone semantics.

Frontend agent consumes that contract without reinterpretation. If OpenAPI differs from `api-contract.md`, coordinator stops integration and resolves the discrepancy before merging.

### Database/backend handshake

Database agent publishes:
- migration revision,
- table/column names and types,
- constraint/index names,
- relationship behaviour,
- seed command,
- test DB requirements.

Backend agent imports the existing ORM models and does not duplicate schema declarations.

### Frontend/design handshake

Frontend agent publishes:
- token mapping from `DESIGN.md`,
- component inventory,
- route/screen inventory,
- responsive breakpoints,
- accessibility checks.

Coordinator verifies the adaptation remains a booking application, not a Notion marketing-site clone.

---

## 8. Required test and release matrix

| Layer | Mandatory verification |
|---|---|
| Database | Alembic clean upgrade; btree_gist; exclusion constraint; direct overlap insert rejected; adjacent slots accepted; cross-midnight CHECK; seed twice |
| Backend base | Health 200/503; rooms filter; inactive rooms hidden; consistent error envelope; CORS |
| Booking API | Required fields, strict attendees, capacity, active room, timezone, past minute, end order, same-day rule |
| Concurrency | 10 independent simultaneous requests for same slot -> 1×201 and 9×409 |
| Lifecycle | Edit upcoming only; cancel upcoming/ongoing; reject edit ongoing/completed/cancelled; reject cancel completed/already cancelled |
| Dashboard | Total active rooms; today's non-cancelled bookings including finished; occupied now; available now |
| Frontend | Six routes; URL filters; form retention on error; pending lock; no mutation retry; query invalidation; cancel confirmation |
| E2E | Create -> list -> filter -> edit -> cancel; conflict; server unavailable; unknown submit outcome |
| Release | Docker Compose clean build; README fresh setup; no secrets; no unapproved features |

**Important:** a concurrency test that shares one SQLAlchemy session or one connection among all threads is not valid evidence of independent concurrent transactions. Use separate sessions/connections and coordinate simultaneous requests.

---

## 9. Git and branch strategy

For a shared workspace, keep Git operations coordinator-owned.

Recommended approach:

- Start from the agreed working branch (currently the archive shows `main` and `vikshith-work` at the same initial commit).
- Create a feature branch for the implementation only after checking the live repository state.
- Commit accepted stages in small units:
  1. `chore: add project runtime and database foundation`
  2. `feat(db): add booking schema and integrity constraints`
  3. `feat(api): add rooms and health endpoints`
  4. `feat(api): implement booking lifecycle and dashboard`
  5. `feat(ui): add dashboard rooms and bookings views`
  6. `feat(ui): integrate booking create edit and cancel flows`
  7. `test: add full-stack and concurrency verification`
  8. `docs: add setup and project handover`
- Do not assume these commits already exist.
- Do not let agents commit concurrently in one shared working tree.
- Do not force-push or rewrite shared history without explicit approval.

If Antigravity's agent model uses separate worktrees/branches, use them only if the installed version supports them and the coordinator can inspect and merge each change. Do not invent support for worktree features.

---

## 10. Stop conditions

An agent must stop and report instead of guessing when:

- A requirement conflicts with an approved spec or constitution.
- A task requires changing API/data contracts.
- The migration cannot create `btree_gist`.
- PostgreSQL is unavailable for required DB tests.
- A skill workflow is blocked by a real prerequisite or execution-policy issue.
- The current branch contains unexpected user changes.
- An agent needs to edit a file owned by another agent.
- A dependency/version decision would materially alter the approved stack.
- A test fails for an unexplained reason.
- A request would add auth, roles, admin, room CRUD or future scope.

The coordinator decides whether to ask the user, reassign the task or mark it blocked.

---

## 11. Coordinator's per-stage acceptance checklist

- [ ] Correct stage prompt and task IDs were used.
- [ ] Agent read the relevant source documents.
- [ ] Actual files changed match assigned ownership.
- [ ] No unapproved API/data/architecture change.
- [ ] No authentication, roles or future scope added.
- [ ] Tests were run and results captured.
- [ ] `NOT RUN` and `BLOCKED` items are explicit.
- [ ] Graphify status is evidence-based.
- [ ] Memory entry is appended, not rewritten.
- [ ] `tasks.md` reflects verified status.
- [ ] Diff reviewed and stage committed only after approval.
