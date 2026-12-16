from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
import threading

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import func, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from app.core.clock import IST, get_clock
from app.core.database import get_db
from app.main import app
from app.models import Booking, BookingAttendee
from scripts.seed import SEED_EMPLOYEES, seed_employees
from tests.conftest import FrozenClock, create_booking_row, create_employee, create_room


def test_list_employees_returns_active_sorted(
    client: TestClient,
    db_session: Session,
) -> None:
    create_employee(db_session, name="Vikram Patel", department="Engineering", is_active=True)
    create_employee(db_session, name="Asha Rao", department="Product", is_active=True)
    create_employee(db_session, name="Former Staff", department="Ops", is_active=False)

    res = client.get("/api/employees")
    assert res.status_code == 200
    data = res.json()
    assert [emp["name"] for emp in data] == ["Asha Rao", "Vikram Patel"]
    assert all(emp["is_active"] is True for emp in data)


def test_create_booking_persists_attendees_and_allows_back_to_back(
    client: TestClient,
    db_session: Session,
    frozen_clock: FrozenClock,
) -> None:
    r1 = create_room(db_session, name="Huddle Pod A", capacity=4)
    r2 = create_room(db_session, name="Synergy Room", capacity=8)
    frozen_clock.set(datetime(2026, 12, 16, 9, 0, 0, tzinfo=IST))

    first = client.post(
        "/api/bookings",
        json={
            "room_id": r1.id,
            "employee_name": "Asha Rao",
            "title": "Morning Sync",
            "attendees": 2,
            "attendee_names": ["  Asha   Rao ", "Vikram Patel"],
            "start_at": "2026-12-17T10:00:00+05:30",
            "end_at": "2026-12-17T11:00:00+05:30",
        },
    )
    assert first.status_code == 201
    assert first.json()["attendee_names"] == ["Asha Rao", "Vikram Patel"]

    # Back-to-back [11:00, 12:00) for the same attendee in a different room must succeed
    second = client.post(
        "/api/bookings",
        json={
            "room_id": r2.id,
            "employee_name": "Meera Nair",
            "title": "Next Sync",
            "attendees": 2,
            "attendee_names": ["asha rao", "Meera Nair"],
            "start_at": "2026-12-17T11:00:00+05:30",
            "end_at": "2026-12-17T12:00:00+05:30",
        },
    )
    assert second.status_code == 201
    assert second.json()["attendee_names"] == ["asha rao", "Meera Nair"]


def test_attendee_conflict_blocks_booking_across_rooms_and_overlapping_times(
    client: TestClient,
    db_session: Session,
    frozen_clock: FrozenClock,
) -> None:
    room1 = create_room(db_session, name="Huddle Pod A", capacity=4)
    room2 = create_room(db_session, name="Synergy Room", capacity=8)
    room3 = create_room(db_session, name="Boardroom", capacity=16)
    frozen_clock.set(datetime(2026, 12, 16, 9, 0, 0, tzinfo=IST))

    create_booking_row(
        db_session,
        room_id=room1.id,
        title="Architecture Sync",
        attendees=2,
        attendee_names=["Asha Rao", "Vikram Patel"],
        start_at=datetime(2026, 12, 17, 10, 0, tzinfo=IST),
        end_at=datetime(2026, 12, 17, 11, 0, tzinfo=IST),
    )

    # Partial overlap, containment, and superset in completely free rooms must still fail 409
    for target_room, start_at, end_at in [
        (room2, "2026-12-17T10:30:00+05:30", "2026-12-17T11:30:00+05:30"),
        (room3, "2026-12-17T10:15:00+05:30", "2026-12-17T10:45:00+05:30"),
        (room2, "2026-12-17T09:30:00+05:30", "2026-12-17T11:30:00+05:30"),
    ]:
        res = client.post(
            "/api/bookings",
            json={
                "room_id": target_room.id,
                "employee_name": "Meera Nair",
                "title": "Design Review",
                "attendees": 2,
                "attendee_names": ["asha  rao", "Meera Nair"],
                "start_at": start_at,
                "end_at": end_at,
            },
        )
        assert res.status_code == 409
        err = res.json()["error"]
        assert err["code"] == "ATTENDEE_CONFLICT"
        assert len(err["unavailable_attendees"]) == 1
        conflict = err["unavailable_attendees"][0]
        assert conflict["attendee_name"] == "asha rao"
        assert conflict["conflicting_title"] == "Architecture Sync"
        assert conflict["room_name"] == "Huddle Pod A"
        assert conflict["start_at"] == "2026-12-17T10:00:00+05:30"
        assert conflict["end_at"] == "2026-12-17T11:00:00+05:30"


