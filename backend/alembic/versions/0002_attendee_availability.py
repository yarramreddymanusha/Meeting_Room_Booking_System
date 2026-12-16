"""Add employees and booking_attendees with no_attendee_overlap exclusion constraint.

Revision ID: 0002_attendee_availability
Revises: 0001_initial_schema
Create Date: 2026-12-16 23:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "0002_attendee_availability"
down_revision: Union[str, Sequence[str], None] = "0001_initial_schema"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Create employees and booking_attendees tables, constraints, and indexes."""
    op.execute("CREATE EXTENSION IF NOT EXISTS btree_gist")

    op.create_table(
        "employees",
        sa.Column("id", sa.Integer(), sa.Identity(always=True), nullable=False),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column(
            "department",
            sa.String(length=100),
            server_default=sa.text("''"),
            nullable=False,
        ),
        sa.Column(
            "is_active",
            sa.Boolean(),
            server_default=sa.text("true"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("name", name="uq_employees_name"),
        sa.CheckConstraint("btrim(name) <> ''", name="ck_employees_name_not_blank"),
    )

    op.create_table(
        "booking_attendees",
        sa.Column("id", sa.Integer(), sa.Identity(always=True), nullable=False),
        sa.Column("booking_id", sa.Integer(), nullable=False),
        sa.Column("attendee_name", sa.String(length=100), nullable=False),
        sa.Column("attendee_key", sa.String(length=100), nullable=False),
        sa.Column("start_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("end_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "status",
            sa.String(length=10),
            server_default=sa.text("'active'"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(
            ["booking_id"],
            ["bookings.id"],
            name="fk_booking_attendees_booking_id_bookings",
            ondelete="CASCADE",
        ),
        sa.UniqueConstraint(
            "booking_id",
            "attendee_key",
            name="uq_booking_attendees_booking_key",
        ),
        sa.CheckConstraint(
            "btrim(attendee_name) <> ''",
            name="ck_booking_attendees_name_not_blank",
        ),
        sa.CheckConstraint(
            "btrim(attendee_key) <> ''",
            name="ck_booking_attendees_key_not_blank",
        ),
        sa.CheckConstraint(
            "end_at > start_at",
            name="ck_booking_attendees_end_after_start",
        ),
        sa.CheckConstraint(
            "status IN ('active', 'cancelled')",
            name="ck_booking_attendees_status_valid",
        ),
    )

    op.execute(
        """
        ALTER TABLE booking_attendees
        ADD CONSTRAINT no_attendee_overlap
        EXCLUDE USING gist (
            attendee_key WITH =,
            tstzrange(start_at, end_at, '[)') WITH &&
        )
        WHERE (status = 'active')
        """
    )

    op.create_index(
        "ix_booking_attendees_booking_id",
        "booking_attendees",
        ["booking_id"],
        unique=False,
    )
    op.create_index(
        "ix_booking_attendees_active_key_window",
        "booking_attendees",
        ["attendee_key", "start_at", "end_at"],
        unique=False,
        postgresql_where=sa.text("status = 'active'"),
    )


def downgrade() -> None:
    """Drop booking_attendees and employees tables cleanly."""
    op.drop_index("ix_booking_attendees_active_key_window", table_name="booking_attendees")
    op.drop_index("ix_booking_attendees_booking_id", table_name="booking_attendees")
    op.drop_table("booking_attendees")
    op.drop_table("employees")
