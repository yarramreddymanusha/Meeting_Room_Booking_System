from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
import threading

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from app.core.clock import IST
from app.core.errors import InvalidBookingStateError
from app.models import Booking
from app.schemas.booking import BookingUpdate
from app.services.bookings import cancel_booking, update_booking
from tests.conftest import FrozenClock, create_booking_row, create_room


def test_list_bookings_filters_ist_dates_and_hides_finished_and_cancelled(
    client: TestClient,
    db_session: Session,
    frozen_clock: FrozenClock,
) -> None:
    room1 = create_room(db_session, name="Room 1", capacity=6)
    room2 = create_room(db_session, name="Room 2", capacity=8)
    frozen_clock.set(datetime(2026, 12, 16, 10, 0, 0, tzinfo=IST))

    # Finished today (hidden)
    create_booking_row(
        db_session,
        room_id=room1.id,
        title="Finished",
        start_at=datetime(2026, 12, 16, 8, 0, tzinfo=IST),
        end_at=datetime(2026, 12, 16, 9, 30, tzinfo=IST),
    )
    # Ongoing today (visible)
    ongoing = create_booking_row(
        db_session,
        room_id=room1.id,
        title="Ongoing",
        start_at=datetime(2026, 12, 16, 9, 30, tzinfo=IST),
        end_at=datetime(2026, 12, 16, 10, 30, tzinfo=IST),
    )
    # Late evening today (22:00 IST == 16:30 UTC; tests IST date boundary)
    late = create_booking_row(
        db_session,
        room_id=room2.id,
        title="Late Evening",
        start_at=datetime(2026, 12, 16, 22, 0, tzinfo=IST),
        end_at=datetime(2026, 12, 16, 23, 0, tzinfo=IST),
    )
    # Cancelled today (hidden)
    create_booking_row(
        db_session,
        room_id=room1.id,
        title="Cancelled",
        start_at=datetime(2026, 12, 16, 14, 0, tzinfo=IST),
        end_at=datetime(2026, 12, 16, 15, 0, tzinfo=IST),
        status="cancelled",
    )
    # Early tomorrow (01:00 IST == 19:30 UTC previous day)
    tomorrow = create_booking_row(
        db_session,
        room_id=room1.id,
        title="Tomorrow Early",
        start_at=datetime(2026, 12, 17, 1, 0, tzinfo=IST),
        end_at=datetime(2026, 12, 17, 2, 0, tzinfo=IST),
    )

    all_upcoming = client.get("/api/bookings?date=&room_id=")
    assert all_upcoming.status_code == 200
    assert [b["id"] for b in all_upcoming.json()] == [ongoing.id, late.id, tomorrow.id]

    today_only = client.get("/api/bookings?date=2026-12-16")
    assert today_only.status_code == 200
    assert [b["id"] for b in today_only.json()] == [ongoing.id, late.id]

    tomorrow_only = client.get("/api/bookings?date=2026-12-17")
    assert tomorrow_only.status_code == 200
    assert [b["id"] for b in tomorrow_only.json()] == [tomorrow.id]

    by_room = client.get(f"/api/bookings?room_id={room2.id}")
    assert by_room.status_code == 200
    assert [b["id"] for b in by_room.json()] == [late.id]

    nonexistent_room = client.get("/api/bookings?room_id=99999")
    assert nonexistent_room.status_code == 200
    assert nonexistent_room.json() == []

    bad_date = client.get("/api/bookings?date=16-12-2026")
    assert bad_date.status_code == 422
    assert "date" in bad_date.json()["error"]["fields"]


def test_get_booking_by_id_200_and_404(
    client: TestClient,
    db_session: Session,
) -> None:
    room = create_room(db_session)
    booking = create_booking_row(
        db_session,
        room_id=room.id,
        start_at=datetime(2026, 12, 16, 11, 0, tzinfo=IST),
        end_at=datetime(2026, 12, 16, 12, 0, tzinfo=IST),
    )

    ok = client.get(f"/api/bookings/{booking.id}")
    assert ok.status_code == 200
    assert ok.json()["id"] == booking.id

    missing = client.get("/api/bookings/99999")
    assert missing.status_code == 404
    assert missing.json()["error"]["code"] == "NOT_FOUND"


