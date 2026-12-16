from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.clock import Clock, get_clock
from app.core.database import get_db
from app.schemas.dashboard import DashboardResponse
from app.services.dashboard import get_dashboard_metrics

router = APIRouter(tags=["dashboard"])


@router.get("/dashboard", response_model=DashboardResponse)
def get_dashboard_endpoint(
    db: Session = Depends(get_db),
    clock: Clock = Depends(get_clock),
) -> DashboardResponse:
    """Return real-time operational room and booking counts in Asia/Kolkata."""
    return get_dashboard_metrics(db, clock)
