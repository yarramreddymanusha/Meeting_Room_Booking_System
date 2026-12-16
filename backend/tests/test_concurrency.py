from concurrent.futures import ThreadPoolExecutor
import threading

from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session, sessionmaker

from app.core.clock import get_clock
from app.core.database import get_db
from app.main import app
from app.models import Booking
from tests.conftest import FrozenClock, create_room


def test_ten_parallel_booking_requests_allow_only_one_winner(
    session_factory: sessionmaker[Session],
    db_session: Session,
    frozen_clock: FrozenClock,
) -> None:
    """10 barrier-synchronized threads hit POST /api/bookings with independent DB sessions."""
    room = create_room(db_session, name="Synergy Room", capacity=8)

    def override_get_db():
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

    barrier = threading.Barrier(10)

    def submit_booking(worker_idx: int) -> tuple[int, dict[str, object]]:
        payload = {
            "room_id": room.id,
            "employee_name": f"Employee {worker_idx}",
            "title": f"Concurrent Meeting {worker_idx}",
            "attendees": 4,
            "start_at": "2026-12-17T10:00:00+05:30",
            "end_at": "2026-12-17T11:00:00+05:30",
        }
        with TestClient(app) as local_client:
            barrier.wait(timeout=10)
            response = local_client.post("/api/bookings", json=payload)
            return response.status_code, response.json()

    try:
        with ThreadPoolExecutor(max_workers=10) as executor:
            results = list(executor.map(submit_booking, range(10)))
    finally:
        app.dependency_overrides.clear()

    statuses = [status_code for status_code, _body in results]
    assert statuses.count(201) == 1
    assert statuses.count(409) == 9

    for status_code, body in results:
        if status_code == 409:
            assert body["error"]["code"] == "BOOKING_CONFLICT"

    active_count = db_session.execute(
        select(func.count(Booking.id)).where(
            Booking.room_id == room.id,
            Booking.status == "active",
        )
    ).scalar_one()
    assert active_count == 1
