"""SQLAlchemy ORM declarative base and model exports."""

from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    """Declarative base class for all ORM models."""


from app.models.booking import Booking  # noqa: E402
from app.models.room import Room  # noqa: E402

__all__ = ["Base", "Room", "Booking"]