def test_update_booking_keeps_own_slot_and_preserves_original_on_conflict(
    client: TestClient,
    db_session: Session,
    frozen_clock: FrozenClock,
) -> None:
    room = create_room(db_session, capacity=8)
    frozen_clock.set(datetime(2026, 12, 16, 9, 0, 0, tzinfo=IST))

    b1 = create_booking_row(
        db_session,
        room_id=room.id,
        title="Original Title",
        attendees=3,
        start_at=datetime(2026, 12, 16, 10, 0, tzinfo=IST),
        end_at=datetime(2026, 12, 16, 11, 0, tzinfo=IST),
    )
    create_booking_row(
        db_session,
        room_id=room.id,
        title="Second Slot",
        start_at=datetime(2026, 12, 16, 12, 0, tzinfo=IST),
        end_at=datetime(2026, 12, 16, 13, 0, tzinfo=IST),
    )

    # Edit keeping overlapping part of own slot succeeds
    updated = client.put(
        f"/api/bookings/{b1.id}",
        json={
            "room_id": room.id,
            "employee_name": "Asha",
            "title": "Updated Title",
            "attendees": 5,
            "start_at": "2026-12-16T10:15:00+05:30",
            "end_at": "2026-12-16T11:30:00+05:30",
        },
    )
    assert updated.status_code == 200
    assert updated.json()["title"] == "Updated Title"
    assert updated.json()["attendees"] == 5

    # Edit into Second Slot fails 409 and preserves Updated Title
    conflict = client.put(
        f"/api/bookings/{b1.id}",
        json={
            "room_id": room.id,
            "employee_name": "Asha",
            "title": "Should Not Persist",
            "attendees": 2,
            "start_at": "2026-12-16T12:15:00+05:30",
            "end_at": "2026-12-16T12:45:00+05:30",
        },
    )
    assert conflict.status_code == 409
    assert conflict.json()["error"]["code"] == "BOOKING_CONFLICT"

    db_session.expire_all()
    persisted = db_session.execute(select(Booking).where(Booking.id == b1.id)).scalar_one()
    assert persisted.title == "Updated Title"
    assert persisted.attendees == 5


def test_update_and_cancel_lifecycle_state_guards(
    client: TestClient,
    db_session: Session,
    frozen_clock: FrozenClock,
) -> None:
    room = create_room(db_session, capacity=8)
    ongoing = create_booking_row(
        db_session,
        room_id=room.id,
        start_at=datetime(2026, 12, 16, 10, 0, tzinfo=IST),
        end_at=datetime(2026, 12, 16, 11, 0, tzinfo=IST),
    )
    completed = create_booking_row(
        db_session,
        room_id=room.id,
        start_at=datetime(2026, 12, 16, 8, 0, tzinfo=IST),
        end_at=datetime(2026, 12, 16, 9, 0, tzinfo=IST),
    )

    frozen_clock.set(datetime(2026, 12, 16, 10, 15, 0, tzinfo=IST))

    # Edit ongoing -> 409 INVALID_BOOKING_STATE
    edit_ongoing = client.put(
        f"/api/bookings/{ongoing.id}",
        json={
            "room_id": room.id,
            "employee_name": "Asha",
            "title": "Too Late",
            "attendees": 2,
            "start_at": "2026-12-16T10:30:00+05:30",
            "end_at": "2026-12-16T11:30:00+05:30",
        },
    )
    assert edit_ongoing.status_code == 409
    assert edit_ongoing.json()["error"]["code"] == "INVALID_BOOKING_STATE"

    # Cancel ongoing -> 200 and frees slot
    cancel_ongoing = client.post(f"/api/bookings/{ongoing.id}/cancel")
    assert cancel_ongoing.status_code == 200
    assert cancel_ongoing.json()["status"] == "cancelled"

    rebook = client.post(
        "/api/bookings",
        json={
            "room_id": room.id,
            "employee_name": "Vikram",
            "title": "Rebooked Slot",
            "attendees": 3,
            "start_at": "2026-12-16T10:15:00+05:30",
            "end_at": "2026-12-16T11:00:00+05:30",
        },
    )
    assert rebook.status_code == 201

    # Cancel already cancelled or completed -> 409 INVALID_BOOKING_STATE
    for blocked_id in [ongoing.id, completed.id]:
        res = client.post(f"/api/bookings/{blocked_id}/cancel")
        assert res.status_code == 409
        assert res.json()["error"]["code"] == "INVALID_BOOKING_STATE"

        edit_res = client.put(
            f"/api/bookings/{blocked_id}",
            json={
                "room_id": room.id,
                "employee_name": "Asha",
                "title": "Edit Blocked",
                "attendees": 2,
                "start_at": "2026-12-16T12:00:00+05:30",
                "end_at": "2026-12-16T13:00:00+05:30",
            },
        )
        assert edit_res.status_code == 409
        assert edit_res.json()["error"]["code"] == "INVALID_BOOKING_STATE"


