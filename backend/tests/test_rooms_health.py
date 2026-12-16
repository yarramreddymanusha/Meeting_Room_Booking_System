from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.main import app
from tests.conftest import create_room


def test_health_ok(client: TestClient) -> None:
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "ok"}


def test_health_unavailable_returns_503(client: TestClient) -> None:
    class BrokenSession:
        def execute(self, *_args: object, **_kwargs: object) -> None:
            raise RuntimeError("PostgreSQL unreachable")

    def override_broken_db():
        yield BrokenSession()

    previous_override = app.dependency_overrides.get(get_db)
    app.dependency_overrides[get_db] = override_broken_db
    try:
        response = client.get("/api/health")
    finally:
        if previous_override is not None:
            app.dependency_overrides[get_db] = previous_override

    assert response.status_code == 503
    body = response.json()
    assert body["error"]["code"] == "SERVICE_UNAVAILABLE"
    assert isinstance(body["error"]["message"], str)
    assert body["error"]["fields"] == {}


def test_list_rooms_active_only_sorted_by_capacity_and_name(
    client: TestClient,
    db_session: Session,
) -> None:
    create_room(db_session, name="Boardroom", capacity=16, location="Floor 3", is_active=True)
    create_room(db_session, name="Focus Room B", capacity=4, location="Floor 1", is_active=True)
    create_room(db_session, name="Alpha Pod", capacity=4, location="Floor 1", is_active=True)
    create_room(db_session, name="Archived Room", capacity=6, location="Floor 2", is_active=False)

    response = client.get("/api/rooms")
    assert response.status_code == 200
    rooms = response.json()
    assert [r["name"] for r in rooms] == ["Alpha Pod", "Focus Room B", "Boardroom"]
    assert all(r["is_active"] is True for r in rooms)


def test_list_rooms_min_capacity_filter_and_empty_param(
    client: TestClient,
    db_session: Session,
) -> None:
    create_room(db_session, name="Huddle Pod A", capacity=4, is_active=True)
    create_room(db_session, name="Synergy Room", capacity=8, is_active=True)
    create_room(db_session, name="Boardroom", capacity=16, is_active=True)

    filtered = client.get("/api/rooms?min_capacity=8")
    assert filtered.status_code == 200
    assert [r["name"] for r in filtered.json()] == ["Synergy Room", "Boardroom"]

    empty_filter = client.get("/api/rooms?min_capacity=")
    assert empty_filter.status_code == 200
    assert len(empty_filter.json()) == 3


def test_list_rooms_invalid_min_capacity_returns_422_envelope(
    client: TestClient,
) -> None:
    for invalid in ["0", "-2", "abc", "2.5"]:
        response = client.get(f"/api/rooms?min_capacity={invalid}")
        assert response.status_code == 422
        body = response.json()
        assert body["error"]["code"] == "VALIDATION_ERROR"
        assert "min_capacity" in body["error"]["fields"]


def test_cors_restricts_to_configured_origin(client: TestClient) -> None:
    allowed = client.get(
        "/api/rooms",
        headers={"Origin": "http://localhost:5173"},
    )
    assert allowed.status_code == 200
    assert allowed.headers.get("access-control-allow-origin") == "http://localhost:5173"

    blocked = client.get(
        "/api/rooms",
        headers={"Origin": "http://untrusted.example"},
    )
    assert blocked.status_code == 200
    assert "access-control-allow-origin" not in blocked.headers
