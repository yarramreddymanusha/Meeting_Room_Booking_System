import logging
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import ValidationError
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.schemas.common import ErrorDetail, ErrorEnvelope
from app.schemas.room import AttendeeConflictDetail, RoomResponse

logger = logging.getLogger("app.errors")

_HTTP_STATUS_CODE_MAP: dict[int, str] = {
    400: "VALIDATION_ERROR",
    404: "NOT_FOUND",
    405: "METHOD_NOT_ALLOWED",
    409: "BOOKING_CONFLICT",
    422: "VALIDATION_ERROR",
    503: "SERVICE_UNAVAILABLE",
}


class AppError(Exception):
    """Base application error serialized into the unified ErrorEnvelope."""

    status_code: int = 500
    code: str = "INTERNAL_SERVER_ERROR"

    def __init__(
        self,
        message: str,
        *,
        fields: dict[str, str] | None = None,
        code: str | None = None,
        status_code: int | None = None,
        alternative_rooms: list[RoomResponse] | None = None,
        unavailable_attendees: list[AttendeeConflictDetail] | None = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.fields: dict[str, str] = dict(fields) if fields else {}
        self.alternative_rooms: list[RoomResponse] | None = alternative_rooms
        self.unavailable_attendees: list[AttendeeConflictDetail] | None = unavailable_attendees
        if code is not None:
            self.code = code
        if status_code is not None:
            self.status_code = status_code


class ValidationDomainError(AppError):
    """Domain validation failure (HTTP 422 VALIDATION_ERROR)."""

    status_code = 422
    code = "VALIDATION_ERROR"


class NotFoundDomainError(AppError):
    """Missing or inactive resource error (HTTP 404 NOT_FOUND)."""

    status_code = 404
    code = "NOT_FOUND"


class BookingConflictError(AppError):
    """PostgreSQL exclusion constraint overlap conflict (HTTP 409 BOOKING_CONFLICT)."""

    status_code = 409
    code = "BOOKING_CONFLICT"


class AttendeeConflictError(AppError):
    """Attendee schedule overlap conflict (HTTP 409 ATTENDEE_CONFLICT)."""

    status_code = 409
    code = "ATTENDEE_CONFLICT"


class InvalidBookingStateError(AppError):
    """Illegal booking lifecycle state transition (HTTP 409 INVALID_BOOKING_STATE)."""

    status_code = 409
    code = "INVALID_BOOKING_STATE"


class ServiceUnavailableError(AppError):
    """Database or dependency readiness failure (HTTP 503 SERVICE_UNAVAILABLE)."""

    status_code = 503
    code = "SERVICE_UNAVAILABLE"


def _error_response(
    status_code: int,
    code: str,
    message: str,
    fields: dict[str, str] | None = None,
    alternative_rooms: list[RoomResponse] | None = None,
    unavailable_attendees: list[AttendeeConflictDetail] | None = None,
) -> JSONResponse:
    envelope = ErrorEnvelope(
        error=ErrorDetail(
            code=code,
            message=message,
            fields=fields or {},
            alternative_rooms=alternative_rooms,
            unavailable_attendees=unavailable_attendees,
        )
    )
    return JSONResponse(
        status_code=status_code,
        content=envelope.model_dump(mode="json", exclude_none=True),
    )


def _extract_field_errors(errors: list[Any]) -> dict[str, str]:
    fields: dict[str, str] = {}
    for err in errors:
        err_type = str(err.get("type", ""))
        loc = tuple(err.get("loc", ()))
        if err_type == "json_invalid":
            fields.setdefault("body", "Malformed JSON request body.")
            continue

        parts = list(loc)
        if parts and parts[0] in {"body", "query", "path", "header", "cookie"}:
            parts = parts[1:]

        field_key = ".".join(str(part) for part in parts) if parts else "body"
        msg = str(err.get("msg", "Invalid value."))
        if msg.startswith("Value error, "):
            msg = msg[len("Value error, ") :]
        fields.setdefault(field_key, msg)
    return fields


def validation_error_from_pydantic(exc: ValidationError) -> ValidationDomainError:
    """Convert a Pydantic ValidationError into a field-keyed ValidationDomainError."""
    return ValidationDomainError(
        "Please correct the highlighted fields.",
        fields=_extract_field_errors(list(exc.errors())),
    )


def register_exception_handlers(app: FastAPI) -> None:
    """Register unified ErrorEnvelope exception handlers on the FastAPI app."""

    @app.exception_handler(AppError)
    async def handle_app_error(_request: Request, exc: AppError) -> JSONResponse:
        logger.warning("Domain error %s (%s): %s", exc.code, exc.status_code, exc.message)
        return _error_response(
            status_code=exc.status_code,
            code=exc.code,
            message=exc.message,
            fields=exc.fields,
            alternative_rooms=exc.alternative_rooms,
            unavailable_attendees=exc.unavailable_attendees,
        )

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(
        _request: Request,
        exc: RequestValidationError,
    ) -> JSONResponse:
        fields = _extract_field_errors(list(exc.errors()))
        logger.warning("Request validation error: fields=%s", list(fields.keys()))
        return _error_response(
            status_code=422,
            code="VALIDATION_ERROR",
            message="Please correct the highlighted fields.",
            fields=fields,
        )

    @app.exception_handler(StarletteHTTPException)
    async def handle_http_exception(
        _request: Request,
        exc: StarletteHTTPException,
    ) -> JSONResponse:
        code = _HTTP_STATUS_CODE_MAP.get(
            exc.status_code,
            "INTERNAL_SERVER_ERROR" if exc.status_code >= 500 else "HTTP_ERROR",
        )
        message = str(exc.detail) if exc.detail else "Request failed."
        logger.warning("HTTP error %s (%s): %s", code, exc.status_code, message)
        return _error_response(
            status_code=exc.status_code,
            code=code,
            message=message,
        )

    @app.exception_handler(Exception)
    async def handle_unexpected_error(
        _request: Request,
        exc: Exception,
    ) -> JSONResponse:
        logger.exception("Unhandled internal error: %s", type(exc).__name__)
        return _error_response(
            status_code=500,
            code="INTERNAL_SERVER_ERROR",
            message="An unexpected internal server error occurred.",
        )
