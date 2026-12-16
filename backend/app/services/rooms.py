from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Room
from app.schemas.room import RoomResponse


def list_active_rooms(db: Session, min_capacity: int | None = None) -> list[RoomResponse]:
    """Return active rooms optionally filtered by minimum capacity, sorted by capacity then name."""
    stmt = select(Room).where(Room.is_active.is_(True))
    if min_capacity is not None:
        stmt = stmt.where(Room.capacity >= min_capacity)
    stmt = stmt.order_by(Room.capacity.asc(), Room.name.asc())
    rooms = db.execute(stmt).scalars().all()
    return [RoomResponse.model_validate(room) for room in rooms]
