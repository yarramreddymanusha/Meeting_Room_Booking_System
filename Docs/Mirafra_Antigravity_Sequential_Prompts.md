# Mirafra — Meeting Room Booking System
## Sequential Antigravity Execution Prompts

**Purpose:** Use these prompts one at a time in Google Antigravity. Do not paste the entire document as one master prompt. After each stage, inspect the results, answer questions, and approve the next stage.

**Project root:** `Mirafra/`

```text
Mirafra/
├── backend/
├── database/
├── Docs/
│   ├── Application Workflow Meeting Room Booking (V1).md
│   ├── Implementation Roadmap Meeting Room Booking (V1).md
│   ├── Memory.md
│   ├── PRD Meeting Room Booking System (V1).md
│   └── TRD Meeting Room Booking System (V1).md
└── frontend/
```

The `backend/`, `frontend/`, and `database/` folders are currently empty. Build the application from scratch, using the existing documents as the primary requirements source.

---

# Permanent rules — apply to EVERY prompt and every session

These rules apply throughout the project, regardless of which numbered prompt is being executed.

1. **Read project memory first.** Before doing work, read `Docs/Memory.md` and the relevant project documentation so you understand previous decisions, changes, and unfinished work.
2. **Record every meaningful change in `Docs/Memory.md`.** Whenever you change, add, remove, or configure code, documentation, dependencies, database objects, environment templates, architecture, tests, or project structure, append a dated entry to `Docs/Memory.md`.
3. Each memory entry must include:
   - Date and stage/prompt number.
   - What was changed.
   - Why it was changed.
   - Exact files/folders affected.
   - Important implementation or design decisions.
   - Commands run and their outcomes, where relevant.
   - Tests/checks performed and their results.
   - Known issues, risks, and pending work.
   - Any user approval or unresolved question.
4. **Never erase project history.** Append new entries. Do not replace, rewrite, or delete earlier memory entries. If an earlier entry is wrong, append a correction that refers to it.
5. If no files were changed, record the analysis outcome and explicitly state that no implementation files were modified.
6. Keep `Memory.md` factual. Do not claim a task, test, skill, or feature succeeded unless you verified it.
7. **Use the Graphify skill.** At the beginning, inspect the installed skill directory and identify the exact Graphify skill name and its instructions. The user expects the Graphify skill to be used. If it is installed, read and follow its `SKILL.md`; use it to represent and maintain relationships between requirements, user roles, pages, workflows, APIs, backend modules, database entities, tests, and implementation tasks. Update the graph after significant changes and validate that it reflects the current project. If it is not installed or its exact name differs from `/graphifyy`, report the actual name or absence; do not pretend it ran. Ask the user whether to install it or continue without it if it is essential to the next stage.
8. **Use relevant installed Antigravity skills.** Verify skill availability before invoking. Use the Spec Kit skills at the appropriate stages:
   - `/speckit-constitution`
   - `/speckit-specify`
   - `/speckit-clarify`
   - `/speckit-plan`
   - `/speckit-tasks`
   - `/speckit-analyze`
   - `/speckit-implement`
   Also use relevant skills such as `/frontend-design`, `/karpathy-guidelines`, `/unslop`, `/ponytail-audit`, `/ponytail-review`, `/caveman-explore`, and `/caveman-evidence-review` where they genuinely apply. Read each skill's instructions before using it. Do not claim skill execution merely because its name appears in a prompt.
9. **Do not guess or silently change requirements.** If documents conflict, identify the exact conflict and ask the user. If a missing detail affects architecture, security, data integrity, permissions, or business rules, ask before deciding.
10. Do not overwrite or delete existing user files without checking and obtaining approval where appropriate. Do not create duplicate structures or unnecessary files.
11. Work incrementally. Complete only the current stage. Report what was done, what was not done, test results, and what approval or input is needed next.
12. Never mark incomplete work as complete. Never report tests as passing unless they were actually run and passed.
13. Do not expose secrets. Use environment variables and safe example files such as `.env.example`; never commit real credentials.
14. Preserve traceability: requirements → design → tasks → implementation → tests. Use Graphify to maintain relationships where its capabilities support this.
15. At the end of every stage, update `Docs/Memory.md` before reporting completion.

---

# Prompt 0 — Inspect the workspace and prepare to start

Copy and submit this prompt first.

