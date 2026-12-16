"""Self-contained PostgreSQL database constraint and seed verification tests."""

from datetime import datetime, timedelta, timezone
import os
from pathlib import Path
import sys
from typing import Iterator

from alembic import command
from alembic.config import Config
import pytest
from sqlalchemy import Engine, create_engine, text
from sqlalchemy.exc import IntegrityError

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from scripts.seed import SEED_ROOMS, seed_rooms  # noqa: E402

IST = timezone(timedelta(hours=5, minutes=30))


def _get_test_database_url() -> str:
    """Return a real PostgreSQL connection URL from TEST_DATABASE_URL or DATABASE_URL."""
    url = os.getenv("TEST_DATABASE_URL") or os.getenv("DATABASE_URL")
    if not url:
        raise RuntimeError(
            "TEST_DATABASE_URL or DATABASE_URL must be set to a real PostgreSQL 16 database."
        )
    if url.startswith("sqlite") or "postgresql" not in url.split("://", 1)[0]:
        raise RuntimeError(
            f"Real PostgreSQL URL required (never SQLite); got {url!r}."
        )
    return url


@pytest.fixture(scope="module")
def pg_url() -> str:
    """Provide validated PostgreSQL URL for the test module."""
    return _get_test_database_url()


@pytest.fixture(scope="module")
def pg_engine(pg_url: str) -> Iterator[Engine]:
    """Run Alembic migrations against real PostgreSQL and yield an engine."""
    alembic_cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    alembic_cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    alembic_cfg.set_main_option("sqlalchemy.url", pg_url)
    command.upgrade(alembic_cfg, "head")

    engine = create_engine(pg_url)
    try:
        yield engine
    finally:
        engine.dispose()


@pytest.fixture()
def clean_db(pg_engine: Engine) -> Iterator[Engine]:
    """Truncate rooms and bookings before each test for isolation."""
    with pg_engine.begin() as conn:
        conn.execute(
            text("TRUNCATE TABLE booking_attendees, bookings, employees, rooms RESTART IDENTITY CASCADE")
        )
    yield pg_engine


def _create_room(
    engine: Engine,
    *,
    name: str = "Test Room",
    capacity: int = 8,
    location: str = "Floor 1",
    is_active: bool = True,
) -> int:
    """Insert a room via SQL and return its generated ID."""
    with engine.begin() as conn:
        room_id = conn.execute(
            text(
                """
                INSERT INTO rooms (name, capacity, location, is_active)
                VALUES (:name, :capacity, :location, :is_active)
                RETURNING id
                """
            ),
            {
                "name": name,
                "capacity": capacity,
                "location": location,
                "is_active": is_active,
            },
        ).scalar_one()
    return int(room_id)


def _insert_booking(
    engine: Engine,
    *,
    room_id: int,
    start_at: datetime,
    end_at: datetime,
    employee_name: str = "Asha Rao",
    title: str = "Architecture Review",
    attendees: int = 4,
    status: str = "active",
) -> int:
    """Insert a booking row via raw SQL and return its generated ID."""
    with engine.begin() as conn:
        booking_id = conn.execute(
            text(
                """
                INSERT INTO bookings (
                    room_id, employee_name, title, attendees, start_at, end_at, status
                )
                VALUES (
                    :room_id, :employee_name, :title, :attendees, :start_at, :end_at, :status
                )
                RETURNING id
                """
            ),
            {
                "room_id": room_id,
                "employee_name": employee_name,
                "title": title,
                "attendees": attendees,
                "start_at": start_at,
                "end_at": end_at,
                "status": status,
            },
        ).scalar_one()
    return int(booking_id)


def _pgcode(exc: IntegrityError) -> str | None:
    """Extract PostgreSQL SQLSTATE / pgcode from SQLAlchemy IntegrityError."""
    orig = exc.orig
    return getattr(orig, "pgcode", None) or getattr(orig, "sqlstate", None)


def test_btree_gist_extension_exists(clean_db: Engine) -> None:
    """Verify btree_gist extension is installed in PostgreSQL."""
    with clean_db.connect() as conn:
        count = conn.execute(
            text("SELECT count(*) FROM pg_extension WHERE extname = 'btree_gist'")
        ).scalar_one()
    assert count == 1


def test_no_room_overlap_constraint_exists(clean_db: Engine) -> None:
    """Verify no_room_overlap exclusion constraint exists on bookings."""
    with clean_db.connect() as conn:
        row = conn.execute(
            text(
                """
                SELECT conname, contype
                FROM pg_constraint
                WHERE conrelid = 'bookings'::regclass
                  AND conname = 'no_room_overlap'
                """
            )
        ).first()
    assert row is not None
    assert row.conname == "no_room_overlap"
    assert row.contype == "x"


def test_booking_indexes_exist(clean_db: Engine) -> None:
    """Verify ix_bookings_upcoming and ix_bookings_room_start exist."""
    with clean_db.connect() as conn:
        rows = conn.execute(
            text(
                """
                SELECT indexname, indexdef
                FROM pg_indexes
                WHERE tablename = 'bookings'
                  AND indexname IN ('ix_bookings_upcoming', 'ix_bookings_room_start')
                """
            )
        ).fetchall()
    indexes = {row.indexname: row.indexdef for row in rows}
    assert "ix_bookings_upcoming" in indexes
    assert "ix_bookings_room_start" in indexes
    assert "active" in indexes["ix_bookings_upcoming"]


