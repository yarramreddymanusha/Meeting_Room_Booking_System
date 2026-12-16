from collections.abc import Generator
from datetime import datetime, timedelta
import os
from pathlib import Path

from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
import pytest
from sqlalchemy import Engine, create_engine, text
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import QueuePool

from app.core.clock import IST, floor_to_minute, get_clock, to_ist
from app.core.database import get_db
from app.main import app
from app.models import Booking, BookingAttendee, Employee, Room

BACKEND_DIR = Path(__file__).resolve().parents[1]


def get_test_database_url() -> str:
    """Return a validated real PostgreSQL URL from TEST_DATABASE_URL or DATABASE_URL."""
    url = os.getenv("TEST_DATABASE_URL") or os.getenv("DATABASE_URL")
    if not url:
        raise RuntimeError(
            "TEST_DATABASE_URL or DATABASE_URL must be set to a real PostgreSQL 16 database."
        )
    if url.startswith("sqlite") or "postgresql" not in url.split("://", 1)[0]:
        raise RuntimeError(f"Real PostgreSQL URL required (never SQLite); got {url!r}.")
    return url


class FrozenClock:
    """Deterministic IST clock for API and service testing."""

    def __init__(self, current: datetime) -> None:
        self._current = to_ist(current)

    def set(self, current: datetime) -> None:
        self._current = to_ist(current)

    def advance(self, **kwargs: float) -> datetime:
        self._current = self._current + timedelta(**kwargs)
        return self._current

    def now(self) -> datetime:
        return self._current

    def floor_to_minute(self, dt: datetime) -> datetime:
        return floor_to_minute(dt)


@pytest.fixture(scope="session")
def test_engine() -> Generator[Engine, None, None]:
    """Run Alembic migrations once per test session and provide a QueuePool engine."""
    url = get_test_database_url()
    alembic_cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    alembic_cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    alembic_cfg.set_main_option("sqlalchemy.url", url)
    command.upgrade(alembic_cfg, "head")

    engine = create_engine(
        url,
        poolclass=QueuePool,
        pool_size=15,
        max_overflow=15,
        pool_pre_ping=True,
        future=True,
    )
    try:
        yield engine
    finally:
        engine.dispose()


@pytest.fixture()
def session_factory(test_engine: Engine) -> sessionmaker[Session]:
    """Truncate tables before each test and return an independent Session factory."""
    with test_engine.begin() as conn:
        conn.execute(
            text("TRUNCATE TABLE booking_attendees, bookings, employees, rooms RESTART IDENTITY CASCADE")
        )
    return sessionmaker(
        bind=test_engine,
        autocommit=False,
        autoflush=False,
        expire_on_commit=False,
    )


@pytest.fixture()
def db_session(session_factory: sessionmaker[Session]) -> Generator[Session, None, None]:
    """Yield a clean SQLAlchemy Session for direct DB setup and assertions."""
    session = session_factory()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture()
def frozen_clock() -> FrozenClock:
    """Provide a deterministic IST clock with non-zero seconds for boundary checks."""
    return FrozenClock(datetime(2026, 12, 16, 9, 0, 30, tzinfo=IST))


@pytest.fixture()
def client(
    session_factory: sessionmaker[Session],
    frozen_clock: FrozenClock,
) -> Generator[TestClient, None, None]:
    """Yield a FastAPI TestClient wired to real PostgreSQL and the frozen IST clock."""

    def override_get_db() -> Generator[Session, None, None]:
        db = session_factory()
        try:
            yield db
        except Exception:
            db.rollback()
            raise
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_clock] = lambda: frozen_clock
    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.clear()


def create_room(
    db: Session,
    *,
    name: str = "Synergy Room",
    capacity: int = 8,
    location: str = "Floor 2 - East Wing",
    is_active: bool = True,
) -> Room:
    """Insert and commit a Room row for test setup."""
    room = Room(
        name=name,
        capacity=capacity,
        location=location,
        is_active=is_active,
    )
    db.add(room)
    db.commit()
    db.refresh(room)
    return room


def create_employee(
    db: Session,
    *,
    name: str = "Asha Rao",
    department: str = "Engineering",
    is_active: bool = True,
) -> Employee:
    """Insert and commit an Employee row for test setup."""
    employee = Employee(
        name=name,
        department=department,
        is_active=is_active,
    )
    db.add(employee)
    db.commit()
    db.refresh(employee)
    return employee


def create_booking_row(
    db: Session,
    *,
    room_id: int,
    start_at: datetime,
    end_at: datetime,
    employee_name: str = "Asha",
    title: str = "Sprint planning",
    attendees: int = 4,
    attendee_names: list[str] | None = None,
    status: str = "active",
) -> Booking:
    """Insert and commit a Booking row (and optional BookingAttendee rows) directly."""
    ist_start = to_ist(start_at)
    ist_end = to_ist(end_at)
    booking = Booking(
        room_id=room_id,
        employee_name=employee_name,
        title=title,
        attendees=attendees,
        start_at=ist_start,
        end_at=ist_end,
        status=status,
    )
    db.add(booking)
    db.flush()
    for raw_name in attendee_names or []:
        normalized = " ".join(raw_name.split())
        if normalized:
            db.add(
                BookingAttendee(
                    booking_id=booking.id,
                    attendee_name=normalized,
                    attendee_key=normalized.casefold(),
                    start_at=ist_start,
                    end_at=ist_end,
                    status=status,
                )
            )
    db.commit()
    db.refresh(booking)
    return booking
