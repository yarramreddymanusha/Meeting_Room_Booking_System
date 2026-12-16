from datetime import datetime

from pydantic import BaseModel, Field

from app.core.clock import IST
from app.schemas.room import RoomResponse


def format_ist_isoformat(dt: datetime) -> str:
    """Serialize a datetime as an ISO 8601 string in Asia/Kolkata (+05:30)."""
    if dt.tzinfo is None or dt.utcoffset() is None:
        return dt.replace(tzinfo=IST).isoformat()
    return dt.astimezone(IST).isoformat()


class ErrorDetail(BaseModel):
    """Structured API error payload."""

    code: str
    message: str
    fields: dict[str, str] = Field(default_factory=dict)
    alternative_rooms: list[RoomResponse] | None = None


class ErrorEnvelope(BaseModel):
    """Unified non-2xx error response envelope."""

    error: ErrorDetail