```text
We are starting the Mirafra Meeting Room Booking System project.

For this stage, do not write application code and do not install or upgrade project dependencies.

1. Inspect the complete project root and confirm the current folder structure.
2. Confirm whether `backend/`, `frontend/`, and `database/` are empty. Do not assume they are empty; inspect them.
3. List the files in `Docs/` and read all five existing Markdown documents completely:
   - Application Workflow Meeting Room Booking (V1).md
   - Implementation Roadmap Meeting Room Booking (V1).md
   - Memory.md
   - PRD Meeting Room Booking System (V1).md
   - TRD Meeting Room Booking System (V1).md
4. Inspect the installed Antigravity skills under the configured global skills directory. Verify the actual names and read the instructions for the relevant skills.
5. Specifically locate the Graphify skill. The expected command may be `/graphifyy`, but verify the actual installed name and its SKILL.md. Do not assume the name or availability.
6. Verify the relevant Spec Kit skills are installed and usable. Report any missing skills or setup problems.
7. Use the Graphify skill to create or refresh a project knowledge graph only if its instructions support doing so at this discovery stage. Do not invent graph commands.
8. Summarize the project purpose, documented user roles, pages, workflows, business rules, technology stack, database expectations, and implementation order. Base the summary on the actual documents.
9. Identify contradictions, missing requirements, and decisions that need my input.
10. Do not modify the existing specifications or generate code.

Before finishing, append a dated discovery entry to `Docs/Memory.md`. Record the files inspected, skills actually verified, Graphify status, findings, and the fact that no application code was changed.

Stop after presenting the discovery report and your clarification questions. Wait for my response.
```

**Review checkpoint:** Check that Antigravity actually read the five documents, correctly identified the project and skill availability, and did not generate code.

---

# Prompt 1 — Resolve requirements and clarify ambiguities

Run this only after reviewing Prompt 0's report and answering its questions.

```text
Continue the Mirafra Meeting Room Booking System project.

First read `Docs/Memory.md` and the five original project documents. Review the previous discovery report and my answers. Do not ask me again for information already available.

Use `/speckit-specify` and `/speckit-clarify`, following their actual installed instructions.

1. Convert the documented requirements into a structured, traceable requirements specification.
2. Identify functional and non-functional requirements.
3. Identify user roles, permissions, application pages, navigation paths, user journeys, booking lifecycle, validations, and error scenarios.
4. Identify requirements that are explicit, requirements that are unclear, and requirements that are missing. Keep these categories separate.
5. Resolve each contradiction using my answers. If a contradiction remains, ask me instead of choosing silently.
6. Map each requirement to its source document and, where possible, its section or heading.
7. Use the Graphify skill to represent relationships between requirements, roles, pages, workflows, and business rules. Follow the skill's real instructions and verify the graph update.
8. Do not invent additional product features or business rules.
9. Do not implement application code.

Create or update the appropriate Spec Kit specification artifacts without modifying the original PRD, TRD, workflow, or roadmap unless I explicitly approve such edits.

Append a dated entry to `Docs/Memory.md` describing the specification work, decisions, files changed, Graphify update, and remaining questions.

Present the specification summary and ask any remaining critical questions. Stop and wait for my approval.
```

**Review checkpoint:** Confirm that the requirements match the original documents and your answers.

---

# Prompt 2 — Establish engineering constitution and technical architecture

Run after the requirements are clarified and approved.

```text
Continue the Mirafra Meeting Room Booking System project.

First read `Docs/Memory.md`, the approved specification, the original PRD, TRD, workflow, and roadmap. Review the current Graphify knowledge graph.

Use `/speckit-constitution` and `/speckit-plan`. Read and follow their installed instructions.

Prepare the technical architecture for the complete application.

Cover:
1. Frontend architecture and routing.
2. Backend architecture and module boundaries.
3. Database architecture, entities, relationships, and integrity rules.
4. Authentication, authorization, roles, and permissions.
5. API design and frontend/backend communication.
6. Validation and error-handling strategy.
7. Security and configuration.
8. Logging and observability.
9. Testing strategy.
10. Local development and deployment approach.
11. Folder structure for `frontend/`, `backend/`, and `database/`.
12. External integrations and dependencies, if documented.

Follow the technology choices in the approved TRD. If a technology or architectural decision is not specified, present a recommendation with its reason and ask me to approve it before treating it as final.

Pay special attention to booking conflicts, concurrent requests, transaction boundaries, and database-level integrity. Design these according to the approved business rules; do not assume unapproved booking policies.

Use Graphify to map architecture relationships: requirements, pages, frontend components, backend modules, APIs, database entities, and tests. Update and verify the graph.

Create or update the Spec Kit constitution and plan artifacts. Do not implement the application yet.

Append a dated entry to `Docs/Memory.md` with architecture decisions, alternatives considered, approvals, files changed, Graphify updates, and pending questions.

Present the architecture and folder structure for review. Stop and wait for my approval before implementation.
```

