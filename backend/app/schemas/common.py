from pydantic import BaseModel, Field

from app.core.clock import format_ist_isoformat
from app.schemas.room import AttendeeConflictDetail, RoomResponse


class ErrorDetail(BaseModel):
    """Structured API error payload."""

    code: str
    message: str
    fields: dict[str, str] = Field(default_factory=dict)
    alternative_rooms: list[RoomResponse] | None = None
    unavailable_attendees: list[AttendeeConflictDetail] | None = None


class ErrorEnvelope(BaseModel):
    """Unified non-2xx error response envelope."""

    error: ErrorDetail


__all__ = ["ErrorDetail", "ErrorEnvelope", "format_ist_isoformat"]
