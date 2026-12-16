# Data Model & Database Design: Meeting Room Booking System (V1)

**Feature:** `001-meeting-room-booking` | **Date:** 2026-12-16
**Source Authority:** `TRD § Database schema`, `PRD § Business rules, data and API`, User Decisions #3–#7

---

## 1. Entity-Relationship Overview

```text
rooms (1) ──────< bookings (0..N)
  id (PK)           id (PK)
  name (UNIQUE)     room_id (FK -> rooms.id ON DELETE RESTRICT)
  capacity          employee_name
  location          title
  is_active         attendees
                    start_at (TIMESTAMPTZ)
                    end_at (TIMESTAMPTZ)
                    status ('active' | 'cancelled')
                    created_at (TIMESTAMPTZ)
                    updated_at (TIMESTAMPTZ)
```

---

## 2. Authoritative PostgreSQL Schema

Managed via Alembic migrations under `backend/alembic/`. Extension `btree_gist` and exclusion constraint `no_room_overlap` are written explicitly in the migration (`TRD § Database schema`). Optional reference/init SQL may also be documented in `database/`.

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

CREATE INDEX ix_bookings_upcoming
  ON bookings (end_at)
  WHERE status = 'active';

CREATE INDEX ix_bookings_room_start
  ON bookings (room_id, start_at);
```

---

## 3. Field & Constraint Mapping

| Entity.Field | Type / Constraint | Enforced Where | Notes |
| --- | --- | --- | --- |
| `rooms.id` | `INTEGER IDENTITY PK` | PostgreSQL | Immutable surrogate ID |
| `rooms.name` | `VARCHAR(100) NOT NULL UNIQUE` | PostgreSQL + Seed | Unique key for idempotent seeding |
| `rooms.capacity` | `INTEGER CHECK (> 0)` | PostgreSQL | Upper bound checked against `bookings.attendees` in service |
| `rooms.location` | `VARCHAR(150) NOT NULL` | PostgreSQL | Display location |
| `rooms.is_active` | `BOOLEAN DEFAULT TRUE` | PostgreSQL + Service | Inactive rooms hidden from `/api/rooms` and rejected (`404`) on booking |
| `bookings.room_id` | `INTEGER FK ON DELETE RESTRICT` | PostgreSQL + Service | Must reference an active room on create/edit |
| `bookings.employee_name` | `VARCHAR(100)`, `btrim <> ''` | Pydantic + PostgreSQL | Trimmed before persistence; 1..100 chars |
| `bookings.title` | `VARCHAR(200)`, `btrim <> ''` | Pydantic + PostgreSQL | Trimmed before persistence; 1..200 chars |
| `bookings.attendees` | `INTEGER CHECK (> 0)` | Pydantic (`StrictInt`) + Service + PostgreSQL | Rejects `0`, negatives, floats (`2.0`), strings (`"5"`), and `> room.capacity` |
| `bookings.start_at` | `TIMESTAMPTZ` | Pydantic + Service + PostgreSQL | Must include tz offset; `start_at >= floor_to_minute(now)` in `Asia/Kolkata` |
| `bookings.end_at` | `TIMESTAMPTZ` | Pydantic + Service + PostgreSQL | `end_at > start_at`; same IST calendar date as `start_at` |
| `bookings.status` | `'active' \| 'cancelled'` | PostgreSQL + Service | Soft delete on cancel; `WHERE (status = 'active')` excludes cancelled rows from `no_room_overlap` |
| `bookings.created_at` | `TIMESTAMPTZ DEFAULT now()` | PostgreSQL | Server creation instant |
| `bookings.updated_at` | `TIMESTAMPTZ DEFAULT now()` | Application Service + PostgreSQL | Explicitly updated by service on edit and cancel |

---

## 4. Booking Lifecycle & State Machine

```text
[Create POST /api/bookings]
   │  (valid rules + active room + no gist overlap)
   ▼
status = 'active'
   ├── while now < start_at (Upcoming, not started):
   │     ├── PUT /api/bookings/{id}       ──► Row lock (FOR UPDATE), revalidate, update (200) or 409/422
   │     └── POST /api/bookings/{id}/cancel ──► Row lock (FOR UPDATE), status='cancelled' (200)
   ├── while start_at <= now < end_at (Ongoing):
   │     ├── PUT /api/bookings/{id}       ──► 409 INVALID_BOOKING_STATE
   │     └── POST /api/bookings/{id}/cancel ──► Row lock (FOR UPDATE), status='cancelled' (200)
   └── when now >= end_at (Completed):
         ├── PUT /api/bookings/{id}       ──► 409 INVALID_BOOKING_STATE
         └── POST /api/bookings/{id}/cancel ──► 409 INVALID_BOOKING_STATE

status = 'cancelled' (Terminal)
   ├── PUT /api/bookings/{id}       ──► 409 INVALID_BOOKING_STATE
   └── POST /api/bookings/{id}/cancel ──► 409 INVALID_BOOKING_STATE
```

---

## 5. Idempotent Seed Data (`backend/scripts/seed.py`)

Recommended default 6 office rooms (upserted/skipped via `ON CONFLICT (name) DO NOTHING`, safe to run repeatedly):

| Name | Capacity | Location | `is_active` |
| --- | --- | --- | --- |
| `Huddle Pod A` | 4 | Floor 1 - North Wing | `true` |
| `Focus Room B` | 4 | Floor 1 - South Wing | `true` |
| `Synergy Room` | 8 | Floor 2 - East Wing | `true` |
| `Sprint Lab` | 10 | Floor 2 - West Wing | `true` |
| `Boardroom` | 16 | Floor 3 - Executive Suite | `true` |
| `Townhall Annex` | 24 | Floor 3 - Central Atrium | `true` |