**Review checkpoint:** Approve the stack, architecture, folder structure, and database design before code is generated.

---

# Prompt 3 — Create implementation tasks and verify consistency

Run after approving the architecture.

```text
Continue the Mirafra Meeting Room Booking System project.

First read `Docs/Memory.md`, the approved requirements, constitution, and architecture plan. Review the Graphify graph.

Use `/speckit-tasks` and `/speckit-analyze`, following their installed instructions.

1. Break the approved architecture and requirements into small, ordered, independently verifiable implementation tasks.
2. Organize tasks into database, backend, frontend, integration, testing, security, and documentation work.
3. Identify task dependencies and prerequisites.
4. Map every task to the requirements it satisfies.
5. Define acceptance criteria for each task.
6. Identify tasks that require my approval or external setup.
7. Check for missing requirements, unimplemented requirements, conflicting decisions, inconsistent API contracts, and database design gaps.
8. Use Graphify to connect tasks to requirements, components, APIs, database entities, and tests.
9. Report any inconsistency and ask me before changing approved requirements or architecture.

Do not start implementation in this stage.

Create or update the task list and analysis artifacts. Append a dated entry to `Docs/Memory.md` with the task breakdown, analysis findings, files changed, Graphify update, and pending decisions.

Present the implementation sequence and wait for my approval.
```

**Review checkpoint:** Confirm that the task list is complete and ordered correctly.

---

# Prompt 4 — Implement the database

Run after approving the task breakdown and database design.

```text
Continue the Mirafra Meeting Room Booking System project.

First read `Docs/Memory.md`, the approved requirements, constitution, architecture, task list, and database design. Review the Graphify graph.

Use `/speckit-implement` for the approved database tasks. Follow relevant engineering and review skills.

Implement only the database tasks approved for this stage.

Requirements:
1. Create the required database schema.
2. Create tables, primary keys, foreign keys, relationships, constraints, and indexes according to the approved design.
3. Create version-controlled migration scripts.
4. Add seed data only where required and clearly distinguish development data from production data.
5. Document database setup and migration commands.
6. Protect referential integrity.
7. Implement approved booking-integrity protections at the database level where appropriate.
8. Consider PostgreSQL transactions, locking, and exclusion constraints only as supported by the approved design.
9. Do not add unapproved tables, fields, or business rules.
10. Do not store secrets in source control.

Run the relevant database checks and tests. Report the exact commands and outcomes. Do not claim success if the database service is unavailable or a test was not run.

Update Graphify with the implemented schema and relationships, then verify it.

Append a dated entry to `Docs/Memory.md` listing every changed file, schema/migration changes, commands, test results, decisions, and remaining work.

At the end, report completed and pending database tasks. Stop before moving to backend implementation unless I approve the next stage.
```

**Review checkpoint:** Review schema, migrations, constraints, and test results.

---

# Prompt 5 — Implement the backend

Run after approving the database implementation.

```text
Continue the Mirafra Meeting Room Booking System project.

First read `Docs/Memory.md`, the approved requirements, architecture, task list, database schema, and existing implementation. Review the Graphify graph.

Use `/speckit-implement` and relevant installed engineering, audit, and review skills.

Implement only the approved backend tasks.

Follow the approved TRD and architecture. Implement the required modules and APIs, which may include configuration, database access, authentication, authorization, users, rooms, availability, bookings, administration, validation, error handling, logging, and API documentation—but only where those features are required by the approved specification.

Engineering requirements:
1. Maintain clear module boundaries and separation of concerns.
2. Validate all incoming data on the server.
3. Enforce authorization on protected operations.
4. Use appropriate HTTP status codes and consistent error responses.
5. Use transactions for operations that require atomicity.
6. Prevent conflicting bookings under concurrent requests using the approved database and transaction design.
7. Never rely only on frontend validation for business rules.
8. Use environment variables for configuration and secrets.
9. Provide a safe `.env.example` without real credentials.
10. Do not add fake endpoints, placeholder business logic, or unapproved features.

Write and run unit and integration tests for the implemented backend tasks. Include negative and concurrency-related cases where applicable. Report tests that could not be run and why.

Update Graphify to reflect actual backend modules, APIs, data dependencies, and tests. Verify the graph.

Append a dated entry to `Docs/Memory.md` listing changed files, implemented endpoints, important decisions, commands, test results, known issues, and pending tasks.

Report the status and stop before frontend implementation unless I approve the next stage.
```

