"""Initial PostgreSQL schema with btree_gist, rooms, bookings, and no_room_overlap.

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-16 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "0001_initial_schema"
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Create btree_gist extension, rooms/bookings tables, constraints, and indexes."""
    op.execute("CREATE EXTENSION IF NOT EXISTS btree_gist")

    op.create_table(
        "rooms",
        sa.Column("id", sa.Integer(), sa.Identity(always=True), nullable=False),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("capacity", sa.Integer(), nullable=False),
        sa.Column("location", sa.String(length=150), nullable=False),
        sa.Column(
            "is_active",
            sa.Boolean(),
            server_default=sa.text("true"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("name", name="uq_rooms_name"),
        sa.CheckConstraint("capacity > 0", name="ck_rooms_capacity_positive"),
    )

    op.create_table(
        "bookings",
        sa.Column("id", sa.Integer(), sa.Identity(always=True), nullable=False),
        sa.Column("room_id", sa.Integer(), nullable=False),
        sa.Column("employee_name", sa.String(length=100), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("attendees", sa.Integer(), nullable=False),
        sa.Column("start_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("end_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "status",
            sa.String(length=10),
            server_default=sa.text("'active'"),
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(
            ["room_id"],
            ["rooms.id"],
            name="fk_bookings_room_id_rooms",
            ondelete="RESTRICT",
        ),
        sa.CheckConstraint(
            "btrim(employee_name) <> ''",
            name="ck_bookings_employee_name_not_blank",
        ),
        sa.CheckConstraint(
            "btrim(title) <> ''",
            name="ck_bookings_title_not_blank",
        ),
        sa.CheckConstraint("attendees > 0", name="ck_bookings_attendees_positive"),
        sa.CheckConstraint(
            "status IN ('active', 'cancelled')",
            name="ck_bookings_status_valid",
        ),
        sa.CheckConstraint("end_at > start_at", name="ck_bookings_end_after_start"),
        sa.CheckConstraint(
            "(start_at AT TIME ZONE 'Asia/Kolkata')::date "
            "= (end_at AT TIME ZONE 'Asia/Kolkata')::date",
            name="ck_bookings_same_ist_date",
        ),
    )

    op.execute(
        """
        ALTER TABLE bookings
        ADD CONSTRAINT no_room_overlap
        EXCLUDE USING gist (
            room_id WITH =,
            tstzrange(start_at, end_at, '[)') WITH &&
        )
        WHERE (status = 'active')
        """
    )

    op.create_index(
        "ix_bookings_upcoming",
        "bookings",
        ["end_at"],
        unique=False,
        postgresql_where=sa.text("status = 'active'"),
    )
    op.create_index(
        "ix_bookings_room_start",
        "bookings",
        ["room_id", "start_at"],
        unique=False,
    )


def downgrade() -> None:
    """Drop bookings indexes and tables cleanly."""
    op.drop_index("ix_bookings_room_start", table_name="bookings")
    op.drop_index("ix_bookings_upcoming", table_name="bookings")
    op.drop_table("bookings")
    op.drop_table("rooms")
