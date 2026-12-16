from datetime import datetime

from pydantic import BaseModel, field_serializer

from app.schemas.common import format_ist_isoformat


class HealthResponse(BaseModel):
    """Health check response returned by GET /api/health."""

    status: str
    database: str


class DashboardResponse(BaseModel):
    """Operational summary returned by GET /api/dashboard."""

    total_rooms: int
    todays_bookings: int
    occupied_now: int
    available_now: int
    as_of: datetime

    @field_serializer("as_of", when_used="json")
    def serialize_as_of(self, value: datetime) -> str:
        return format_ist_isoformat(value)