**Review checkpoint:** Verify API contracts, authentication, authorization, database integration, and test results.

---

# Prompt 6 — Implement the frontend

Run after approving the backend implementation and API contracts.

```text
Continue the Mirafra Meeting Room Booking System project.

First read `Docs/Memory.md`, the approved application workflow, requirements, architecture, frontend task list, and backend API documentation. Review the Graphify graph.

Use `/frontend-design` and `/speckit-implement`. Also use relevant clean-code and UI review skills.

Implement only the approved frontend tasks.

Requirements:
1. Follow the documented application pages and user journeys.
2. Implement the approved page routes and navigation relationships.
3. Use a consistent, accessible, responsive design system.
4. Build reusable components where appropriate.
5. Connect forms, buttons, filters, and navigation to real functionality.
6. Integrate with the actual backend APIs and approved contracts.
7. Implement loading, empty, success, and error states.
8. Apply role-aware navigation and visibility, while remembering that backend authorization is the real security boundary.
9. Validate forms on the client for usability, while retaining server-side validation.
10. Do not use mock data as the final implementation.
11. Do not leave decorative buttons, dead links, or non-functional controls.
12. Do not introduce unapproved pages or features.

Run frontend checks and tests. Verify page routing, navigation, form behaviour, API interactions, and responsive layouts. Clearly report anything not tested.

Update Graphify with pages, routes, components, API connections, and relevant tests. Verify the graph.

Append a dated entry to `Docs/Memory.md` listing changed files, implemented pages, API connections, commands, test results, design decisions, and pending work.

Report completion status and stop before full integration testing unless I approve the next stage.
```

**Review checkpoint:** Walk through the pages and verify that each action is connected to real functionality.

---

# Prompt 7 — Integrate and test the complete application

Run after approving frontend, backend, and database implementation.

```text
Continue the Mirafra Meeting Room Booking System project.

First read `Docs/Memory.md`, the approved specifications, implementation plan, API contracts, database design, and current code. Review the Graphify graph.

Use `/speckit-implement`, `/speckit-analyze`, and relevant testing/review skills.

Now verify the complete frontend → backend → database integration.

Test:
1. Application startup and configuration.
2. Database connectivity and migrations.
3. Authentication and session handling.
4. Authorization and role restrictions.
5. Room listing and availability.
6. Booking creation.
7. Booking updates, if approved.
8. Booking cancellation, if approved.
9. Booking history and other documented workflows.
10. Invalid inputs and error responses.
11. Conflicting and concurrent booking attempts.
12. Data consistency after successful and failed operations.
13. Frontend loading, empty, success, and error states.
14. Complete end-to-end user journeys.

Use automated tests where possible and manual checks where necessary. Record the exact test commands and results.

When a test fails:
- Find the root cause.
- Fix it without changing approved requirements.
- Add or update a regression test.
- Rerun the relevant tests.
- Record any unresolved issue.

Do not hide failures or describe untested functionality as working.

Update Graphify to represent the verified implementation and test relationships. Validate the graph against the current codebase.

Append a dated entry to `Docs/Memory.md` with integration results, failures, fixes, changed files, test evidence, and remaining issues.

Present a verification report. Do not declare the application complete while required tests or features remain incomplete.
```

**Review checkpoint:** Review the end-to-end results and unresolved issues.

---

# Prompt 8 — Final audit, documentation, and handover

Run after the integration results have been reviewed.

```text
Perform the final quality audit of the Mirafra Meeting Room Booking System.

First read `Docs/Memory.md`, all original project documents, approved Spec Kit artifacts, implementation status, test reports, and the current Graphify graph.

Use relevant installed skills, including `/speckit-analyze`, `/ponytail-audit`, `/ponytail-review`, `/unslop`, and `/caveman-evidence-review` where their instructions apply.

1. Compare the implementation against every approved functional and non-functional requirement.
2. Verify all documented pages, navigation paths, and user workflows.
3. Verify backend APIs and authorization.
4. Verify database schema, relationships, constraints, and migrations.
5. Review security, configuration, error handling, and logging.
6. Review code quality and unnecessary complexity.
7. Run the relevant test suites and record actual results.
8. Identify incomplete features, known limitations, and technical debt.
9. Fix issues that are within the approved scope. Ask before making changes that alter requirements or architecture.
10. Verify Graphify reflects the current project and has no important stale or missing relationships.

Update project documentation with:
- Setup instructions.
- Environment configuration instructions.
- Database and migration instructions.
- Frontend and backend run commands.
- API documentation location.
- Test commands and results.
- Current architecture and folder structure.
- Known limitations and future work.

Do not overwrite original specifications without my approval.

Append a final dated audit entry to `Docs/Memory.md`. Preserve all previous entries.

Provide a final handover report with:
- Implemented features.
- Requirement coverage.
- Pages and workflows verified.
- APIs implemented.
- Database objects and migrations.
- Tests run and their results.
- Setup and run instructions.
- Known issues and incomplete work.
- Graphify verification status.
- Files changed during the final audit.

Only call the project complete if the evidence supports that conclusion. Otherwise state exactly what remains.
```