def test_overlapping_active_insert_raises_23p01(clean_db: Engine) -> None:
    """Overlapping active booking in the same room fails with SQLSTATE 23P01."""
    room_id = _create_room(clean_db)
    _insert_booking(
        clean_db,
        room_id=room_id,
        start_at=datetime(2026, 12, 20, 10, 0, tzinfo=IST),
        end_at=datetime(2026, 12, 20, 11, 0, tzinfo=IST),
    )

    with pytest.raises(IntegrityError) as exc_info:
        _insert_booking(
            clean_db,
            room_id=room_id,
            start_at=datetime(2026, 12, 20, 10, 30, tzinfo=IST),
            end_at=datetime(2026, 12, 20, 11, 30, tzinfo=IST),
            employee_name="Vikram Sen",
            title="Overlap Attempt",
        )

    assert _pgcode(exc_info.value) == "23P01"


def test_adjacent_slots_both_succeed(clean_db: Engine) -> None:
    """Back-to-back [10:00, 11:00) and [11:00, 12:00) slots both succeed."""
    room_id = _create_room(clean_db)
    first_id = _insert_booking(
        clean_db,
        room_id=room_id,
        start_at=datetime(2026, 12, 20, 10, 0, tzinfo=IST),
        end_at=datetime(2026, 12, 20, 11, 0, tzinfo=IST),
    )
    second_id = _insert_booking(
        clean_db,
        room_id=room_id,
        start_at=datetime(2026, 12, 20, 11, 0, tzinfo=IST),
        end_at=datetime(2026, 12, 20, 12, 0, tzinfo=IST),
        title="Next Slot",
    )

    assert first_id != second_id
    with clean_db.connect() as conn:
        count = conn.execute(text("SELECT count(*) FROM bookings")).scalar_one()
    assert count == 2


def test_cancelled_booking_does_not_block_active_slot(clean_db: Engine) -> None:
    """A cancelled booking must not block an active booking in the same slot."""
    room_id = _create_room(clean_db)
    _insert_booking(
        clean_db,
        room_id=room_id,
        start_at=datetime(2026, 12, 20, 14, 0, tzinfo=IST),
        end_at=datetime(2026, 12, 20, 15, 0, tzinfo=IST),
        status="cancelled",
    )
    active_id = _insert_booking(
        clean_db,
        room_id=room_id,
        start_at=datetime(2026, 12, 20, 14, 0, tzinfo=IST),
        end_at=datetime(2026, 12, 20, 15, 0, tzinfo=IST),
        status="active",
    )
    assert active_id > 0


def test_cross_midnight_ist_insert_fails_check(clean_db: Engine) -> None:
    """Bookings spanning midnight in Asia/Kolkata violate the date CHECK constraint."""
    room_id = _create_room(clean_db)

    with pytest.raises(IntegrityError):
        _insert_booking(
            clean_db,
            room_id=room_id,
            start_at=datetime(2026, 12, 20, 23, 30, tzinfo=IST),
            end_at=datetime(2026, 12, 21, 0, 30, tzinfo=IST),
        )


def test_blank_trimmed_employee_name_and_title_fail_check(clean_db: Engine) -> None:
    """Spaces-only employee_name or title violates PostgreSQL btrim CHECK constraints."""
    room_id = _create_room(clean_db)

    with pytest.raises(IntegrityError):
        _insert_booking(
            clean_db,
            room_id=room_id,
            employee_name="   ",
            start_at=datetime(2026, 12, 20, 9, 0, tzinfo=IST),
            end_at=datetime(2026, 12, 20, 10, 0, tzinfo=IST),
        )

    with pytest.raises(IntegrityError):
        _insert_booking(
            clean_db,
            room_id=room_id,
            title="   ",
            start_at=datetime(2026, 12, 20, 9, 0, tzinfo=IST),
            end_at=datetime(2026, 12, 20, 10, 0, tzinfo=IST),
        )


def test_room_capacity_and_end_after_start_check_constraints(clean_db: Engine) -> None:
    """Non-positive room capacity and end_at <= start_at violate CHECK constraints."""
    with pytest.raises(IntegrityError):
        _create_room(clean_db, name="Zero Capacity Room", capacity=0)

    room_id = _create_room(clean_db, name="Valid Room", capacity=4)
    same_time = datetime(2026, 12, 20, 10, 0, tzinfo=IST)
    with pytest.raises(IntegrityError):
        _insert_booking(
            clean_db,
            room_id=room_id,
            start_at=same_time,
            end_at=same_time,
        )


def test_delete_room_with_bookings_fails_restrict(clean_db: Engine) -> None:
    """Deleting a room that has bookings fails due to ON DELETE RESTRICT."""
    room_id = _create_room(clean_db)
    _insert_booking(
        clean_db,
        room_id=room_id,
        start_at=datetime(2026, 12, 20, 15, 0, tzinfo=IST),
        end_at=datetime(2026, 12, 20, 16, 0, tzinfo=IST),
    )

    with pytest.raises(IntegrityError):
        with clean_db.begin() as conn:
            conn.execute(text("DELETE FROM rooms WHERE id = :room_id"), {"room_id": room_id})


def test_seed_is_idempotent(clean_db: Engine, pg_url: str) -> None:
    """Running seed_rooms twice inserts exactly the 6 default rooms once."""
    first_inserted = seed_rooms(pg_url)
    second_inserted = seed_rooms(pg_url)

    assert first_inserted == len(SEED_ROOMS)
    assert second_inserted == 0

    with clean_db.connect() as conn:
        rows = conn.execute(
            text("SELECT name, capacity, location, is_active FROM rooms ORDER BY id")
        ).fetchall()

    assert len(rows) == 6
    assert [row.name for row in rows] == [room["name"] for room in SEED_ROOMS]
    assert all(row.is_active is True for row in rows)
