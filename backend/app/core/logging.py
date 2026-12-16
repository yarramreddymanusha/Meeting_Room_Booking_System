import logging
import time
from typing import Any

from starlette.types import ASGIApp, Message, Receive, Scope, Send

logger = logging.getLogger("app.http")


def configure_logging(log_level: str = "INFO") -> None:
    """Configure application logging without leaking internal noise."""
    level = getattr(logging, log_level.upper(), logging.INFO)
    root_logger = logging.getLogger()
    if not root_logger.handlers:
        logging.basicConfig(
            level=level,
            format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
        )
    else:
        root_logger.setLevel(level)
    logging.getLogger("app").setLevel(level)


class RequestLoggingMiddleware:
    """ASGI middleware logging method, path, status_code, and duration_ms."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        method: str = scope.get("method", "-")
        path: str = scope.get("path", "-")
        status_code = 500
        start = time.perf_counter()

        async def send_wrapper(message: Message) -> None:
            nonlocal status_code
            if message["type"] == "http.response.start":
                status_code = int(message["status"])
            await send(message)

        try:
            await self.app(scope, receive, send_wrapper)
        finally:
            duration_ms = round((time.perf_counter() - start) * 1000.0, 2)
            log_payload: dict[str, Any] = {
                "method": method,
                "path": path,
                "status_code": status_code,
                "duration_ms": duration_ms,
            }
            if status_code >= 500:
                logger.error(
                    "HTTP %s %s -> %s (%.2f ms)",
                    method,
                    path,
                    status_code,
                    duration_ms,
                    extra=log_payload,
                )
            elif status_code >= 400:
                logger.warning(
                    "HTTP %s %s -> %s (%.2f ms)",
                    method,
                    path,
                    status_code,
                    duration_ms,
                    extra=log_payload,
                )
            else:
                logger.info(
                    "HTTP %s %s -> %s (%.2f ms)",
                    method,
                    path,
                    status_code,
                    duration_ms,
                    extra=log_payload,
                )