def test_availability_ranks_alternatives_smallest_first_and_flags_attendee_conflicts(
    client: TestClient,
    db_session: Session,
) -> None:
    small = create_room(db_session, name="Huddle Pod A", capacity=4)
    medium = create_room(db_session, name="Synergy Room", capacity=8)
    sprint = create_room(db_session, name="Sprint Lab", capacity=10)
    large = create_room(db_session, name="Boardroom", capacity=16)

    create_booking_row(
        db_session,
        room_id=medium.id,
        title="Sprint Planning",
        attendees=2,
        attendee_names=["Asha Rao"],
        start_at=datetime(2026, 12, 17, 10, 0, tzinfo=IST),
        end_at=datetime(2026, 12, 17, 11, 0, tzinfo=IST),
    )

    # Room conflict with available attendee -> alternatives ranked smallest suitable capacity first
    room_conflict = client.get(
        "/api/availability",
        params={
            "room_id": medium.id,
            "min_capacity": 4,
            "start_at": "2026-12-17T10:00:00+05:30",
            "end_at": "2026-12-17T11:00:00+05:30",
            "attendee_names": ["Vikram Patel"],
        },
    )
    assert room_conflict.status_code == 200
    body = room_conflict.json()
    assert body["selected_room_available"] is False
    assert body["unavailability_reason"] == "time_conflict"
    assert body["attendees_available"] is True
    assert [r["id"] for r in body["alternatives"]] == [small.id, sprint.id, large.id]

    # Insufficient capacity -> excludes busy Medium, ranks Sprint Lab (10) before Boardroom (16)
    cap_conflict = client.get(
        "/api/availability",
        params={
            "room_id": small.id,
            "min_capacity": 6,
            "start_at": "2026-12-17T10:00:00+05:30",
            "end_at": "2026-12-17T11:00:00+05:30",
        },
    )
    assert cap_conflict.status_code == 200
    assert cap_conflict.json()["unavailability_reason"] == "capacity_exceeded"
    assert [r["id"] for r in cap_conflict.json()["alternatives"]] == [sprint.id, large.id]

    # Free room + busy attendee -> unavailability_reason is attendee_conflict and alternatives empty
    att_conflict = client.get(
        "/api/availability",
        params=[
            ("room_id", str(large.id)),
            ("min_capacity", "2"),
            ("start_at", "2026-12-17T10:30:00+05:30"),
            ("end_at", "2026-12-17T11:30:00+05:30"),
            ("attendee_names", "Asha Rao"),
            ("attendee_names", "Vikram Patel"),
        ],
    )
    assert att_conflict.status_code == 200
    att_body = att_conflict.json()
    assert att_body["selected_room_available"] is False
    assert att_body["unavailability_reason"] == "attendee_conflict"
    assert att_body["attendees_available"] is False
    assert [item["attendee_name"] for item in att_body["unavailable_attendees"]] == ["Asha Rao"]
    assert att_body["alternatives"] == []


