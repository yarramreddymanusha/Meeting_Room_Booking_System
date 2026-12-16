from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.errors import register_exception_handlers
from app.core.logging import RequestLoggingMiddleware, configure_logging
from app.routers import bookings, dashboard, employees, health, rooms


def create_app() -> FastAPI:
    """Create and configure the Mirafra Meeting Room Booking System FastAPI application."""
    configure_logging(settings.LOG_LEVEL)

    application = FastAPI(
        title="Mirafra Meeting Room Booking System",
        version="1.0.0",
    )

    application.add_middleware(RequestLoggingMiddleware)
    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PUT", "OPTIONS"],
        allow_headers=["*"],
    )

    register_exception_handlers(application)

    application.include_router(health.router, prefix="/api")
    application.include_router(rooms.router, prefix="/api")
    application.include_router(employees.router, prefix="/api")
    application.include_router(bookings.router, prefix="/api")
    application.include_router(dashboard.router, prefix="/api")

    return application


app = create_app()
