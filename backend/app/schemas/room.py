from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_serializer, field_validator, model_validator

from app.core.clock import format_ist_isoformat, to_ist


def _normalize_optional_int(value: object, field_name: str) -> object:
    if value is None:
        return None
    if isinstance(value, bool):
        raise ValueError(f"{field_name} must be a positive integer.")
    if isinstance(value, str):
        stripped = value.strip()
        if not stripped:
            return None
        return stripped
    return value


def normalize_attendee_names(value: object) -> list[str]:
    """Validate, trim, and case-insensitively deduplicate attendee display names."""
    if value is None:
        return []
    if not isinstance(value, list):
        raise ValueError("attendee_names must be a list of employee names.")

    seen_keys: set[str] = set()
    normalized: list[str] = []
    for item in value:
        if not isinstance(item, str):
            raise ValueError("Each attendee name must be a string.")
        cleaned = " ".join(item.split())
        if not cleaned:
            raise ValueError("Attendee names cannot be empty.")
        if len(cleaned) > 100:
            raise ValueError("Attendee name must be 100 characters or fewer.")
        key = cleaned.casefold()
        if key not in seen_keys:
            seen_keys.add(key)
            normalized.append(cleaned)
    return normalized


class EmployeeResponse(BaseModel):
    """Public employee representation returned by GET /api/employees."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    department: str
    is_active: bool


class AttendeeConflictDetail(BaseModel):
    """Details about an attendee who has an overlapping active booking."""

    attendee_name: str
    conflicting_booking_id: int
    conflicting_title: str
    room_name: str
    start_at: datetime
    end_at: datetime

    @field_serializer("start_at", "end_at", when_used="json")
    def serialize_ist_datetimes(self, value: datetime) -> str:
        return format_ist_isoformat(value)


class RoomResponse(BaseModel):
    """Public room representation returned by GET /api/rooms."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    capacity: int
    location: str
    is_active: bool


class RoomFilterParams(BaseModel):
    """Validated query parameters for GET /api/rooms."""

    min_capacity: int | None = Field(default=None, ge=1)

    @field_validator("min_capacity", mode="before")
    @classmethod
    def normalize_min_capacity(cls, value: object) -> object:
        return _normalize_optional_int(value, "min_capacity")


class AvailabilityQueryParams(BaseModel):
    """Validated query parameters for GET /api/availability."""

    room_id: int | None = Field(default=None, ge=1)
    min_capacity: int = Field(default=1, ge=1)
    exclude_booking_id: int | None = Field(default=None, ge=1)
    start_at: datetime | None = None
    end_at: datetime | None = None
    attendee_names: list[str] = Field(default_factory=list)

    @field_validator("room_id", "exclude_booking_id", mode="before")
    @classmethod
    def normalize_optional_ids(cls, value: object, info: object) -> object:
        field_name = getattr(info, "field_name", "id")
        return _normalize_optional_int(value, str(field_name))

    @field_validator("min_capacity", mode="before")
    @classmethod
    def normalize_min_capacity_default(cls, value: object) -> object:
        normalized = _normalize_optional_int(value, "min_capacity")
        return 1 if normalized is None else normalized

    @field_validator("attendee_names", mode="before")
    @classmethod
    def validate_attendee_names(cls, value: object) -> list[str]:
        return normalize_attendee_names(value)

    @field_validator("start_at", "end_at", mode="before")
    @classmethod
    def normalize_optional_datetime_string(cls, value: object) -> object:
        if value is None:
            return None
        if isinstance(value, (bool, int, float)):
            raise ValueError("Datetime must be an ISO 8601 string with timezone offset.")
        if isinstance(value, str):
            stripped = value.strip()
            return stripped or None
        return value

    @field_validator("start_at", "end_at", mode="after")
    @classmethod
    def require_tz_and_normalize_ist(cls, value: datetime | None) -> datetime | None:
        if value is None:
            return None
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("Datetime must include a timezone offset (e.g. +05:30).")
        return to_ist(value)

    @model_validator(mode="after")
    def validate_time_window(self) -> "AvailabilityQueryParams":
        if (self.start_at is None) != (self.end_at is None):
            raise ValueError("Both start_at and end_at must be provided together.")
        if self.start_at is not None and self.end_at is not None:
            if self.end_at <= self.start_at:
                raise ValueError("End time must be after start time.")
            if self.start_at.date() != self.end_at.date():
                raise ValueError("Booking cannot cross midnight in Asia/Kolkata.")
        return self


class RoomAvailabilityResponse(BaseModel):
    """Availability status of a selected room, attendees, and suggested alternative rooms."""

    selected_room_id: int | None = None
    selected_room_active: bool | None = None
    selected_room_capacity: int | None = None
    selected_room_available: bool | None = None
    unavailability_reason: Literal[
        "inactive_or_missing",
        "capacity_exceeded",
        "time_conflict",
        "attendee_conflict",
    ] | None = None
    attendees_available: bool = True
    unavailable_attendees: list[AttendeeConflictDetail] = Field(default_factory=list)
    alternatives: list[RoomResponse]
