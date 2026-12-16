"""Room SQLAlchemy ORM model."""

from typing import TYPE_CHECKING

from sqlalchemy import Boolean, CheckConstraint, Identity, Integer, String, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models import Base

if TYPE_CHECKING:
    from app.models.booking import Booking


class Room(Base):
    """Meeting room entity mapped to the `rooms` table."""

    __tablename__ = "rooms"
    __table_args__ = (
        CheckConstraint("capacity > 0", name="ck_rooms_capacity_positive"),
    )

    id: Mapped[int] = mapped_column(Integer, Identity(always=True), primary_key=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False, unique=True)
    capacity: Mapped[int] = mapped_column(Integer, nullable=False)
    location: Mapped[str] = mapped_column(String(150), nullable=False)
    is_active: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        server_default=text("true"),
        default=True,
    )

    bookings: Mapped[list["Booking"]] = relationship(
        "Booking",
        back_populates="room",
    )
