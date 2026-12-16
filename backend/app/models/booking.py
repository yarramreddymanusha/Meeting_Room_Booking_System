"""Booking SQLAlchemy ORM model."""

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
    func,
    text,
)
from sqlalchemy.dialects.postgresql import ExcludeConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models import Base

if TYPE_CHECKING:
    from app.models.booking_attendee import BookingAttendee
    from app.models.room import Room


class Booking(Base):
    """Meeting room booking entity mapped to the `bookings` table."""

    __tablename__ = "bookings"
    __table_args__ = (
        CheckConstraint(
            "btrim(employee_name) <> ''",
            name="ck_bookings_employee_name_not_blank",
        ),
        CheckConstraint(
            "btrim(title) <> ''",
            name="ck_bookings_title_not_blank",
        ),
        CheckConstraint("attendees > 0", name="ck_bookings_attendees_positive"),
        CheckConstraint(
            "status IN ('active', 'cancelled')",
            name="ck_bookings_status_valid",
        ),
        CheckConstraint("end_at > start_at", name="ck_bookings_end_after_start"),
        CheckConstraint(
            "(start_at AT TIME ZONE 'Asia/Kolkata')::date "
            "= (end_at AT TIME ZONE 'Asia/Kolkata')::date",
            name="ck_bookings_same_ist_date",
        ),
        ExcludeConstraint(
            ("room_id", "="),
            (text("tstzrange(start_at, end_at, '[)')"), "&&"),
            name="no_room_overlap",
            using="gist",
            where=text("status = 'active'"),
        ),
        Index(
            "ix_bookings_upcoming",
            "end_at",
            postgresql_where=text("status = 'active'"),
        ),
        Index("ix_bookings_room_start", "room_id", "start_at"),
    )

    id: Mapped[int] = mapped_column(Integer, Identity(always=True), primary_key=True)
    room_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("rooms.id", ondelete="RESTRICT"),
        nullable=False,
    )
    employee_name: Mapped[str] = mapped_column(String(100), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    attendees: Mapped[int] = mapped_column(Integer, nullable=False)
    start_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    end_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    status: Mapped[str] = mapped_column(
        String(10),
        nullable=False,
        server_default=text("'active'"),
        default="active",
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    room: Mapped["Room"] = relationship("Room", back_populates="bookings")
    attendee_rows: Mapped[list["BookingAttendee"]] = relationship(
        "BookingAttendee",
        back_populates="booking",
        cascade="all, delete-orphan",
        order_by="BookingAttendee.id",
    )