def test_for_update_lock_serializes_concurrent_cancel_after_update(
    session_factory: sessionmaker[Session],
    db_session: Session,
    frozen_clock: FrozenClock,
) -> None:
    """Verify SELECT ... FOR UPDATE serializes concurrent state mutations cleanly."""
    room = create_room(db_session, capacity=8)
    frozen_clock.set(datetime(2026, 12, 16, 9, 0, 0, tzinfo=IST))
    booking = create_booking_row(
        db_session,
        room_id=room.id,
        start_at=datetime(2026, 12, 16, 14, 0, tzinfo=IST),
        end_at=datetime(2026, 12, 16, 15, 0, tzinfo=IST),
    )

    locked_event = threading.Event()
    second_started = threading.Event()

    def session1_lock_and_cancel() -> None:
        s1 = session_factory()
        try:
            row = s1.execute(
                select(Booking).where(Booking.id == booking.id).with_for_update()
            ).scalar_one()
            locked_event.set()
            second_started.wait(timeout=5)
            row.status = "cancelled"
            row.updated_at = frozen_clock.now()
            s1.commit()
        finally:
            s1.close()

    def session2_attempt_cancel() -> str:
        locked_event.wait(timeout=5)
        s2 = session_factory()
        try:
            second_started.set()
            cancel_booking(s2, booking.id, frozen_clock)
            return "cancelled"
        except InvalidBookingStateError:
            return "invalid_state"
        finally:
            s2.close()

    with ThreadPoolExecutor(max_workers=2) as executor:
        f1 = executor.submit(session1_lock_and_cancel)
        f2 = executor.submit(session2_attempt_cancel)
        f1.result()
        outcome = f2.result()

    assert outcome == "invalid_state"