---

# Prompt 9 — Resume work in a future session

Use this whenever you reopen the project in a new Antigravity conversation.

```text
Resume the Mirafra Meeting Room Booking System project from its current state.

Before doing anything:
1. Read `Docs/Memory.md` completely.
2. Read the original PRD, TRD, application workflow, and implementation roadmap.
3. Inspect the current project structure and actual file contents.
4. Review the latest Spec Kit artifacts and implementation task status.
5. Verify the installed Graphify skill and read its instructions.
6. Refresh or inspect the Graphify knowledge graph using the documented skill workflow.
7. Identify the last completed stage, the last approved decisions, unfinished tasks, known issues, and the next safe task.

Do not repeat completed work unnecessarily.
Do not assume the previous session finished successfully just because Memory.md says a task was started. Verify the actual files and tests.
Do not overwrite existing implementation.
Do not change approved architecture or requirements without asking me.

Tell me:
- Where the project currently stands.
- What was completed and verified.
- What remains.
- What you recommend doing next.

Then wait for my approval before continuing implementation.

For every change made in this session, append a dated entry to `Docs/Memory.md` with the changed files, reason, decisions, tests, and remaining work.
```

---

# Prompt 10 — Audit project memory and Graphify consistency

Use periodically, especially after several implementation stages.

```text
Audit project continuity for the Mirafra Meeting Room Booking System.

Read `Docs/Memory.md`, the original project documents, current implementation, Spec Kit artifacts, and Graphify skill instructions.

1. Verify that Memory.md records all meaningful changes made so far.
2. Compare memory entries with the actual files and repository state.
3. Identify missing, inaccurate, duplicated, or outdated records.
4. Do not delete historical entries. Append corrections or clarifications.
5. Verify that Graphify represents the current requirements, pages, workflows, APIs, backend modules, database entities, tests, and task relationships.
6. Identify stale or missing graph relationships and update them using the actual Graphify skill workflow.
7. Check that requirements can be traced to implementation and tests.
8. Report inconsistencies between documentation, memory, graph, and code.
9. Do not make unrelated code changes.

Append an audit entry to `Docs/Memory.md` recording the audit, corrections, graph updates, and unresolved issues.

Present the audit report and wait for approval before making any broader changes.
```

---

# Recommended execution order

| Order | Prompt | Main output | Approval needed |
|---:|---|---|---|
| 1 | Prompt 0 | Workspace and documentation discovery | Yes |
| 2 | Prompt 1 | Clarified requirements | Yes |
| 3 | Prompt 2 | Constitution and architecture | Yes |
| 4 | Prompt 3 | Implementation tasks and consistency analysis | Yes |
| 5 | Prompt 4 | Database implementation | Yes |
| 6 | Prompt 5 | Backend implementation | Yes |
| 7 | Prompt 6 | Frontend implementation | Yes |
| 8 | Prompt 7 | Integration and test report | Yes |
| 9 | Prompt 8 | Final audit and handover | Yes |
| As needed | Prompt 9 | Safe session resumption | Yes |
| Periodically | Prompt 10 | Memory and graph audit | Yes |

## Important operating instructions

- Run **one prompt at a time**.
- Read Antigravity's output and inspect the files it changed before moving on.
- Answer its clarification questions before approving the next stage.
- Keep this file in `Docs/` so it remains part of the project instructions.
- `Docs/Memory.md` is the append-only project history and must be updated after every stage.
- The Graphify knowledge graph complements the written documentation; it does not replace `Memory.md`, the PRD, TRD, workflow, or implementation roadmap.
- If Antigravity encounters a Gemini/API 503 capacity error, treat it as a service availability issue. Do not randomly change Python, `uv`, Spec Kit, or project dependencies to work around an unrelated model-capacity failure. Retry when the service is available and verify the actual command outcome.
