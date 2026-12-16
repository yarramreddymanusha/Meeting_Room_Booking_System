import re
from datetime import date as dt_date
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, StrictInt, field_serializer, field_validator

from app.core.clock import to_ist
from app.schemas.common import format_ist_isoformat
from app.schemas.room import normalize_attendee_names

_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


class BookingCreate(BaseModel):
    """Request payload for creating a meeting room booking (POST /api/bookings)."""

    room_id: StrictInt = Field(..., ge=1)
    employee_name: str = Field(..., min_length=1, max_length=100)
    title: str = Field(..., min_length=1, max_length=200)
    attendees: StrictInt = Field(..., ge=1)
    attendee_names: list[str] = Field(default_factory=list)
    start_at: datetime
    end_at: datetime

    @field_validator("attendee_names", mode="before")
    @classmethod
    def validate_attendee_names(cls, value: object) -> list[str]:
        return normalize_attendee_names(value)

    @field_validator("employee_name", "title", mode="before")
    @classmethod
    def strip_required_text(cls, value: object) -> object:
        if isinstance(value, str):
            stripped = value.strip()
            if not stripped:
                raise ValueError("Field cannot be empty or whitespace only.")
            return stripped
        return value

    @field_validator("start_at", "end_at", mode="before")
    @classmethod
    def reject_numeric_timestamps(cls, value: object) -> object:
        if isinstance(value, (bool, int, float)):
            raise ValueError("Datetime must be an ISO 8601 string with timezone offset.")
        return value

    @field_validator("start_at", "end_at", mode="after")
    @classmethod
    def require_tz_and_normalize_ist(cls, value: datetime) -> datetime:
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("Datetime must include a timezone offset (e.g. +05:30).")
        return to_ist(value)


class BookingUpdate(BookingCreate):
    """Request payload for updating an upcoming booking (PUT /api/bookings/{id})."""


class BookingResponse(BaseModel):
    """Booking representation joined with room metadata."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    room_id: int
    room_name: str
    room_capacity: int
    room_location: str
    employee_name: str
    title: str
    attendees: int
    attendee_names: list[str] = Field(default_factory=list)
    start_at: datetime
    end_at: datetime
    status: Literal["active", "cancelled"]
    created_at: datetime
    updated_at: datetime

    @field_serializer("start_at", "end_at", "created_at", "updated_at", when_used="json")
    def serialize_ist_datetimes(self, value: datetime) -> str:
        return format_ist_isoformat(value)


class BookingFilterParams(BaseModel):
    """Validated query parameters for GET /api/bookings."""

    date: dt_date | None = None
    room_id: int | None = Field(default=None, ge=1)

    @field_validator("date", mode="before")
    @classmethod
    def validate_date_filter(cls, value: object) -> object:
        if value is None:
            return None
        if isinstance(value, str):
            stripped = value.strip()
            if not stripped:
                return None
            if not _DATE_RE.match(stripped):
                raise ValueError("date must be in YYYY-MM-DD format.")
            try:
                return dt_date.fromisoformat(stripped)
            except ValueError as exc:
                raise ValueError("date must be a valid YYYY-MM-DD calendar date.") from exc
        if isinstance(value, datetime) or not isinstance(value, dt_date):
            raise ValueError("date must be in YYYY-MM-DD format.")
        return value

    @field_validator("room_id", mode="before")
    @classmethod
    def normalize_room_id_filter(cls, value: object) -> object:
        if value is None:
            return None
        if isinstance(value, bool):
            raise ValueError("room_id must be a positive integer.")
        if isinstance(value, str):
            stripped = value.strip()
            if not stripped:
                return None
            return stripped
        return value
