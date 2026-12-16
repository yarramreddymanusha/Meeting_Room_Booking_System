from datetime import date, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.clock import IST, Clock, to_ist
from app.core.errors import (
    BookingConflictError,
    InvalidBookingStateError,
    NotFoundDomainError,
    ValidationDomainError,
)
from app.models import Booking, Room
from app.schemas.booking import BookingCreate, BookingResponse, BookingUpdate
from app.services.rooms import find_alternative_rooms


def _pgcode(exc: IntegrityError) -> str | None:
    """Extract PostgreSQL SQLSTATE from a SQLAlchemy IntegrityError."""
    orig = exc.orig
    return getattr(orig, "pgcode", None) or getattr(orig, "sqlstate", None)


def _to_booking_response(booking: Booking, room: Room) -> BookingResponse:
    """Assemble BookingResponse from joined Booking and Room ORM models."""
    return BookingResponse(
        id=booking.id,
        room_id=booking.room_id,
        room_name=room.name,
        room_capacity=room.capacity,
        room_location=room.location,
        employee_name=booking.employee_name,
        title=booking.title,
        attendees=booking.attendees,
        start_at=booking.start_at,
        end_at=booking.end_at,
        status=booking.status,  # type: ignore[arg-type]
        created_at=booking.created_at,
        updated_at=booking.updated_at,
    )


def _validate_booking_rules(
    *,
    db: Session,
    payload: BookingCreate,
    room: Room,
    clock: Clock,
    exclude_booking_id: int | None = None,
) -> tuple[datetime, datetime]:
    """Enforce capacity, chronological ordering, IST same-day, and minute boundary rules."""
    start_at = to_ist(payload.start_at)
    end_at = to_ist(payload.end_at)
    min_allowed_start = clock.floor_to_minute(clock.now())

    fields: dict[str, str] = {}
    if payload.attendees > room.capacity:
        fields["attendees"] = f"Attendees cannot exceed room capacity ({room.capacity})."
    if end_at <= start_at:
        fields["end_at"] = "End time must be after start time."
    elif start_at.date() != end_at.date():
        fields["end_at"] = "Booking cannot cross midnight in Asia/Kolkata."
    if start_at < min_allowed_start:
        fields["start_at"] = "Start time cannot be in the past."

    if fields:
        alternative_rooms = None
        if "attendees" in fields:
            valid_window = "start_at" not in fields and "end_at" not in fields
            alternative_rooms = find_alternative_rooms(
                db,
                min_capacity=payload.attendees,
                start_at=start_at if valid_window else None,
                end_at=end_at if valid_window else None,
                exclude_room_id=room.id,
                exclude_booking_id=exclude_booking_id,
            )
        raise ValidationDomainError(
            "Please correct the highlighted fields.",
            fields=fields,
            alternative_rooms=alternative_rooms,
        )

    return start_at, end_at


def _get_active_room(
    db: Session,
    room_id: int,
    *,
    payload: BookingCreate | None = None,
    exclude_booking_id: int | None = None,
) -> Room:
    """Load an active room or raise NotFoundDomainError with alternative room suggestions."""
    room = db.execute(
        select(Room).where(Room.id == room_id, Room.is_active.is_(True))
    ).scalar_one_or_none()
    if room is None:
        alternative_rooms = None
        if payload is not None:
            start_at = to_ist(payload.start_at)
            end_at = to_ist(payload.end_at)
            valid_window = end_at > start_at and start_at.date() == end_at.date()
            alternative_rooms = find_alternative_rooms(
                db,
                min_capacity=payload.attendees,
                start_at=start_at if valid_window else None,
                end_at=end_at if valid_window else None,
                exclude_booking_id=exclude_booking_id,
            )
        raise NotFoundDomainError(
            "Room not found or inactive.",
            alternative_rooms=alternative_rooms,
        )
    return room


def create_booking(
    db: Session,
    payload: BookingCreate,
    clock: Clock,
) -> BookingResponse:
    """Create a new active booking, relying on PostgreSQL no_room_overlap for conflict safety."""
    room = _get_active_room(db, payload.room_id, payload=payload)
    start_at, end_at = _validate_booking_rules(
        db=db,
        payload=payload,
        room=room,
        clock=clock,
    )

    booking = Booking(
        room_id=room.id,
        employee_name=payload.employee_name,
        title=payload.title,
        attendees=payload.attendees,
        start_at=start_at,
        end_at=end_at,
        status="active",
    )
    db.add(booking)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        if _pgcode(exc) == "23P01":
            alternatives = find_alternative_rooms(
                db,
                min_capacity=payload.attendees,
                start_at=start_at,
                end_at=end_at,
                exclude_room_id=room.id,
            )
            raise BookingConflictError(
                "Room is already booked for the selected time slot.",
                alternative_rooms=alternatives,
            ) from exc
        raise

    db.refresh(booking)
    return _to_booking_response(booking, room)


