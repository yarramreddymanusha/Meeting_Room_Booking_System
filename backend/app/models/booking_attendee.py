"""BookingAttendee SQLAlchemy ORM model."""

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Identity,
    Index,
    Integer,
    String,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import ExcludeConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models import Base

if TYPE_CHECKING:
    from app.models.booking import Booking


class BookingAttendee(Base):
    """Per-booking attendee schedule row enforcing non-overlapping attendee intervals."""

    __tablename__ = "booking_attendees"
    __table_args__ = (
        UniqueConstraint("booking_id", "attendee_key", name="uq_booking_attendees_booking_key"),
        CheckConstraint(
            "btrim(attendee_name) <> ''",
            name="ck_booking_attendees_name_not_blank",
        ),
        CheckConstraint(
            "btrim(attendee_key) <> ''",
            name="ck_booking_attendees_key_not_blank",
        ),
        CheckConstraint("end_at > start_at", name="ck_booking_attendees_end_after_start"),
        CheckConstraint(
            "status IN ('active', 'cancelled')",
            name="ck_booking_attendees_status_valid",
        ),
        ExcludeConstraint(
            ("attendee_key", "="),
            (text("tstzrange(start_at, end_at, '[)')"), "&&"),
            name="no_attendee_overlap",
            using="gist",
            where=text("status = 'active'"),
        ),
        Index("ix_booking_attendees_booking_id", "booking_id"),
        Index(
            "ix_booking_attendees_active_key_window",
            "attendee_key",
            "start_at",
            "end_at",
            postgresql_where=text("status = 'active'"),
        ),
    )

    id: Mapped[int] = mapped_column(Integer, Identity(always=True), primary_key=True)
    booking_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("bookings.id", ondelete="CASCADE"),
        nullable=False,
    )
    attendee_name: Mapped[str] = mapped_column(String(100), nullable=False)
    attendee_key: Mapped[str] = mapped_column(String(100), nullable=False)
    start_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    end_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    status: Mapped[str] = mapped_column(
        String(10),
        nullable=False,
        server_default=text("'active'"),
        default="active",
    )

    booking: Mapped["Booking"] = relationship("Booking", back_populates="attendee_rows")
