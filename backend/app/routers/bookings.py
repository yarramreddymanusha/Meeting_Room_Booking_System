from fastapi import APIRouter, Depends, Query, status
from pydantic import ValidationError
from sqlalchemy.orm import Session

from app.core.clock import Clock, get_clock
from app.core.database import get_db
from app.core.errors import validation_error_from_pydantic
from app.schemas.booking import (
    BookingCreate,
    BookingFilterParams,
    BookingResponse,
    BookingUpdate,
)
from app.services.bookings import (
    cancel_booking,
    create_booking,
    get_booking,
    list_bookings,
    update_booking,
)

router = APIRouter(tags=["bookings"])


@router.get("/bookings", response_model=list[BookingResponse])
def get_bookings_endpoint(
    date: str | None = Query(default=None),
    room_id: str | None = Query(default=None),
    db: Session = Depends(get_db),
    clock: Clock = Depends(get_clock),
) -> list[BookingResponse]:
    """List active upcoming and ongoing bookings with optional IST date and room filters."""
    try:
        filters = BookingFilterParams(date=date, room_id=room_id)
    except ValidationError as exc:
        raise validation_error_from_pydantic(exc) from exc
    return list_bookings(
        db,
        date_filter=filters.date,
        room_id=filters.room_id,
        clock=clock,
    )


@router.get("/bookings/{booking_id}", response_model=BookingResponse)
def get_booking_endpoint(
    booking_id: int,
    db: Session = Depends(get_db),
) -> BookingResponse:
    """Retrieve a single booking by ID."""
    return get_booking(db, booking_id)


@router.post(
    "/bookings",
    response_model=BookingResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_booking_endpoint(
    payload: BookingCreate,
    db: Session = Depends(get_db),
    clock: Clock = Depends(get_clock),
) -> BookingResponse:
    """Create a new meeting room booking."""
    return create_booking(db, payload, clock)


@router.put("/bookings/{booking_id}", response_model=BookingResponse)
def update_booking_endpoint(
    booking_id: int,
    payload: BookingUpdate,
    db: Session = Depends(get_db),
    clock: Clock = Depends(get_clock),
) -> BookingResponse:
    """Update an upcoming active booking."""
    return update_booking(db, booking_id, payload, clock)


@router.post("/bookings/{booking_id}/cancel", response_model=BookingResponse)
def cancel_booking_endpoint(
    booking_id: int,
    db: Session = Depends(get_db),
    clock: Clock = Depends(get_clock),
) -> BookingResponse:
    """Cancel an upcoming or ongoing active booking."""
    return cancel_booking(db, booking_id, clock)
