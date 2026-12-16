from pydantic import BaseModel, ConfigDict, Field, field_validator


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
        if value is None:
            return None
        if isinstance(value, bool):
            raise ValueError("min_capacity must be a positive integer.")
        if isinstance(value, str):
            stripped = value.strip()
            if not stripped:
                return None
            return stripped
        return value
