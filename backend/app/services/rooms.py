from datetime import datetime

from sqlalchemy import exists, select
from sqlalchemy.orm import Session

from app.models import Booking, Room
from app.schemas.room import RoomAvailabilityResponse, RoomResponse


def list_active_rooms(db: Session, min_capacity: int | None = None) -> list[RoomResponse]:
    """Return active rooms optionally filtered by minimum capacity, sorted by capacity then name."""
    stmt = select(Room).where(Room.is_active.is_(True))
    if min_capacity is not None:
        stmt = stmt.where(Room.capacity >= min_capacity)
    stmt = stmt.order_by(Room.capacity.asc(), Room.name.asc())
    rooms = db.execute(stmt).scalars().all()
    return [RoomResponse.model_validate(room) for room in rooms]


def _overlap_conditions(
    *,
    room_id_expr: object,
    start_at: datetime,
    end_at: datetime,
    exclude_booking_id: int | None = None,
) -> list[object]:
    conditions: list[object] = [
        room_id_expr,
        Booking.status == "active",
        Booking.start_at < end_at,
        Booking.end_at > start_at,
    ]
    if exclude_booking_id is not None:
        conditions.append(Booking.id != exclude_booking_id)
    return conditions


def find_alternative_rooms(
    db: Session,
    *,
    min_capacity: int = 1,
    start_at: datetime | None = None,
    end_at: datetime | None = None,
    exclude_room_id: int | None = None,
    exclude_booking_id: int | None = None,
) -> list[RoomResponse]:
    """Return active rooms meeting capacity and optional time-slot availability, sorted by capacity then name."""
    stmt = select(Room).where(
        Room.is_active.is_(True),
        Room.capacity >= min_capacity,
    )
    if exclude_room_id is not None:
        stmt = stmt.where(Room.id != exclude_room_id)
    if start_at is not None and end_at is not None:
        conditions = _overlap_conditions(
            room_id_expr=(Booking.room_id == Room.id),
            start_at=start_at,
            end_at=end_at,
            exclude_booking_id=exclude_booking_id,
        )
        stmt = stmt.where(~exists(select(Booking.id).where(*conditions)))
    stmt = stmt.order_by(Room.capacity.asc(), Room.name.asc())
    rooms = db.execute(stmt).scalars().all()
    return [RoomResponse.model_validate(room) for room in rooms]


def check_room_availability(
    db: Session,
    *,
    room_id: int | None = None,
    min_capacity: int = 1,
    start_at: datetime | None = None,
    end_at: datetime | None = None,
    exclude_booking_id: int | None = None,
) -> RoomAvailabilityResponse:
    """Check whether the selected room fits capacity/time slot and return alternative rooms."""
    alternatives = find_alternative_rooms(
        db,
        min_capacity=min_capacity,
        start_at=start_at,
        end_at=end_at,
        exclude_room_id=room_id,
        exclude_booking_id=exclude_booking_id,
    )

    if room_id is None:
        return RoomAvailabilityResponse(
            selected_room_id=None,
            selected_room_active=None,
            selected_room_capacity=None,
            selected_room_available=None,
            unavailability_reason=None,
            alternatives=alternatives,
        )

    room = db.execute(select(Room).where(Room.id == room_id)).scalar_one_or_none()
    if room is None or not room.is_active:
        return RoomAvailabilityResponse(
            selected_room_id=room_id,
            selected_room_active=False,
            selected_room_capacity=room.capacity if room is not None else None,
            selected_room_available=False,
            unavailability_reason="inactive_or_missing",
            alternatives=alternatives,
        )

    if room.capacity < min_capacity:
        return RoomAvailabilityResponse(
            selected_room_id=room.id,
            selected_room_active=True,
            selected_room_capacity=room.capacity,
            selected_room_available=False,
            unavailability_reason="capacity_exceeded",
            alternatives=alternatives,
        )

    if start_at is not None and end_at is not None:
        conditions = _overlap_conditions(
            room_id_expr=(Booking.room_id == room.id),
            start_at=start_at,
            end_at=end_at,
            exclude_booking_id=exclude_booking_id,
        )
        has_conflict = (
            db.execute(select(Booking.id).where(*conditions).limit(1)).first() is not None
        )
        if has_conflict:
            return RoomAvailabilityResponse(
                selected_room_id=room.id,
                selected_room_active=True,
                selected_room_capacity=room.capacity,
                selected_room_available=False,
                unavailability_reason="time_conflict",
                alternatives=alternatives,
            )

    return RoomAvailabilityResponse(
        selected_room_id=room.id,
        selected_room_active=True,
        selected_room_capacity=room.capacity,
        selected_room_available=True,
        unavailability_reason=None,
        alternatives=alternatives,
    )
