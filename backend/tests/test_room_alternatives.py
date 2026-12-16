from datetime import datetime

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.clock import IST
from tests.conftest import create_booking_row, create_room


def test_availability_returns_time_conflict_and_free_alternatives(
    client: TestClient,
    db_session: Session,
) -> None:
    small = create_room(db_session, name="Huddle Pod A", capacity=4, location="Floor 1")
    medium = create_room(db_session, name="Synergy Room", capacity=8, location="Floor 2")
    large = create_room(db_session, name="Boardroom", capacity=16, location="Floor 3")
    create_room(db_session, name="Old Room", capacity=10, location="Floor 2", is_active=False)

    create_booking_row(
        db_session,
        room_id=small.id,
        start_at=datetime(2026, 12, 17, 10, 0, tzinfo=IST),
        end_at=datetime(2026, 12, 17, 11, 0, tzinfo=IST),
    )
    create_booking_row(
        db_session,
        room_id=large.id,
        start_at=datetime(2026, 12, 17, 10, 0, tzinfo=IST),
        end_at=datetime(2026, 12, 17, 11, 0, tzinfo=IST),
    )

    conflict = client.get(
        "/api/availability",
        params={
            "room_id": small.id,
            "min_capacity": 3,
            "start_at": "2026-12-17T10:00:00+05:30",
            "end_at": "2026-12-17T11:00:00+05:30",
        },
    )
    assert conflict.status_code == 200
    body = conflict.json()
    assert body["selected_room_id"] == small.id
    assert body["selected_room_active"] is True
    assert body["selected_room_available"] is False
    assert body["unavailability_reason"] == "time_conflict"
    assert [room["id"] for room in body["alternatives"]] == [medium.id]

    # Back-to-back slot [11:00, 12:00) is available
    back_to_back = client.get(
        "/api/availability",
        params={
            "room_id": small.id,
            "min_capacity": 3,
            "start_at": "2026-12-17T11:00:00+05:30",
            "end_at": "2026-12-17T12:00:00+05:30",
        },
    )
    assert back_to_back.status_code == 200
    assert back_to_back.json()["selected_room_available"] is True
    assert back_to_back.json()["unavailability_reason"] is None


def test_availability_returns_capacity_exceeded_and_fitting_alternatives(
    client: TestClient,
    db_session: Session,
) -> None:
    small = create_room(db_session, name="Huddle Pod A", capacity=4)
    medium = create_room(db_session, name="Synergy Room", capacity=8)
    large = create_room(db_session, name="Boardroom", capacity=16)

    create_booking_row(
        db_session,
        room_id=medium.id,
        start_at=datetime(2026, 12, 17, 10, 0, tzinfo=IST),
        end_at=datetime(2026, 12, 17, 11, 0, tzinfo=IST),
    )

    without_window = client.get(
        "/api/availability",
        params={"room_id": small.id, "min_capacity": 6},
    )
    assert without_window.status_code == 200
    data_no_window = without_window.json()
    assert data_no_window["selected_room_available"] is False
    assert data_no_window["unavailability_reason"] == "capacity_exceeded"
    assert [r["id"] for r in data_no_window["alternatives"]] == [medium.id, large.id]

    with_window = client.get(
        "/api/availability",
        params={
            "room_id": small.id,
            "min_capacity": 6,
            "start_at": "2026-12-17T10:00:00+05:30",
            "end_at": "2026-12-17T11:00:00+05:30",
        },
    )
    assert with_window.status_code == 200
    data_with_window = with_window.json()
    assert data_with_window["selected_room_available"] is False
    assert data_with_window["unavailability_reason"] == "capacity_exceeded"
    assert [r["id"] for r in data_with_window["alternatives"]] == [large.id]


def test_availability_excludes_edited_booking_and_handles_inactive_room(
    client: TestClient,
    db_session: Session,
) -> None:
    room = create_room(db_session, name="Synergy Room", capacity=8)
    inactive = create_room(db_session, name="Retired Room", capacity=6, is_active=False)
    booking = create_booking_row(
        db_session,
        room_id=room.id,
        start_at=datetime(2026, 12, 17, 10, 0, tzinfo=IST),
        end_at=datetime(2026, 12, 17, 11, 0, tzinfo=IST),
    )

    editing = client.get(
        "/api/availability",
        params={
            "room_id": room.id,
            "min_capacity": 4,
            "start_at": "2026-12-17T10:00:00+05:30",
            "end_at": "2026-12-17T11:00:00+05:30",
            "exclude_booking_id": booking.id,
        },
    )
    assert editing.status_code == 200
    assert editing.json()["selected_room_available"] is True

    missing_res = client.get(
        "/api/availability",
        params={"room_id": inactive.id, "min_capacity": 4},
    )
    assert missing_res.status_code == 200
    missing_body = missing_res.json()
    assert missing_body["selected_room_active"] is False
    assert missing_body["selected_room_available"] is False
    assert missing_body["unavailability_reason"] == "inactive_or_missing"
    assert [r["id"] for r in missing_body["alternatives"]] == [room.id]


def test_availability_validation_errors(client: TestClient) -> None:
    bad_half_window = client.get(
        "/api/availability",
        params={"start_at": "2026-12-17T10:00:00+05:30"},
    )
    assert bad_half_window.status_code == 422
    assert bad_half_window.json()["error"]["code"] == "VALIDATION_ERROR"

    bad_order = client.get(
        "/api/availability",
        params={
            "start_at": "2026-12-17T11:00:00+05:30",
            "end_at": "2026-12-17T10:00:00+05:30",
        },
    )
    assert bad_order.status_code == 422


def test_booking_errors_include_alternative_rooms_on_conflict_and_capacity(
    client: TestClient,
    db_session: Session,
) -> None:
    small = create_room(db_session, name="Huddle Pod A", capacity=4)
    medium = create_room(db_session, name="Synergy Room", capacity=8)
    large = create_room(db_session, name="Boardroom", capacity=16)

    create_booking_row(
        db_session,
        room_id=medium.id,
        start_at=datetime(2026, 12, 17, 10, 0, tzinfo=IST),
        end_at=datetime(2026, 12, 17, 11, 0, tzinfo=IST),
    )

    conflict_res = client.post(
        "/api/bookings",
        json={
            "room_id": medium.id,
            "employee_name": "Asha",
            "title": "Team Sync",
            "attendees": 6,
            "start_at": "2026-12-17T10:30:00+05:30",
            "end_at": "2026-12-17T11:30:00+05:30",
        },
    )
    assert conflict_res.status_code == 409
    conflict_err = conflict_res.json()["error"]
    assert conflict_err["code"] == "BOOKING_CONFLICT"
    assert [r["id"] for r in conflict_err["alternative_rooms"]] == [large.id]

    capacity_res = client.post(
        "/api/bookings",
        json={
            "room_id": small.id,
            "employee_name": "Asha",
            "title": "Team Sync",
            "attendees": 6,
            "start_at": "2026-12-17T10:00:00+05:30",
            "end_at": "2026-12-17T11:00:00+05:30",
        },
    )
    assert capacity_res.status_code == 422
    capacity_err = capacity_res.json()["error"]
    assert capacity_err["code"] == "VALIDATION_ERROR"
    assert "attendees" in capacity_err["fields"]
    assert [r["id"] for r in capacity_err["alternative_rooms"]] == [large.id]
