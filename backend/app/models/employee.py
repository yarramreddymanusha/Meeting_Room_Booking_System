"""Employee SQLAlchemy ORM model."""

from sqlalchemy import Boolean, CheckConstraint, Identity, Integer, String, text
from sqlalchemy.orm import Mapped, mapped_column

from app.models import Base


class Employee(Base):
    """Directory employee entity mapped to the `employees` table."""

    __tablename__ = "employees"
    __table_args__ = (
        CheckConstraint("btrim(name) <> ''", name="ck_employees_name_not_blank"),
    )

    id: Mapped[int] = mapped_column(Integer, Identity(always=True), primary_key=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False, unique=True)
    department: Mapped[str] = mapped_column(
        String(100),
        nullable=False,
        server_default=text("''"),
        default="",
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        server_default=text("true"),
        default=True,
    )
