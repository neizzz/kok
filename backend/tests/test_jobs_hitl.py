import pytest


async def _create_sample_blueprint(client) -> str:
    resp = await client.post(
        "/api/blueprints",
        json={
            "name": "블로그 HITL",
            "category": "blog",
            "n8n_workflow_id": "wf-1",
            "trigger_webhook_url": "/webhook/content-blog-hitl",
            "follow_up_actions": [
                {
                    "id": "sns-summary",
                    "label": "SNS 요약본 생성",
                    "webhook_url": "/webhook/content-followup-sns",
                }
            ],
        },
    )
    assert resp.status_code == 201
    return resp.json()["id"]


@pytest.mark.asyncio
async def test_full_hitl_revise_approve_complete_and_followup_flow(client, recorded_n8n):
    bp_id = await _create_sample_blueprint(client)

    # 1. Start job
    job_resp = await client.post(
        "/api/jobs",
        json={"blueprint_id": bp_id, "inputs": {"topic": "MongoDB와 n8n 활용법"}},
    )
    assert job_resp.status_code == 201
    job = job_resp.json()
    job_id = job["id"]
    assert job["status"] == "running"
    assert job["n8n_execution_id"] == "exec-101"
    assert recorded_n8n.requests[-1]["url"] == "http://n8n:5678/webhook/content-blog-hitl"

    # 2. Unauthorized checkpoint webhook is rejected
    unauth = await client.post(
        "/api/webhooks/n8n/checkpoint",
        json={
            "job_id": job_id,
            "resume_url": "http://localhost:5678/webhook-waiting/101",
            "artifact": {"content_type": "markdown", "title": "v1", "body": "초안 1"},
        },
    )
    assert unauth.status_code == 401

    # 3. Valid checkpoint v1 arrives
    cp1_resp = await client.post(
        "/api/webhooks/n8n/checkpoint",
        headers={"X-Webhook-Secret": "test-secret"},
        json={
            "job_id": job_id,
            "step_key": "draft_review",
            "step_name": "초안 검토 (v1)",
            "resume_url": "http://localhost:5678/webhook-waiting/101",
            "n8n_execution_id": "exec-101",
            "artifact": {"content_type": "markdown", "title": "v1 제목", "body": "# 초안 1"},
        },
    )
    assert cp1_resp.status_code == 201
    cp1 = cp1_resp.json()
    assert cp1["version"] == 1
    assert cp1["status"] == "pending"

    detail = (await client.get(f"/api/jobs/{job_id}")).json()
    assert detail["status"] == "waiting_review"
    assert detail["current_checkpoint_id"] == cp1["id"]

    # 4. User requests revision with feedback
    revise_resp = await client.post(
        f"/api/jobs/{job_id}/checkpoints/{cp1['id']}/decision",
        json={"action": "revise", "feedback": "도입부를 더 구체적으로 써주세요"},
    )
    assert revise_resp.status_code == 200
    assert revise_resp.json()["status"] == "running"
    assert recorded_n8n.requests[-1]["url"] == "http://n8n:5678/webhook-waiting/101"
    assert recorded_n8n.requests[-1]["body"]["action"] == "revise"

    # Double decision on same checkpoint returns 409
    dup_resp = await client.post(
        f"/api/jobs/{job_id}/checkpoints/{cp1['id']}/decision",
        json={"action": "approve"},
    )
    assert dup_resp.status_code == 409

    # 5. Checkpoint v2 arrives after n8n loop
    cp2_resp = await client.post(
        "/api/webhooks/n8n/checkpoint",
        headers={"X-Webhook-Secret": "test-secret"},
        json={
            "job_id": job_id,
            "step_key": "draft_review",
            "step_name": "초안 검토 (v2)",
            "resume_url": "http://localhost:5678/webhook-waiting/102",
            "artifact": {"content_type": "markdown", "title": "v2 제목", "body": "# 보완된 초안 2"},
        },
    )
    assert cp2_resp.status_code == 201
    cp2 = cp2_resp.json()
    assert cp2["version"] == 2

    # 6. User edits artifact inline and approves
    edited = {
        "content_type": "markdown",
        "title": "최종 수정 제목",
        "body": "# 사용자가 다듬은 최종 본문",
        "media": [],
        "metadata": {"edited_by_user": True},
    }
    approve_resp = await client.post(
        f"/api/jobs/{job_id}/checkpoints/{cp2['id']}/decision",
        json={"action": "approve", "feedback": "좋습니다!", "edited_artifact": edited},
    )
    assert approve_resp.status_code == 200
    assert recorded_n8n.requests[-1]["url"] == "http://n8n:5678/webhook-waiting/102"
    assert recorded_n8n.requests[-1]["body"]["edited_artifact"]["title"] == "최종 수정 제목"

    # 7. n8n calls complete webhook
    comp_resp = await client.post(
        "/api/webhooks/n8n/complete",
        headers={"X-Webhook-Secret": "test-secret"},
        json={"job_id": job_id, "final_artifact": edited},
    )
    assert comp_resp.status_code == 200
    assert comp_resp.json()["status"] == "completed"

    # 8. Trigger follow-up workflow -> creates child job linked to parent
    fu_resp = await client.post(
        f"/api/jobs/{job_id}/follow-up",
        json={"action_id": "sns-summary", "inputs": {"platform": "LinkedIn"}},
    )
    assert fu_resp.status_code == 201
    child = fu_resp.json()
    assert child["parent_job_id"] == job_id
    assert child["trigger_action_label"] == "SNS 요약본 생성"
    assert recorded_n8n.requests[-1]["url"] == "http://n8n:5678/webhook/content-followup-sns"
    assert recorded_n8n.requests[-1]["body"]["parent_artifact"]["title"] == "최종 수정 제목"

    parent_detail = (await client.get(f"/api/jobs/{job_id}")).json()
    assert len(parent_detail["child_jobs"]) == 1
    assert parent_detail["child_jobs"][0]["id"] == child["id"]


@pytest.mark.asyncio
async def test_discard_succeeds_even_if_wait_node_expired(client, recorded_n8n):
    bp_id = await _create_sample_blueprint(client)
    job_id = (
        await client.post("/api/jobs", json={"blueprint_id": bp_id, "inputs": {"topic": "폐기 테스트"}})
    ).json()["id"]

    cp_id = (
        await client.post(
            "/api/webhooks/n8n/checkpoint",
            headers={"X-Webhook-Secret": "test-secret"},
            json={
                "job_id": job_id,
                "resume_url": "http://localhost:5678/webhook-waiting/expired-1",
                "artifact": {"content_type": "markdown", "title": "초안", "body": "내용"},
            },
        )
    ).json()["id"]

    recorded_n8n.fail_resume_status = 404
    discard_resp = await client.post(
        f"/api/jobs/{job_id}/checkpoints/{cp_id}/decision",
        json={"action": "discard", "feedback": "주제 방향 변경"},
    )
    assert discard_resp.status_code == 200
    body = discard_resp.json()
    assert body["status"] == "discarded"
    assert body["checkpoints"][0]["status"] == "discarded"
