from typing import Any
from urllib.parse import urlparse, urlunparse
import httpx

from app.models.settings import RuntimeSettings


class N8nClientError(Exception):
    def __init__(self, message: str, status_code: int | None = None):
        super().__init__(message)
        self.status_code = status_code


def normalize_n8n_url(target_url: str, n8n_base_url: str, n8n_public_url: str) -> str:
    """
    Rewrites relative webhook paths or browser-facing n8n public/localhost URLs
    into backend-reachable n8n_base_url (essential for Docker Compose Wait resumeUrl).
    External non-matching URLs are returned unchanged.
    """
    raw = target_url.strip()
    base = n8n_base_url.rstrip("/")
    public = n8n_public_url.rstrip("/")

    if not raw:
        raise ValueError("Target URL must not be empty")

    if raw.startswith("/"):
        return f"{base}{raw}"
    if "://" not in raw:
        return f"{base}/{raw.lstrip('/')}"

    parsed_target = urlparse(raw)
    parsed_base = urlparse(base)
    parsed_public = urlparse(public)

    public_hosts = {parsed_public.hostname}
    if parsed_public.hostname in {"localhost", "127.0.0.1"}:
        public_hosts.update({"localhost", "127.0.0.1"})

    same_port = (parsed_target.port or (443 if parsed_target.scheme == "https" else 80)) == (
        parsed_public.port or (443 if parsed_public.scheme == "https" else 80)
    )

    if parsed_target.hostname in public_hosts and same_port:
        return urlunparse(
            (
                parsed_base.scheme,
                parsed_base.netloc,
                parsed_target.path,
                parsed_target.params,
                parsed_target.query,
                parsed_target.fragment,
            )
        )

    return raw


def extract_webhook_paths(workflow_json: dict[str, Any]) -> list[str]:
    paths: list[str] = []
    for node in workflow_json.get("nodes", []):
        if node.get("type") == "n8n-nodes-base.webhook":
            path = (node.get("parameters") or {}).get("path")
            if isinstance(path, str) and path.strip():
                paths.append(path.strip().lstrip("/"))
    return paths


def sanitize_workflow_payload(workflow_json: dict[str, Any], name_override: str | None = None) -> dict[str, Any]:
    return {
        "name": name_override or workflow_json.get("name", "Untitled Workflow"),
        "nodes": workflow_json.get("nodes", []),
        "connections": workflow_json.get("connections", {}),
        "settings": workflow_json.get("settings", {"executionOrder": "v1"}),
    }


