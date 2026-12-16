from datetime import datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.clock import IST, Clock, to_ist
from app.models import Booking, Room
from app.schemas.dashboard import DashboardResponse


def get_dashboard_metrics(db: Session, clock: Clock) -> DashboardResponse:
    """Compute operational dashboard counts in a single consistent IST-anchored read."""
    now = to_ist(clock.now())
    today_ist = now.date()
    day_start = datetime(today_ist.year, today_ist.month, today_ist.day, 0, 0, 0, tzinfo=IST)
    day_end = day_start + timedelta(days=1)

    total_rooms_sq = (
        select(func.count(Room.id))
        .where(Room.is_active.is_(True))
        .scalar_subquery()
    )
    todays_bookings_sq = (
        select(func.count(Booking.id))
        .where(
            Booking.status == "active",
            Booking.start_at >= day_start,
            Booking.start_at < day_end,
        )
        .scalar_subquery()
    )
    occupied_now_sq = (
        select(func.count(func.distinct(Booking.room_id)))
        .select_from(Booking)
        .join(Room, Booking.room_id == Room.id)
        .where(
            Room.is_active.is_(True),
            Booking.status == "active",
            Booking.start_at <= now,
            Booking.end_at > now,
        )
        .scalar_subquery()
    )

    row = db.execute(
        select(
            total_rooms_sq.label("total_rooms"),
            todays_bookings_sq.label("todays_bookings"),
            occupied_now_sq.label("occupied_now"),
        )
    ).one()

    total_rooms = int(row.total_rooms or 0)
    todays_bookings = int(row.todays_bookings or 0)
    occupied_now = int(row.occupied_now or 0)
    available_now = max(0, total_rooms - occupied_now)

    return DashboardResponse(
        total_rooms=total_rooms,
        todays_bookings=todays_bookings,
        occupied_now=occupied_now,
        available_now=available_now,
        as_of=now,
    )
