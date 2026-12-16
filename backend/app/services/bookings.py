from datetime import date, datetime, timedelta

from sqlalchemy import delete, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.core.clock import IST, Clock, to_ist
from app.core.errors import (
    AttendeeConflictError,
    BookingConflictError,
    InvalidBookingStateError,
    NotFoundDomainError,
    ValidationDomainError,
)
from app.models import Booking, BookingAttendee, Room
from app.schemas.booking import BookingCreate, BookingResponse, BookingUpdate
from app.schemas.room import AttendeeConflictDetail
from app.services.rooms import (
    find_alternative_rooms,
    find_unavailable_attendees,
    has_room_conflict,
)


def _pgcode(exc: IntegrityError) -> str | None:
    """Extract PostgreSQL SQLSTATE from a SQLAlchemy IntegrityError."""
    orig = exc.orig
    return getattr(orig, "pgcode", None) or getattr(orig, "sqlstate", None)


def _pg_constraint_name(exc: IntegrityError) -> str | None:
    """Extract PostgreSQL constraint name from a SQLAlchemy IntegrityError when available."""
    orig = exc.orig
    diag = getattr(orig, "diag", None)
    return getattr(diag, "constraint_name", None)


def _to_booking_response(
    booking: Booking,
    room: Room,
    attendee_names: list[str] | None = None,
) -> BookingResponse:
    """Assemble BookingResponse from joined Booking, Room, and attendee rows."""
    resolved_names = (
        list(attendee_names)
        if attendee_names is not None
        else [row.attendee_name for row in booking.attendee_rows]
    )
    return BookingResponse(
        id=booking.id,
        room_id=booking.room_id,
        room_name=room.name,
        room_capacity=room.capacity,
        room_location=room.location,
        employee_name=booking.employee_name,
        title=booking.title,
        attendees=booking.attendees,
        attendee_names=resolved_names,
        start_at=booking.start_at,
        end_at=booking.end_at,
        status=booking.status,  # type: ignore[arg-type]
        created_at=booking.created_at,
        updated_at=booking.updated_at,
    )


def _build_attendee_rows(
    *,
    booking_id: int,
    attendee_names: list[str],
    start_at: datetime,
    end_at: datetime,
) -> list[BookingAttendee]:
    return [
        BookingAttendee(
            booking_id=booking_id,
            attendee_name=name,
            attendee_key=name.casefold(),
            start_at=start_at,
            end_at=end_at,
            status="active",
        )
        for name in attendee_names
    ]


