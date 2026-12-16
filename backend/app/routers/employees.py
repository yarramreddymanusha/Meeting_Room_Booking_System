from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.room import EmployeeResponse
from app.services.rooms import list_active_employees

router = APIRouter(tags=["employees"])


@router.get("/employees", response_model=list[EmployeeResponse])
def get_employees(db: Session = Depends(get_db)) -> list[EmployeeResponse]:
    """List active employees sorted alphabetically for attendee selection."""
    return list_active_employees(db)