def list_bookings(
    db: Session,
    *,
    date_filter: date | None = None,
    room_id: int | None = None,
    clock: Clock,
) -> list[BookingResponse]:
    """List upcoming and ongoing active bookings ordered by start_at ASC."""
    now = to_ist(clock.now())
    stmt = (
        select(Booking, Room)
        .join(Room, Booking.room_id == Room.id)
        .where(Booking.status == "active", Booking.end_at > now)
    )
    if room_id is not None:
        stmt = stmt.where(Booking.room_id == room_id)
    if date_filter is not None:
        day_start = datetime(
            date_filter.year,
            date_filter.month,
            date_filter.day,
            0,
            0,
            0,
            tzinfo=IST,
        )
        day_end = day_start + timedelta(days=1)
        stmt = stmt.where(Booking.start_at >= day_start, Booking.start_at < day_end)

    stmt = stmt.order_by(Booking.start_at.asc(), Booking.id.asc())
    rows = db.execute(stmt).all()
    return [_to_booking_response(booking, room) for booking, room in rows]


def get_booking(db: Session, booking_id: int) -> BookingResponse:
    """Fetch a single booking with joined room details or raise NotFoundDomainError."""
    row = db.execute(
        select(Booking, Room)
        .join(Room, Booking.room_id == Room.id)
        .where(Booking.id == booking_id)
    ).first()
    if row is None:
        raise NotFoundDomainError("Booking not found.")
    booking, room = row
    return _to_booking_response(booking, room)


def update_booking(
    db: Session,
    booking_id: int,
    payload: BookingUpdate,
    clock: Clock,
) -> BookingResponse:
    """Lock and update an upcoming active booking, mapping 23P01 conflicts to 409."""
    booking = db.execute(
        select(Booking).where(Booking.id == booking_id).with_for_update()
    ).scalar_one_or_none()
    if booking is None:
        raise NotFoundDomainError("Booking not found.")

    now = to_ist(clock.now())
    if booking.status != "active" or now >= to_ist(booking.start_at):
        raise InvalidBookingStateError(
            "Only upcoming active bookings can be edited."
        )

    room = _get_active_room(
        db,
        payload.room_id,
        payload=payload,
        exclude_booking_id=booking.id,
    )
    start_at, end_at = _validate_booking_rules(
        db=db,
        payload=payload,
        room=room,
        clock=clock,
        exclude_booking_id=booking.id,
    )

    booking.room_id = room.id
    booking.employee_name = payload.employee_name
    booking.title = payload.title
    booking.attendees = payload.attendees
    booking.start_at = start_at
    booking.end_at = end_at
    booking.updated_at = now

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        if _pgcode(exc) == "23P01":
            alternatives = find_alternative_rooms(
                db,
                min_capacity=payload.attendees,
                start_at=start_at,
                end_at=end_at,
                exclude_room_id=room.id,
                exclude_booking_id=booking.id,
            )
            raise BookingConflictError(
                "Room is already booked for the selected time slot.",
                alternative_rooms=alternatives,
            ) from exc
        raise

    db.refresh(booking)
    return _to_booking_response(booking, room)


def cancel_booking(
    db: Session,
    booking_id: int,
    clock: Clock,
) -> BookingResponse:
    """Lock and soft-cancel an active upcoming or ongoing booking."""
    booking = db.execute(
        select(Booking).where(Booking.id == booking_id).with_for_update()
    ).scalar_one_or_none()
    if booking is None:
        raise NotFoundDomainError("Booking not found.")

    now = to_ist(clock.now())
    if booking.status != "active" or now >= to_ist(booking.end_at):
        raise InvalidBookingStateError(
            "Only active upcoming or ongoing bookings can be cancelled."
        )

    booking.status = "cancelled"
    booking.updated_at = now
    db.commit()
    db.refresh(booking)

    room = db.execute(select(Room).where(Room.id == booking.room_id)).scalar_one()
    return _to_booking_response(booking, room)
