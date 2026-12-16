"""SQLAlchemy ORM declarative base and model exports."""

from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    """Declarative base class for all ORM models."""


from app.models.booking import Booking  # noqa: E402
from app.models.booking_attendee import BookingAttendee  # noqa: E402
from app.models.employee import Employee  # noqa: E402
from app.models.room import Room  # noqa: E402

__all__ = ["Base", "Room", "Booking", "Employee", "BookingAttendee"]
