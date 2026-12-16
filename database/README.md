# Database Design & Operations (PostgreSQL 16)

## Authoritative Migration Tool

**Alembic in `backend/alembic/` is the authoritative schema migration tool** for the Mirafra Meeting Room Booking System (V1).

- `database/init/01_extensions.sql` is an optional PostgreSQL container initialization script that ensures `btree_gist` exists when a fresh database volume is created.
- There is no competing schema migration runner inside `database/`. All table, constraint, and index definitions are governed by `backend/alembic/versions/` and mirrored in `backend/app/models/`.

---

## Engine & Required Extension

- **Database Engine:** PostgreSQL 16 (`postgres:16-alpine`)
- **Required Extension:** `btree_gist`
  - Required for the `no_room_overlap` GiST exclusion constraint (`EXCLUDE USING gist (room_id WITH =, tstzrange(start_at, end_at, '[)') WITH &&) WHERE (status = 'active')`).
- **Timestamps & Time Zone:** All booking timestamps (`start_at`, `end_at`, `created_at`, `updated_at`) are stored as `TIMESTAMPTZ`. Business calendar-day checks (`ck_bookings_same_ist_date`) evaluate timestamps in `Asia/Kolkata`.

---

## Schema Summary (2 Tables)

1. **`rooms`**:
   - `id`: `INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY`
   - `name`: `VARCHAR(100) NOT NULL UNIQUE`
   - `capacity`: `INTEGER NOT NULL CHECK (capacity > 0)`
   - `location`: `VARCHAR(150) NOT NULL`
   - `is_active`: `BOOLEAN NOT NULL DEFAULT TRUE`
2. **`bookings`**:
   - `id`: `INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY`
   - `room_id`: `INTEGER NOT NULL REFERENCES rooms(id) ON DELETE RESTRICT`
   - `employee_name`: `VARCHAR(100) NOT NULL CHECK (btrim(employee_name) <> '')`
   - `title`: `VARCHAR(200) NOT NULL CHECK (btrim(title) <> '')`
   - `attendees`: `INTEGER NOT NULL CHECK (attendees > 0)`
   - `start_at`, `end_at`: `TIMESTAMPTZ NOT NULL` with `CHECK (end_at > start_at)` and same `Asia/Kolkata` calendar date check
   - `status`: `VARCHAR(10) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled'))`
   - `created_at`, `updated_at`: `TIMESTAMPTZ NOT NULL DEFAULT now()`
   - Exclusion constraint: `no_room_overlap` (`WHERE (status = 'active')`)
   - Indexes: `ix_bookings_upcoming` (`end_at WHERE status = 'active'`), `ix_bookings_room_start` (`room_id, start_at`)

---

## Migration & Seeding Commands

Run all commands from `backend/` with `DATABASE_URL` configured:

```bash
# Apply all migrations
alembic upgrade head

# Check current revision
alembic current

# Roll back initial migration
alembic downgrade base

# Run idempotent 6-room seed (safe to run multiple times)
python -m scripts.seed
```

---

## Backup & Restore Notes

- **Logical backup (custom format):**
  ```bash
  pg_dump -Fc --no-owner --no-privileges "$DATABASE_URL" -f meeting_rooms.dump
  ```
- **Restore into a clean PostgreSQL 16 database:**
  Ensure the target database exists and the `btree_gist` extension is permitted for the restoring role (or pre-created by a superuser):
  ```bash
  psql "$TARGET_DATABASE_URL" -c "CREATE EXTENSION IF NOT EXISTS btree_gist;"
  pg_restore --no-owner --no-privileges -d "$TARGET_DATABASE_URL" meeting_rooms.dump
  ```
