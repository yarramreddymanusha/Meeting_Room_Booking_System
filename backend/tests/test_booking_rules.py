from datetime import datetime

from fastapi.testclient import TestClient
import pytest
from sqlalchemy.orm import Session

from app.core.clock import IST
from tests.conftest import FrozenClock, create_room


def test_create_booking_success_and_trims_text(
    client: TestClient,
    db_session: Session,
    frozen_clock: FrozenClock,
) -> None:
    room = create_room(db_session, name="Synergy Room", capacity=8, location="Floor 2")
    frozen_clock.set(datetime(2026, 12, 16, 9, 0, 45, tzinfo=IST))

    response = client.post(
        "/api/bookings",
        json={
            "room_id": room.id,
            "employee_name": "  Asha Rao  ",
            "title": "  Sprint planning  ",
            "attendees": 6,
            "start_at": "2026-12-16T09:00:00+05:30",
            "end_at": "2026-12-16T10:00:00+05:30",
        },
    )
    assert response.status_code == 201
    data = response.json()
    assert data["room_id"] == room.id
    assert data["room_name"] == "Synergy Room"
    assert data["room_capacity"] == 8
    assert data["room_location"] == "Floor 2"
    assert data["employee_name"] == "Asha Rao"
    assert data["title"] == "Sprint planning"
    assert data["attendees"] == 6
    assert data["status"] == "active"
    assert data["start_at"] == "2026-12-16T09:00:00+05:30"
    assert data["end_at"] == "2026-12-16T10:00:00+05:30"
    assert data["created_at"].endswith("+05:30")
    assert data["updated_at"].endswith("+05:30")


def test_create_booking_rejects_one_minute_before_floor_to_minute(
    client: TestClient,
    db_session: Session,
    frozen_clock: FrozenClock,
) -> None:
    room = create_room(db_session, capacity=8)
    frozen_clock.set(datetime(2026, 12, 16, 9, 0, 45, tzinfo=IST))

    response = client.post(
        "/api/bookings",
        json={
            "room_id": room.id,
            "employee_name": "Asha",
            "title": "Standup",
            "attendees": 2,
            "start_at": "2026-12-16T08:59:00+05:30",
            "end_at": "2026-12-16T09:30:00+05:30",
        },
    )
    assert response.status_code == 422
    body = response.json()
    assert body["error"]["code"] == "VALIDATION_ERROR"
    assert "start_at" in body["error"]["fields"]


def test_create_booking_rejects_cross_midnight_ist_and_invalid_range(
    client: TestClient,
    db_session: Session,
    frozen_clock: FrozenClock,
) -> None:
    room = create_room(db_session, capacity=8)
    frozen_clock.set(datetime(2026, 12, 16, 20, 0, 0, tzinfo=IST))

    cross_midnight = client.post(
        "/api/bookings",
        json={
            "room_id": room.id,
            "employee_name": "Asha",
            "title": "Late Sync",
            "attendees": 2,
            "start_at": "2026-12-16T23:00:00+05:30",
            "end_at": "2026-12-17T00:30:00+05:30",
        },
    )
    assert cross_midnight.status_code == 422
    assert cross_midnight.json()["error"]["code"] == "VALIDATION_ERROR"
    assert "end_at" in cross_midnight.json()["error"]["fields"]

    equal_times = client.post(
        "/api/bookings",
        json={
            "room_id": room.id,
            "employee_name": "Asha",
            "title": "Zero Duration",
            "attendees": 2,
            "start_at": "2026-12-16T21:00:00+05:30",
            "end_at": "2026-12-16T21:00:00+05:30",
        },
    )
    assert equal_times.status_code == 422
    assert "end_at" in equal_times.json()["error"]["fields"]


def test_create_booking_back_to_back_succeeds_and_overlaps_conflict(
    client: TestClient,
    db_session: Session,
) -> None:
    room = create_room(db_session, capacity=8)

    r1 = client.post(
        "/api/bookings",
        json={
            "room_id": room.id,
            "employee_name": "Asha",
            "title": "Slot 1",
            "attendees": 4,
            "start_at": "2026-12-17T10:00:00+05:30",
            "end_at": "2026-12-17T11:00:00+05:30",
        },
    )
    assert r1.status_code == 201

    r2 = client.post(
        "/api/bookings",
        json={
            "room_id": room.id,
            "employee_name": "Vikram",
            "title": "Slot 2",
            "attendees": 4,
            "start_at": "2026-12-17T11:00:00+05:30",
            "end_at": "2026-12-17T12:00:00+05:30",
        },
    )
    assert r2.status_code == 201

    # Partial overlap and full containment must return 409 BOOKING_CONFLICT
    for start_at, end_at in [
        ("2026-12-17T10:30:00+05:30", "2026-12-17T11:30:00+05:30"),
        ("2026-12-17T10:15:00+05:30", "2026-12-17T10:45:00+05:30"),
        ("2026-12-17T09:30:00+05:30", "2026-12-17T11:30:00+05:30"),
    ]:
        conflict = client.post(
            "/api/bookings",
            json={
                "room_id": room.id,
                "employee_name": "Meera",
                "title": "Overlap",
                "attendees": 2,
                "start_at": start_at,
                "end_at": end_at,
            },
        )
        assert conflict.status_code == 409
        assert conflict.json()["error"]["code"] == "BOOKING_CONFLICT"


def test_create_booking_missing_or_inactive_room_returns_404(
    client: TestClient,
    db_session: Session,
) -> None:
    inactive_room = create_room(db_session, name="Old Room", capacity=6, is_active=False)

    for target_id in [99999, inactive_room.id]:
        response = client.post(
            "/api/bookings",
            json={
                "room_id": target_id,
                "employee_name": "Asha",
                "title": "Check",
                "attendees": 2,
                "start_at": "2026-12-17T10:00:00+05:30",
                "end_at": "2026-12-17T11:00:00+05:30",
            },
        )
        assert response.status_code == 404
        assert response.json()["error"]["code"] == "NOT_FOUND"


@pytest.mark.parametrize("bad_attendees", [2.0, "5", True, 0, -1, 9])
def test_create_booking_strict_attendees_and_capacity_validation(
    client: TestClient,
    db_session: Session,
    bad_attendees: object,
) -> None:
    room = create_room(db_session, capacity=8)

    response = client.post(
        "/api/bookings",
        json={
            "room_id": room.id,
            "employee_name": "Asha",
            "title": "Review",
            "attendees": bad_attendees,
            "start_at": "2026-12-17T10:00:00+05:30",
            "end_at": "2026-12-17T11:00:00+05:30",
        },
    )
    assert response.status_code == 422
    body = response.json()
    assert body["error"]["code"] == "VALIDATION_ERROR"
    assert "attendees" in body["error"]["fields"]


def test_create_booking_rejects_blank_trimmed_strings_and_naive_datetimes(
    client: TestClient,
    db_session: Session,
) -> None:
    room = create_room(db_session, capacity=8)

    response = client.post(
        "/api/bookings",
        json={
            "room_id": room.id,
            "employee_name": "   ",
            "title": "\t\n ",
            "attendees": 2,
            "start_at": "2026-12-17T10:00:00",
            "end_at": "2026-12-17T11:00:00+05:30",
        },
    )
    assert response.status_code == 422
    fields = response.json()["error"]["fields"]
    assert "employee_name" in fields
    assert "title" in fields
    assert "start_at" in fields
