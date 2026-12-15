import json
from typing import Any
import httpx
import pytest
import pytest_asyncio
from mongomock_motor import AsyncMongoMockClient

from app.db import ensure_indexes, get_db
from app.deps import get_n8n_client, get_settings_dep
from app.main import create_app
from app.models.settings import RuntimeSettings
from app.services.n8n_client import N8nClient


class RecordedCalls:
    def __init__(self) -> None:
        self.requests: list[dict[str, Any]] = []
        self.fail_resume_status: int | None = None

    def handler(self, request: httpx.Request) -> httpx.Response:
        body = None
        if request.content:
            try:
                body = json.loads(request.content.decode("utf-8"))
            except ValueError:
                body = request.content.decode("utf-8")

        self.requests.append(
            {
                "method": request.method,
                "url": str(request.url),
                "headers": dict(request.headers),
                "body": body,
            }
        )

        path = request.url.path
        if "/webhook-waiting/" in path:
            if self.fail_resume_status:
                return httpx.Response(self.fail_resume_status, text="Execution expired")
            return httpx.Response(200, json={"resumed": True})

        if "/webhook/" in path:
            return httpx.Response(200, json={"executionId": "exec-101"})

        if path == "/api/v1/workflows" and request.method == "GET":
            return httpx.Response(
                200,
                json={
                    "data": [
                        {
                            "id": "wf-1",
                            "name": "Base Blog Workflow",
                            "active": True,
                            "nodes": [
                                {
                                    "type": "n8n-nodes-base.webhook",
                                    "parameters": {"path": "base-blog"},
                                }
                            ],
                        }
                    ]
                },
            )

        if path == "/api/v1/workflows/wf-1" and request.method == "GET":
            return httpx.Response(
                200,
                json={
                    "id": "wf-1",
                    "name": "Base Blog Workflow",
                    "nodes": [
                        {
                            "type": "n8n-nodes-base.webhook",
                            "parameters": {"path": "cloned-blog"},
                        }
                    ],
                    "connections": {},
                    "settings": {"executionOrder": "v1"},
                },
            )

        if path == "/api/v1/workflows" and request.method == "POST":
            new_id = f"wf-created-{len(self.requests)}"
            return httpx.Response(
                201,
                json={
                    "id": new_id,
                    "name": (body or {}).get("name", "Created"),
                    "nodes": (body or {}).get("nodes", []),
                    "active": False,
                },
            )

        if path.startswith("/api/v1/executions/"):
            return httpx.Response(200, json={"id": "exec-101", "status": "error"})

        return httpx.Response(404, text="Not mocked")


@pytest.fixture
def test_settings() -> RuntimeSettings:
    return RuntimeSettings(
        n8n_base_url="http://n8n:5678",
        n8n_public_url="http://localhost:5678",
        n8n_api_key="test-api-key",
        webhook_secret="test-secret",
        callback_base_url="http://backend:8000",
    )


@pytest.fixture
def recorded_n8n() -> RecordedCalls:
    return RecordedCalls()


@pytest_asyncio.fixture
async def client(test_settings: RuntimeSettings, recorded_n8n: RecordedCalls):
    mongo_client = AsyncMongoMockClient()
    db = mongo_client["kok_test"]
    await ensure_indexes(db)

    app = create_app(use_lifespan=False)

    async def override_get_db():
        return db

    async def override_get_settings():
        return test_settings

    async def override_get_n8n_client():
        transport = httpx.MockTransport(recorded_n8n.handler)
        return N8nClient(settings=test_settings, transport=transport)

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_settings_dep] = override_get_settings
    app.dependency_overrides[get_n8n_client] = override_get_n8n_client

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as ac:
        yield ac