def test_for_update_lock_serializes_concurrent_edit_vs_cancel(
    session_factory: sessionmaker[Session],
    db_session: Session,
    frozen_clock: FrozenClock,
) -> None:
    """Verify FOR UPDATE serializes concurrent edit against cancel and keeps cancelled row intact."""
    room = create_room(db_session, capacity=8)
    frozen_clock.set(datetime(2026, 12, 16, 9, 0, 0, tzinfo=IST))
    booking = create_booking_row(
        db_session,
        room_id=room.id,
        title="Original Meeting",
        start_at=datetime(2026, 12, 16, 14, 0, tzinfo=IST),
        end_at=datetime(2026, 12, 16, 15, 0, tzinfo=IST),
    )

    locked_event = threading.Event()
    edit_started = threading.Event()

    def session1_lock_and_cancel() -> None:
        s1 = session_factory()
        try:
            row = s1.execute(
                select(Booking).where(Booking.id == booking.id).with_for_update()
            ).scalar_one()
            locked_event.set()
            edit_started.wait(timeout=5)
            row.status = "cancelled"
            row.updated_at = frozen_clock.now()
            s1.commit()
        finally:
            s1.close()

    def session2_attempt_edit() -> str:
        locked_event.wait(timeout=5)
        s2 = session_factory()
        try:
            edit_started.set()
            payload = BookingUpdate(
                room_id=room.id,
                employee_name="Asha",
                title="Concurrent Edit Title",
                attendees=4,
                start_at=datetime(2026, 12, 16, 15, 0, tzinfo=IST),
                end_at=datetime(2026, 12, 16, 16, 0, tzinfo=IST),
            )
            update_booking(s2, booking.id, payload, frozen_clock)
            return "updated"
        except InvalidBookingStateError:
            return "invalid_state"
        finally:
            s2.close()

    with ThreadPoolExecutor(max_workers=2) as executor:
        f1 = executor.submit(session1_lock_and_cancel)
        f2 = executor.submit(session2_attempt_edit)
        f1.result()
        outcome = f2.result()

    assert outcome == "invalid_state"

    db_session.expire_all()
    persisted = db_session.execute(
        select(Booking).where(Booking.id == booking.id)
    ).scalar_one()
    assert persisted.status == "cancelled"
    assert persisted.title == "Original Meeting"


def test_dashboard_metrics_across_all_booking_states(
    client: TestClient,
    db_session: Session,
    frozen_clock: FrozenClock,
) -> None:
    r1 = create_room(db_session, name="Room 1", capacity=4, is_active=True)
    r2 = create_room(db_session, name="Room 2", capacity=8, is_active=True)
    r3 = create_room(db_session, name="Room 3", capacity=10, is_active=True)
    create_room(db_session, name="Inactive", capacity=6, is_active=False)

    frozen_clock.set(datetime(2026, 12, 16, 11, 0, 0, tzinfo=IST))

    # Finished today (counts in todays_bookings, not occupied_now)
    create_booking_row(
        db_session,
        room_id=r1.id,
        start_at=datetime(2026, 12, 16, 9, 0, tzinfo=IST),
        end_at=datetime(2026, 12, 16, 10, 0, tzinfo=IST),
    )
    # Ongoing today (counts in both)
    create_booking_row(
        db_session,
        room_id=r2.id,
        start_at=datetime(2026, 12, 16, 10, 30, tzinfo=IST),
        end_at=datetime(2026, 12, 16, 11, 30, tzinfo=IST),
    )
    # Future today (counts in todays_bookings, not occupied_now)
    create_booking_row(
        db_session,
        room_id=r3.id,
        start_at=datetime(2026, 12, 16, 15, 0, tzinfo=IST),
        end_at=datetime(2026, 12, 16, 16, 0, tzinfo=IST),
    )
    # Cancelled today (counts in neither)
    create_booking_row(
        db_session,
        room_id=r1.id,
        start_at=datetime(2026, 12, 16, 11, 0, tzinfo=IST),
        end_at=datetime(2026, 12, 16, 12, 0, tzinfo=IST),
        status="cancelled",
    )
    # Tomorrow active (counts in neither)
    create_booking_row(
        db_session,
        room_id=r1.id,
        start_at=datetime(2026, 12, 17, 11, 0, tzinfo=IST),
        end_at=datetime(2026, 12, 17, 12, 0, tzinfo=IST),
    )

    response = client.get("/api/dashboard")
    assert response.status_code == 200
    assert response.json() == {
        "total_rooms": 3,
        "todays_bookings": 3,
        "occupied_now": 1,
        "available_now": 2,
        "as_of": "2026-12-16T11:00:00+05:30",
    }