class N8nClient:
    def __init__(
        self,
        settings: RuntimeSettings,
        transport: httpx.AsyncBaseTransport | None = None,
        timeout: float = 20.0,
    ) -> None:
        self.settings = settings
        self.transport = transport
        self.timeout = timeout

    def _api_headers(self) -> dict[str, str]:
        headers = {"Accept": "application/json", "Content-Type": "application/json"}
        if self.settings.n8n_api_key:
            headers["X-N8N-API-KEY"] = self.settings.n8n_api_key
        return headers

    def _client(self) -> httpx.AsyncClient:
        return httpx.AsyncClient(timeout=self.timeout, transport=self.transport)

    async def trigger_webhook(self, webhook_url: str, payload: dict[str, Any]) -> dict[str, Any]:
        resolved_url = normalize_n8n_url(
            webhook_url, self.settings.n8n_base_url, self.settings.n8n_public_url
        )
        try:
            async with self._client() as client:
                resp = await client.post(resolved_url, json=payload)
        except httpx.HTTPError as exc:
            raise N8nClientError(f"Failed to call n8n webhook ({resolved_url}): {exc}") from exc

        if resp.status_code >= 400:
            raise N8nClientError(
                f"n8n webhook returned {resp.status_code}: {resp.text[:300]}",
                status_code=resp.status_code,
            )

        try:
            data = resp.json()
            return data if isinstance(data, dict) else {"data": data}
        except ValueError:
            return {"message": resp.text}

    async def resume_wait_node(self, resume_url: str, payload: dict[str, Any]) -> dict[str, Any]:
        resolved_url = normalize_n8n_url(
            resume_url, self.settings.n8n_base_url, self.settings.n8n_public_url
        )
        try:
            async with self._client() as client:
                resp = await client.post(resolved_url, json=payload)
        except httpx.HTTPError as exc:
            raise N8nClientError(f"Failed to resume n8n Wait node ({resolved_url}): {exc}") from exc

        if resp.status_code >= 400:
            raise N8nClientError(
                f"n8n resumeUrl returned {resp.status_code}: {resp.text[:300]}",
                status_code=resp.status_code,
            )

        try:
            data = resp.json()
            return data if isinstance(data, dict) else {"data": data}
        except ValueError:
            return {"message": resp.text}

    async def list_workflows(self) -> list[dict[str, Any]]:
        url = f"{self.settings.n8n_base_url}/api/v1/workflows"
        try:
            async with self._client() as client:
                resp = await client.get(url, headers=self._api_headers())
        except httpx.HTTPError as exc:
            raise N8nClientError(f"Cannot reach n8n API ({url}): {exc}") from exc

        if resp.status_code >= 400:
            raise N8nClientError(
                f"n8n API error {resp.status_code}: {resp.text[:300]}",
                status_code=resp.status_code,
            )

        body = resp.json()
        return body.get("data", []) if isinstance(body, dict) else []

    async def get_workflow(self, workflow_id: str) -> dict[str, Any]:
        url = f"{self.settings.n8n_base_url}/api/v1/workflows/{workflow_id}"
        try:
            async with self._client() as client:
                resp = await client.get(url, headers=self._api_headers())
        except httpx.HTTPError as exc:
            raise N8nClientError(f"Cannot fetch workflow {workflow_id}: {exc}") from exc

        if resp.status_code >= 400:
            raise N8nClientError(
                f"n8n API error {resp.status_code}: {resp.text[:300]}",
                status_code=resp.status_code,
            )
        return resp.json()

    async def create_workflow(self, workflow_json: dict[str, Any], name_override: str | None = None) -> dict[str, Any]:
        url = f"{self.settings.n8n_base_url}/api/v1/workflows"
        payload = sanitize_workflow_payload(workflow_json, name_override=name_override)
        try:
            async with self._client() as client:
                resp = await client.post(url, headers=self._api_headers(), json=payload)
        except httpx.HTTPError as exc:
            raise N8nClientError(f"Cannot create workflow in n8n: {exc}") from exc

        if resp.status_code >= 400:
            raise N8nClientError(
                f"n8n API error {resp.status_code}: {resp.text[:300]}",
                status_code=resp.status_code,
            )
        return resp.json()

    async def activate_workflow(self, workflow_id: str) -> dict[str, Any]:
        url = f"{self.settings.n8n_base_url}/api/v1/workflows/{workflow_id}/activate"
        try:
            async with self._client() as client:
                resp = await client.post(url, headers=self._api_headers())
        except httpx.HTTPError as exc:
            raise N8nClientError(f"Cannot activate workflow {workflow_id}: {exc}") from exc

        if resp.status_code >= 400:
            raise N8nClientError(
                f"n8n API error {resp.status_code}: {resp.text[:300]}",
                status_code=resp.status_code,
            )
        return resp.json()

    async def clone_workflow(self, source_workflow_id: str, new_name: str, activate: bool = False) -> dict[str, Any]:
        source = await self.get_workflow(source_workflow_id)
        cloned = await self.create_workflow(source, name_override=new_name)
        if activate and cloned.get("id"):
            cloned = await self.activate_workflow(str(cloned["id"]))
        return cloned

    async def get_execution(self, execution_id: str) -> dict[str, Any]:
        url = f"{self.settings.n8n_base_url}/api/v1/executions/{execution_id}"
        try:
            async with self._client() as client:
                resp = await client.get(url, headers=self._api_headers())
        except httpx.HTTPError as exc:
            raise N8nClientError(f"Cannot fetch execution {execution_id}: {exc}") from exc

        if resp.status_code >= 400:
            raise N8nClientError(
                f"n8n API error {resp.status_code}: {resp.text[:300]}",
                status_code=resp.status_code,
            )
        return resp.json()
