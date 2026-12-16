from datetime import datetime

from sqlalchemy import exists, select
from sqlalchemy.orm import Session

from app.models import Booking, BookingAttendee, Employee, Room
from app.schemas.room import (
    AttendeeConflictDetail,
    EmployeeResponse,
    RoomAvailabilityResponse,
    RoomResponse,
)


def list_active_rooms(db: Session, min_capacity: int | None = None) -> list[RoomResponse]:
    """Return active rooms optionally filtered by minimum capacity, sorted by capacity then name."""
    stmt = select(Room).where(Room.is_active.is_(True))
    if min_capacity is not None:
        stmt = stmt.where(Room.capacity >= min_capacity)
    stmt = stmt.order_by(Room.capacity.asc(), Room.name.asc())
    rooms = db.execute(stmt).scalars().all()
    return [RoomResponse.model_validate(room) for room in rooms]


def list_active_employees(db: Session) -> list[EmployeeResponse]:
    """Return active directory employees sorted alphabetically by name."""
    stmt = select(Employee).where(Employee.is_active.is_(True)).order_by(Employee.name.asc())
    employees = db.execute(stmt).scalars().all()
    return [EmployeeResponse.model_validate(emp) for emp in employees]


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


def has_room_conflict(
    db: Session,
    *,
    room_id: int,
    start_at: datetime,
    end_at: datetime,
    exclude_booking_id: int | None = None,
) -> bool:
    """Return True when the room has an overlapping active booking in [start_at, end_at)."""
    conditions = _overlap_conditions(
        room_id_expr=(Booking.room_id == room_id),
        start_at=start_at,
        end_at=end_at,
        exclude_booking_id=exclude_booking_id,
    )
    return db.execute(select(Booking.id).where(*conditions).limit(1)).first() is not None


def find_unavailable_attendees(
    db: Session,
    *,
    attendee_names: list[str],
    start_at: datetime,
    end_at: datetime,
    exclude_booking_id: int | None = None,
) -> list[AttendeeConflictDetail]:
    """Return conflict details for selected attendees already booked in [start_at, end_at)."""
    if not attendee_names:
        return []

    keys_to_names: dict[str, str] = {}
    for raw_name in attendee_names:
        cleaned = " ".join(raw_name.split())
        if cleaned:
            keys_to_names.setdefault(cleaned.casefold(), cleaned)

    if not keys_to_names:
        return []

    stmt = (
        select(BookingAttendee, Booking, Room)
        .join(Booking, BookingAttendee.booking_id == Booking.id)
        .join(Room, Booking.room_id == Room.id)
        .where(
            BookingAttendee.attendee_key.in_(list(keys_to_names.keys())),
            BookingAttendee.status == "active",
            Booking.status == "active",
            BookingAttendee.start_at < end_at,
            BookingAttendee.end_at > start_at,
        )
        .order_by(BookingAttendee.start_at.asc(), BookingAttendee.id.asc())
    )
    if exclude_booking_id is not None:
        stmt = stmt.where(BookingAttendee.booking_id != exclude_booking_id)

    conflicts: list[AttendeeConflictDetail] = []
    seen_keys: set[str] = set()
    for att_row, booking, room in db.execute(stmt).all():
        if att_row.attendee_key in seen_keys:
            continue
        seen_keys.add(att_row.attendee_key)
        conflicts.append(
            AttendeeConflictDetail(
                attendee_name=keys_to_names.get(att_row.attendee_key, att_row.attendee_name),
                conflicting_booking_id=booking.id,
                conflicting_title=booking.title,
                room_name=room.name,
                start_at=booking.start_at,
                end_at=booking.end_at,
            )
        )
    return conflicts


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
    attendee_names: list[str] | None = None,
) -> RoomAvailabilityResponse:
    """Check selected room capacity/time slot and attendee availability, returning ranked alternatives."""
    normalized_names = attendee_names or []
    effective_min_capacity = max(min_capacity, len(normalized_names))

    unavailable_attendees: list[AttendeeConflictDetail] = []
    if normalized_names and start_at is not None and end_at is not None:
        unavailable_attendees = find_unavailable_attendees(
            db,
            attendee_names=normalized_names,
            start_at=start_at,
            end_at=end_at,
            exclude_booking_id=exclude_booking_id,
        )
    attendees_available = len(unavailable_attendees) == 0

    alternatives = find_alternative_rooms(
        db,
        min_capacity=effective_min_capacity,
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
            attendees_available=attendees_available,
            unavailable_attendees=unavailable_attendees,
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
            attendees_available=attendees_available,
            unavailable_attendees=unavailable_attendees,
            alternatives=alternatives,
        )

    if room.capacity < effective_min_capacity:
        return RoomAvailabilityResponse(
            selected_room_id=room.id,
            selected_room_active=True,
            selected_room_capacity=room.capacity,
            selected_room_available=False,
            unavailability_reason="capacity_exceeded",
            attendees_available=attendees_available,
            unavailable_attendees=unavailable_attendees,
            alternatives=alternatives,
        )

    if start_at is not None and end_at is not None:
        if has_room_conflict(
            db,
            room_id=room.id,
            start_at=start_at,
            end_at=end_at,
            exclude_booking_id=exclude_booking_id,
        ):
            return RoomAvailabilityResponse(
                selected_room_id=room.id,
                selected_room_active=True,
                selected_room_capacity=room.capacity,
                selected_room_available=False,
                unavailability_reason="time_conflict",
                attendees_available=attendees_available,
                unavailable_attendees=unavailable_attendees,
                alternatives=alternatives,
            )

    if not attendees_available:
        return RoomAvailabilityResponse(
            selected_room_id=room.id,
            selected_room_active=True,
            selected_room_capacity=room.capacity,
            selected_room_available=False,
            unavailability_reason="attendee_conflict",
            attendees_available=False,
            unavailable_attendees=unavailable_attendees,
            alternatives=[],
        )

    return RoomAvailabilityResponse(
        selected_room_id=room.id,
        selected_room_active=True,
        selected_room_capacity=room.capacity,
        selected_room_available=True,
        unavailability_reason=None,
        attendees_available=True,
        unavailable_attendees=[],
        alternatives=alternatives,
    )