def _validate_booking_rules(
    *,
    db: Session,
    payload: BookingCreate,
    room: Room,
    clock: Clock,
    exclude_booking_id: int | None = None,
) -> tuple[datetime, datetime]:
    """Enforce capacity, attendee count alignment, chronological ordering, IST same-day, and minute rules."""
    start_at = to_ist(payload.start_at)
    end_at = to_ist(payload.end_at)
    min_allowed_start = clock.floor_to_minute(clock.now())
    selected_count = len(payload.attendee_names)

    fields: dict[str, str] = {}
    if selected_count > payload.attendees:
        fields["attendees"] = (
            f"Attendees count ({payload.attendees}) cannot be less than selected attendees ({selected_count})."
        )
    elif payload.attendees > room.capacity:
        fields["attendees"] = f"Attendees cannot exceed room capacity ({room.capacity})."

    if end_at <= start_at:
        fields["end_at"] = "End time must be after start time."
    elif start_at.date() != end_at.date():
        fields["end_at"] = "Booking cannot cross midnight in Asia/Kolkata."
    if start_at < min_allowed_start:
        fields["start_at"] = "Start time cannot be in the past."

    if fields:
        valid_window = "start_at" not in fields and "end_at" not in fields
        required_capacity = max(payload.attendees, selected_count)
        alternative_rooms = None
        unavailable_attendees: list[AttendeeConflictDetail] | None = None
        if "attendees" in fields:
            alternative_rooms = find_alternative_rooms(
                db,
                min_capacity=required_capacity,
                start_at=start_at if valid_window else None,
                end_at=end_at if valid_window else None,
                exclude_room_id=room.id,
                exclude_booking_id=exclude_booking_id,
            )
        if valid_window and payload.attendee_names:
            found_conflicts = find_unavailable_attendees(
                db,
                attendee_names=payload.attendee_names,
                start_at=start_at,
                end_at=end_at,
                exclude_booking_id=exclude_booking_id,
            )
            unavailable_attendees = found_conflicts or None

        raise ValidationDomainError(
            "Please correct the highlighted fields.",
            fields=fields,
            alternative_rooms=alternative_rooms,
            unavailable_attendees=unavailable_attendees,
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
        unavailable_attendees = None
        if payload is not None:
            start_at = to_ist(payload.start_at)
            end_at = to_ist(payload.end_at)
            valid_window = end_at > start_at and start_at.date() == end_at.date()
            required_capacity = max(payload.attendees, len(payload.attendee_names))
            alternative_rooms = find_alternative_rooms(
                db,
                min_capacity=required_capacity,
                start_at=start_at if valid_window else None,
                end_at=end_at if valid_window else None,
                exclude_booking_id=exclude_booking_id,
            )
            if valid_window and payload.attendee_names:
                found_conflicts = find_unavailable_attendees(
                    db,
                    attendee_names=payload.attendee_names,
                    start_at=start_at,
                    end_at=end_at,
                    exclude_booking_id=exclude_booking_id,
                )
                unavailable_attendees = found_conflicts or None
        raise NotFoundDomainError(
            "Room not found or inactive.",
            alternative_rooms=alternative_rooms,
            unavailable_attendees=unavailable_attendees,
        )
    return room


def _check_pre_commit_attendee_conflicts(
    db: Session,
    *,
    payload: BookingCreate,
    room: Room,
    start_at: datetime,
    end_at: datetime,
    exclude_booking_id: int | None = None,
) -> None:
    """Reject unavailable attendees before commit so room conflicts never mask attendee conflicts."""
    if not payload.attendee_names:
        return

    unavailable = find_unavailable_attendees(
        db,
        attendee_names=payload.attendee_names,
        start_at=start_at,
        end_at=end_at,
        exclude_booking_id=exclude_booking_id,
    )
    if not unavailable:
        return

    alternatives = None
    if has_room_conflict(
        db,
        room_id=room.id,
        start_at=start_at,
        end_at=end_at,
        exclude_booking_id=exclude_booking_id,
    ):
        alternatives = find_alternative_rooms(
            db,
            min_capacity=max(payload.attendees, len(payload.attendee_names)),
            start_at=start_at,
            end_at=end_at,
            exclude_room_id=room.id,
            exclude_booking_id=exclude_booking_id,
        )

    names = ", ".join(item.attendee_name for item in unavailable)
    raise AttendeeConflictError(
        f"Selected attendee(s) unavailable for this time slot: {names}.",
        unavailable_attendees=unavailable,
        alternative_rooms=alternatives,
    )


def _handle_overlap_integrity_error(
    db: Session,
    exc: IntegrityError,
    *,
    payload: BookingCreate,
    room: Room,
    start_at: datetime,
    end_at: datetime,
    exclude_booking_id: int | None = None,
) -> None:
    """Map PostgreSQL 23P01 exclusion violations (room or attendee) to structured 409 errors."""
    db.rollback()
    if _pgcode(exc) != "23P01":
        raise exc

    constraint_name = _pg_constraint_name(exc)
    unavailable = find_unavailable_attendees(
        db,
        attendee_names=payload.attendee_names,
        start_at=start_at,
        end_at=end_at,
        exclude_booking_id=exclude_booking_id,
    )
    if constraint_name == "no_attendee_overlap":
        names = ", ".join(item.attendee_name for item in unavailable)
        message = (
            f"Selected attendee(s) unavailable for this time slot: {names}."
            if names
            else "One or more selected attendees are unavailable for the selected time slot."
        )
        raise AttendeeConflictError(
            message,
            unavailable_attendees=unavailable,
        ) from exc

    alternatives = find_alternative_rooms(
        db,
        min_capacity=max(payload.attendees, len(payload.attendee_names)),
        start_at=start_at,
        end_at=end_at,
        exclude_room_id=room.id,
        exclude_booking_id=exclude_booking_id,
    )
    raise BookingConflictError(
        "Room is already booked for the selected time slot.",
        alternative_rooms=alternatives,
        unavailable_attendees=unavailable or None,
    ) from exc


def create_booking(
    db: Session,
    payload: BookingCreate,
    clock: Clock,
) -> BookingResponse:
    """Create a new active booking, enforcing room and attendee exclusion constraints."""
    room = _get_active_room(db, payload.room_id, payload=payload)
    start_at, end_at = _validate_booking_rules(
        db=db,
        payload=payload,
        room=room,
        clock=clock,
    )
    _check_pre_commit_attendee_conflicts(
        db,
        payload=payload,
        room=room,
        start_at=start_at,
        end_at=end_at,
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
        db.flush()
        for row in _build_attendee_rows(
            booking_id=booking.id,
            attendee_names=payload.attendee_names,
            start_at=start_at,
            end_at=end_at,
        ):
            db.add(row)
        db.commit()
    except IntegrityError as exc:
        _handle_overlap_integrity_error(
            db,
            exc,
            payload=payload,
            room=room,
            start_at=start_at,
            end_at=end_at,
        )

    db.refresh(booking)
    return _to_booking_response(booking, room, payload.attendee_names)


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
        .options(selectinload(Booking.attendee_rows))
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
    """Fetch a single booking with joined room and attendee details or raise NotFoundDomainError."""
    row = db.execute(
        select(Booking, Room)
        .join(Room, Booking.room_id == Room.id)
        .options(selectinload(Booking.attendee_rows))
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
    """Lock and update an upcoming active booking, enforcing room and attendee overlap safety."""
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
    _check_pre_commit_attendee_conflicts(
        db,
        payload=payload,
        room=room,
        start_at=start_at,
        end_at=end_at,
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
        db.execute(delete(BookingAttendee).where(BookingAttendee.booking_id == booking.id))
        db.flush()
        for row in _build_attendee_rows(
            booking_id=booking.id,
            attendee_names=payload.attendee_names,
            start_at=start_at,
            end_at=end_at,
        ):
            db.add(row)
        db.commit()
    except IntegrityError as exc:
        _handle_overlap_integrity_error(
            db,
            exc,
            payload=payload,
            room=room,
            start_at=start_at,
            end_at=end_at,
            exclude_booking_id=booking_id,
        )

    db.refresh(booking)
    return _to_booking_response(booking, room, payload.attendee_names)


def cancel_booking(
    db: Session,
    booking_id: int,
    clock: Clock,
) -> BookingResponse:
    """Lock and soft-cancel an active upcoming or ongoing booking and release its attendees."""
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
    db.execute(
        update(BookingAttendee)
        .where(BookingAttendee.booking_id == booking.id)
        .values(status="cancelled")
    )
    db.commit()
    db.refresh(booking)

    room = db.execute(select(Room).where(Room.id == booking.room_id)).scalar_one()
    attendee_names = list(
        db.execute(
            select(BookingAttendee.attendee_name)
            .where(BookingAttendee.booking_id == booking.id)
            .order_by(BookingAttendee.id.asc())
        )
        .scalars()
        .all()
    )
    return _to_booking_response(booking, room, attendee_names)
