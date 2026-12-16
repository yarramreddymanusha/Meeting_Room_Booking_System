from datetime import datetime
from typing import Protocol
from zoneinfo import ZoneInfo

from app.core.config import settings

IST = ZoneInfo(settings.APP_TIMEZONE)


def to_ist(dt: datetime, tz: ZoneInfo = IST) -> datetime:
    """Convert a timezone-aware datetime to the configured application timezone."""
    if dt.tzinfo is None or dt.utcoffset() is None:
        raise ValueError("Datetime must be timezone-aware.")
    return dt.astimezone(tz)


def floor_to_minute(dt: datetime, tz: ZoneInfo = IST) -> datetime:
    """Convert to IST and truncate seconds and microseconds."""
    return to_ist(dt, tz).replace(second=0, microsecond=0)


def format_ist_isoformat(dt: datetime) -> str:
    """Serialize a datetime as an ISO 8601 string in Asia/Kolkata (+05:30)."""
    if dt.tzinfo is None or dt.utcoffset() is None:
        return dt.replace(tzinfo=IST).isoformat()
    return dt.astimezone(IST).isoformat()


class Clock(Protocol):
    """Protocol for injectable server clocks."""

    def now(self) -> datetime: ...

    def floor_to_minute(self, dt: datetime) -> datetime: ...


class SystemClock:
    """Production clock anchored to Asia/Kolkata."""

    def __init__(self, timezone: str | ZoneInfo = IST) -> None:
        self.tz = ZoneInfo(timezone) if isinstance(timezone, str) else timezone

    def now(self) -> datetime:
        """Return the current timezone-aware IST datetime."""
        return datetime.now(self.tz)

    def floor_to_minute(self, dt: datetime) -> datetime:
        """Truncate seconds and microseconds of dt in IST."""
        return floor_to_minute(dt, self.tz)


def get_clock() -> SystemClock:
    """FastAPI dependency returning the application clock."""
    return SystemClock()