def test_edit_and_cancel_update_and_release_attendee_schedules(
    client: TestClient,
    db_session: Session,
    frozen_clock: FrozenClock,
) -> None:
    room1 = create_room(db_session, name="Huddle Pod A", capacity=4)
    room2 = create_room(db_session, name="Synergy Room", capacity=8)
    frozen_clock.set(datetime(2026, 12, 16, 9, 0, 0, tzinfo=IST))

    b1 = client.post(
        "/api/bookings",
        json={
            "room_id": room1.id,
            "employee_name": "Asha Rao",
            "title": "Team Sync",
            "attendees": 2,
            "attendee_names": ["Asha Rao", "Vikram Patel"],
            "start_at": "2026-12-17T10:00:00+05:30",
            "end_at": "2026-12-17T11:00:00+05:30",
        },
    ).json()

    create_booking_row(
        db_session,
        room_id=room2.id,
        title="Other Sync",
        attendees=1,
        attendee_names=["Meera Nair"],
        start_at=datetime(2026, 12, 17, 10, 30, tzinfo=IST),
        end_at=datetime(2026, 12, 17, 11, 30, tzinfo=IST),
    )

    # Edit keeping Asha Rao while removing Vikram Patel -> succeeds and frees Vikram
    edit_ok = client.put(
        f"/api/bookings/{b1['id']}",
        json={
            "room_id": room1.id,
            "employee_name": "Asha Rao",
            "title": "Team Sync Shifted",
            "attendees": 1,
            "attendee_names": ["Asha Rao"],
            "start_at": "2026-12-17T10:30:00+05:30",
            "end_at": "2026-12-17T11:30:00+05:30",
        },
    )
    assert edit_ok.status_code == 200
    assert edit_ok.json()["attendee_names"] == ["Asha Rao"]

    # Vikram is now available at 10:30-11:30 in a separate room (11:30+ avoids room2's 10:30-11:30)
    room3 = create_room(db_session, name="Sprint Lab", capacity=10)
    vikram_new = client.post(
        "/api/bookings",
        json={
            "room_id": room3.id,
            "employee_name": "Vikram Patel",
            "title": "Vikram New Meeting",
            "attendees": 1,
            "attendee_names": ["Vikram Patel"],
            "start_at": "2026-12-17T10:30:00+05:30",
            "end_at": "2026-12-17T11:30:00+05:30",
        },
    )
    assert vikram_new.status_code == 201

    # Editing b1 to add busy Meera Nair fails 409 ATTENDEE_CONFLICT and preserves b1
    edit_fail = client.put(
        f"/api/bookings/{b1['id']}",
        json={
            "room_id": room1.id,
            "employee_name": "Asha Rao",
            "title": "Should Not Save",
            "attendees": 2,
            "attendee_names": ["Asha Rao", "Meera Nair"],
            "start_at": "2026-12-17T10:30:00+05:30",
            "end_at": "2026-12-17T11:30:00+05:30",
        },
    )
    assert edit_fail.status_code == 409
    assert edit_fail.json()["error"]["code"] == "ATTENDEE_CONFLICT"

    persisted = client.get(f"/api/bookings/{b1['id']}").json()
    assert persisted["title"] == "Team Sync Shifted"
    assert persisted["attendee_names"] == ["Asha Rao"]

    # Cancel b1 -> Asha Rao becomes available immediately
    cancel_res = client.post(f"/api/bookings/{b1['id']}/cancel")
    assert cancel_res.status_code == 200
    assert cancel_res.json()["status"] == "cancelled"

    asha_rebook = client.post(
        "/api/bookings",
        json={
            "room_id": room1.id,
            "employee_name": "Asha Rao",
            "title": "Rebooked Sync",
            "attendees": 1,
            "attendee_names": ["Asha Rao"],
            "start_at": "2026-12-17T10:30:00+05:30",
            "end_at": "2026-12-17T11:30:00+05:30",
        },
    )
    assert asha_rebook.status_code == 201


def test_concurrent_bookings_with_shared_attendee_across_different_rooms_allow_one_winner(
    session_factory: sessionmaker[Session],
    db_session: Session,
    frozen_clock: FrozenClock,
) -> None:
    """6 concurrent threads book 6 DIFFERENT rooms with the same attendee; DB allows only 1."""
    rooms = [
        create_room(db_session, name=f"Room {idx}", capacity=8)
        for idx in range(6)
    ]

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

    barrier = threading.Barrier(6)

    def submit_booking(worker_idx: int) -> tuple[int, dict[str, object]]:
        payload = {
            "room_id": rooms[worker_idx].id,
            "employee_name": f"Requester {worker_idx}",
            "title": f"Parallel Meeting {worker_idx}",
            "attendees": 2,
            "attendee_names": ["Asha Rao", f"Guest {worker_idx}"],
            "start_at": "2026-12-17T10:00:00+05:30",
            "end_at": "2026-12-17T11:00:00+05:30",
        }
        with TestClient(app) as local_client:
            barrier.wait(timeout=10)
            res = local_client.post("/api/bookings", json=payload)
            return res.status_code, res.json()

    try:
        with ThreadPoolExecutor(max_workers=6) as executor:
            results = list(executor.map(submit_booking, range(6)))
    finally:
        app.dependency_overrides.clear()

    statuses = [status_code for status_code, _body in results]
    assert statuses.count(201) == 1
    assert statuses.count(409) == 5

    for status_code, body in results:
        if status_code == 409:
            assert body["error"]["code"] == "ATTENDEE_CONFLICT"
            assert [a["attendee_name"] for a in body["error"]["unavailable_attendees"]] == [
                "Asha Rao"
            ]

    active_bookings = db_session.execute(
        select(func.count(Booking.id)).where(Booking.status == "active")
    ).scalar_one()
    assert active_bookings == 1

    active_asha_rows = db_session.execute(
        select(func.count(BookingAttendee.id)).where(
            BookingAttendee.attendee_key == "asha rao",
            BookingAttendee.status == "active",
        )
    ).scalar_one()
    assert active_asha_rows == 1


