import pytest


@pytest.mark.asyncio
async def test_blueprint_crud_and_clone_workflow(client, recorded_n8n):
    create_resp = await client.post(
        "/api/blueprints",
        json={
            "name": "기술 블로그",
            "description": "HITL 초안 생성",
            "category": "blog",
            "n8n_workflow_id": "wf-1",
            "n8n_workflow_name": "Base Blog Workflow",
            "trigger_webhook_url": "/webhook/base-blog",
            "input_schema": [
                {"key": "topic", "label": "주제", "type": "text", "required": True}
            ],
            "follow_up_actions": [
                {
                    "id": "sns",
                    "label": "SNS 요약",
                    "webhook_url": "/webhook/content-followup-sns",
                }
            ],
        },
    )
    assert create_resp.status_code == 201
    bp = create_resp.json()
    assert bp["n8n_editor_url"] == "http://localhost:5678/workflow/wf-1"
    bp_id = bp["id"]

    list_resp = await client.get("/api/blueprints")
    assert list_resp.status_code == 200
    assert len(list_resp.json()) == 1

    clone_resp = await client.post(
        f"/api/blueprints/{bp_id}/clone-workflow",
        json={"new_workflow_name": "기술 블로그 커스텀 v2", "activate": False},
    )
    assert clone_resp.status_code == 200
    cloned_bp = clone_resp.json()
    assert cloned_bp["n8n_workflow_name"] == "기술 블로그 커스텀 v2"
    assert cloned_bp["n8n_workflow_id"].startswith("wf-created-")
    assert cloned_bp["trigger_webhook_url"] == "/webhook/cloned-blog"

    del_resp = await client.delete(f"/api/blueprints/{bp_id}")
    assert del_resp.status_code == 204


@pytest.mark.asyncio
async def test_import_starter_templates_and_seed_blueprint(client):
    resp = await client.post("/api/settings/n8n/import-templates")
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["imported"]) == 2
    assert all(item["status"] == "imported" for item in data["imported"])
    assert data["seeded_blueprints"] == 1

    bps = (await client.get("/api/blueprints")).json()
    assert len(bps) == 1
    assert bps[0]["slug"] == "starter-blog-hitl"
    assert bps[0]["n8n_workflow_id"] is not None
