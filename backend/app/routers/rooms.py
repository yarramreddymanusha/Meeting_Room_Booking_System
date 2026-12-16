from fastapi import APIRouter, Depends, Query
from pydantic import ValidationError
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.errors import validation_error_from_pydantic
from app.schemas.room import (
    AvailabilityQueryParams,
    RoomAvailabilityResponse,
    RoomFilterParams,
    RoomResponse,
)
from app.services.rooms import check_room_availability, list_active_rooms

router = APIRouter(tags=["rooms"])


@router.get("/rooms", response_model=list[RoomResponse])
def get_rooms(
    min_capacity: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[RoomResponse]:
    """List active meeting rooms sorted by capacity ASC, name ASC."""
    try:
        filters = RoomFilterParams(min_capacity=min_capacity)
    except ValidationError as exc:
        raise validation_error_from_pydantic(exc) from exc
    return list_active_rooms(db, min_capacity=filters.min_capacity)


@router.get("/availability", response_model=RoomAvailabilityResponse)
def get_room_availability(
    room_id: str | None = Query(default=None),
    min_capacity: str | None = Query(default=None),
    start_at: str | None = Query(default=None),
    end_at: str | None = Query(default=None),
    exclude_booking_id: str | None = Query(default=None),
    attendee_names: list[str] = Query(default=[]),
    db: Session = Depends(get_db),
) -> RoomAvailabilityResponse:
    """Check selected room/attendee availability and suggest alternative active rooms."""
    try:
        params = AvailabilityQueryParams(
            room_id=room_id,
            min_capacity=min_capacity,
            start_at=start_at,
            end_at=end_at,
            exclude_booking_id=exclude_booking_id,
            attendee_names=attendee_names,
        )
    except ValidationError as exc:
        raise validation_error_from_pydantic(exc) from exc
    return check_room_availability(
        db,
        room_id=params.room_id,
        min_capacity=params.min_capacity,
        start_at=params.start_at,
        end_at=params.end_at,
        exclude_booking_id=params.exclude_booking_id,
        attendee_names=params.attendee_names,
    )
