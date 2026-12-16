"""Idempotent seed script for default Mirafra meeting rooms."""

import os
from pathlib import Path
import sys

from sqlalchemy import create_engine
from sqlalchemy.dialects.postgresql import insert as pg_insert

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.models.room import Room  # noqa: E402

SEED_ROOMS: list[dict[str, object]] = [
    {
        "name": "Huddle Pod A",
        "capacity": 4,
        "location": "Floor 1 - North Wing",
        "is_active": True,
    },
    {
        "name": "Focus Room B",
        "capacity": 4,
        "location": "Floor 1 - South Wing",
        "is_active": True,
    },
    {
        "name": "Synergy Room",
        "capacity": 8,
        "location": "Floor 2 - East Wing",
        "is_active": True,
    },
    {
        "name": "Sprint Lab",
        "capacity": 10,
        "location": "Floor 2 - West Wing",
        "is_active": True,
    },
    {
        "name": "Boardroom",
        "capacity": 16,
        "location": "Floor 3 - Executive Suite",
        "is_active": True,
    },
    {
        "name": "Townhall Annex",
        "capacity": 24,
        "location": "Floor 3 - Central Atrium",
        "is_active": True,
    },
]


def seed_rooms(database_url: str | None = None) -> int:
    """Insert default rooms idempotently using PostgreSQL ON CONFLICT DO NOTHING."""
    url = database_url or os.getenv("DATABASE_URL")
    if not url:
        raise RuntimeError("DATABASE_URL environment variable must be set.")
    if url.startswith("sqlite"):
        raise RuntimeError("SQLite is not supported; PostgreSQL is required.")

    engine = create_engine(url)
    try:
        stmt = (
            pg_insert(Room)
            .values(SEED_ROOMS)
            .on_conflict_do_nothing(index_elements=["name"])
        )
        with engine.begin() as conn:
            result = conn.execute(stmt)
            return result.rowcount if result.rowcount is not None else 0
    finally:
        engine.dispose()


def main() -> None:
    """CLI entrypoint for room seeding."""
    inserted = seed_rooms()
    print(f"Seed complete: {inserted} new room(s) inserted.")


if __name__ == "__main__":
    main()
