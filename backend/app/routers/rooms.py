from fastapi import APIRouter, Depends, Query
from pydantic import ValidationError
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.errors import validation_error_from_pydantic
from app.schemas.room import RoomFilterParams, RoomResponse
from app.services.rooms import list_active_rooms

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
