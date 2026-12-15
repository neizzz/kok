from app.services.n8n_client import (
    extract_webhook_paths,
    normalize_n8n_url,
    sanitize_workflow_payload,
)


def test_normalize_relative_webhook_path():
    assert (
        normalize_n8n_url("/webhook/blog-hitl", "http://n8n:5678", "http://localhost:5678")
        == "http://n8n:5678/webhook/blog-hitl"
    )
    assert (
        normalize_n8n_url("webhook/blog-hitl", "http://n8n:5678/", "http://localhost:5678/")
        == "http://n8n:5678/webhook/blog-hitl"
    )


def test_normalize_docker_wait_resume_url():
    resumed = normalize_n8n_url(
        "http://localhost:24300/webhook-waiting/42?token=abc",
        "http://n8n:5678",
        "http://localhost:24300",
    )
    assert resumed == "http://n8n:5678/webhook-waiting/42?token=abc"

    resumed_loopback = normalize_n8n_url(
        "http://127.0.0.1:24300/webhook-waiting/99",
        "http://n8n:5678",
        "http://localhost:24300",
    )
    assert resumed_loopback == "http://n8n:5678/webhook-waiting/99"

    resumed_server_ip = normalize_n8n_url(
        "http://192.168.0.10:24300/webhook-waiting/55",
        "http://n8n:5678",
        "http://192.168.0.10:24300",
    )
    assert resumed_server_ip == "http://n8n:5678/webhook-waiting/55"


def test_normalize_preserves_external_host():
    ext = "https://n8n.example.com/webhook-waiting/777"
    assert (
        normalize_n8n_url(ext, "http://n8n:5678", "http://localhost:5678") == ext
    )


def test_extract_webhook_paths_and_sanitize():
    wf = {
        "id": "readonly-id",
        "active": True,
        "name": "Demo",
        "nodes": [
            {"type": "n8n-nodes-base.webhook", "parameters": {"path": "/content-test"}},
            {"type": "n8n-nodes-base.code", "parameters": {}},
        ],
        "connections": {"A": {}},
    }
    assert extract_webhook_paths(wf) == ["content-test"]
    sanitized = sanitize_workflow_payload(wf, name_override="Cloned Demo")
    assert sanitized["name"] == "Cloned Demo"
    assert "id" not in sanitized
    assert "active" not in sanitized