def test_concurrent_same_room_bookings_return_ranked_alternatives(
    session_factory: sessionmaker[Session],
    db_session: Session,
    frozen_clock: FrozenClock,
) -> None:
    target = create_room(db_session, name="Huddle Pod A", capacity=4)
    alt_small = create_room(db_session, name="Synergy Room", capacity=8)
    alt_large = create_room(db_session, name="Boardroom", capacity=16)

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

    barrier = threading.Barrier(5)

    def submit_booking(worker_idx: int) -> tuple[int, dict[str, object]]:
        payload = {
            "room_id": target.id,
            "employee_name": f"Employee {worker_idx}",
            "title": f"Room Race {worker_idx}",
            "attendees": 4,
            "start_at": "2026-12-17T14:00:00+05:30",
            "end_at": "2026-12-17T15:00:00+05:30",
        }
        with TestClient(app) as local_client:
            barrier.wait(timeout=10)
            res = local_client.post("/api/bookings", json=payload)
            return res.status_code, res.json()

    try:
        with ThreadPoolExecutor(max_workers=5) as executor:
            results = list(executor.map(submit_booking, range(5)))
    finally:
        app.dependency_overrides.clear()

    statuses = [status_code for status_code, _body in results]
    assert statuses.count(201) == 1
    assert statuses.count(409) == 4
    for status_code, body in results:
        if status_code == 409:
            assert body["error"]["code"] == "BOOKING_CONFLICT"
            assert [r["id"] for r in body["error"]["alternative_rooms"]] == [
                alt_small.id,
                alt_large.id,
            ]


def test_db_no_attendee_overlap_constraint_enforced_directly(
    db_session: Session,
) -> None:
    r1 = create_room(db_session, name="Room A", capacity=4)
    r2 = create_room(db_session, name="Room B", capacity=4)

    constraint_exists = db_session.execute(
        text(
            "SELECT 1 FROM pg_constraint WHERE conname = 'no_attendee_overlap'"
        )
    ).scalar_one_or_none()
    assert constraint_exists == 1

    b1 = create_booking_row(
        db_session,
        room_id=r1.id,
        attendees=1,
        attendee_names=["Asha Rao"],
        start_at=datetime(2026, 12, 18, 10, 0, tzinfo=IST),
        end_at=datetime(2026, 12, 18, 11, 0, tzinfo=IST),
    )
    b2 = create_booking_row(
        db_session,
        room_id=r2.id,
        attendees=1,
        start_at=datetime(2026, 12, 18, 10, 30, tzinfo=IST),
        end_at=datetime(2026, 12, 18, 11, 30, tzinfo=IST),
    )

    db_session.add(
        BookingAttendee(
            booking_id=b2.id,
            attendee_name="Asha Rao",
            attendee_key="asha rao",
            start_at=b2.start_at,
            end_at=b2.end_at,
            status="active",
        )
    )
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()
    assert b1.id != b2.id


def test_seed_employees_is_idempotent(
    db_session: Session,
) -> None:
    import os

    url = os.getenv("TEST_DATABASE_URL") or os.getenv("DATABASE_URL")
    first = seed_employees(url)
    second = seed_employees(url)

    assert first == len(SEED_EMPLOYEES)
    assert second == 0
    rows = db_session.execute(text("SELECT name FROM employees ORDER BY id")).scalars().all()
    assert len(rows) == len(SEED_EMPLOYEES)
