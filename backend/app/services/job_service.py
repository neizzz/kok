from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from fastapi import HTTPException, status

from app.models.checkpoint import (
    CheckpointResponse,
    CheckpointWebhookPayload,
    CompleteWebhookPayload,
    DecisionPayload,
    ErrorWebhookPayload,
    JobDetailResponse,
)
from app.models.job import ArtifactPayload, JobCreate, JobFollowUpRequest, JobResponse, JobStatsResponse
from app.models.settings import RuntimeSettings
from app.services.blueprint_service import get_blueprint_doc
from app.services.n8n_client import N8nClient, N8nClientError


def serialize_job(doc: dict[str, Any]) -> JobResponse:
    return JobResponse(
        id=str(doc["_id"]),
        blueprint_id=doc["blueprint_id"],
        blueprint_name=doc["blueprint_name"],
        parent_job_id=doc.get("parent_job_id"),
        trigger_action_label=doc.get("trigger_action_label"),
        title=doc["title"],
        status=doc["status"],
        inputs=doc.get("inputs", {}),
        n8n_execution_id=doc.get("n8n_execution_id"),
        current_checkpoint_id=doc.get("current_checkpoint_id"),
        final_artifact=doc.get("final_artifact"),
        error_message=doc.get("error_message"),
        created_at=doc["created_at"],
        updated_at=doc["updated_at"],
    )


def serialize_checkpoint(doc: dict[str, Any]) -> CheckpointResponse:
    return CheckpointResponse(
        id=str(doc["_id"]),
        job_id=doc["job_id"],
        version=doc["version"],
        step_key=doc["step_key"],
        step_name=doc["step_name"],
        resume_url=doc["resume_url"],
        n8n_execution_id=doc.get("n8n_execution_id"),
        status=doc["status"],
        artifact=doc["artifact"],
        available_actions=doc.get("available_actions", ["approve", "revise", "discard"]),
        decision=doc.get("decision"),
        created_at=doc["created_at"],
        decided_at=doc.get("decided_at"),
    )


async def list_jobs(
    db: Any,
    job_status: str | None = None,
    blueprint_id: str | None = None,
    limit: int = 100,
) -> list[JobResponse]:
    query: dict[str, Any] = {}
    if job_status:
        query["status"] = job_status
    if blueprint_id:
        query["blueprint_id"] = blueprint_id

    cursor = db["jobs"].find(query).sort("created_at", -1)
    docs = await cursor.to_list(length=limit)
    return [serialize_job(d) for d in docs]


async def get_job_stats(db: Any) -> JobStatsResponse:
    docs = await db["jobs"].find({}, {"status": 1}).to_list(length=2000)
    counts = {
        "queued": 0,
        "running": 0,
        "waiting_review": 0,
        "completed": 0,
        "discarded": 0,
        "failed": 0,
    }
    for d in docs:
        st = d.get("status")
        if st in counts:
            counts[st] += 1
    return JobStatsResponse(total=len(docs), **counts)


async def get_job_detail(
    db: Any, job_id: str, settings: RuntimeSettings
) -> JobDetailResponse:
    doc = await db["jobs"].find_one({"_id": job_id})
    if not doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Job '{job_id}' not found",
        )

    cp_docs = (
        await db["checkpoints"]
        .find({"job_id": job_id})
        .sort("version", -1)
        .to_list(length=100)
    )
    child_docs = (
        await db["jobs"]
        .find({"parent_job_id": job_id})
        .sort("created_at", -1)
        .to_list(length=50)
    )
    blueprint_doc = await db["blueprints"].find_one({"_id": doc["blueprint_id"]})

    exec_url = None
    if doc.get("n8n_execution_id") and blueprint_doc and blueprint_doc.get("n8n_workflow_id"):
        exec_url = (
            f"{settings.n8n_public_url}/workflow/{blueprint_doc['n8n_workflow_id']}"
            f"/executions/{doc['n8n_execution_id']}"
        )

    base = serialize_job(doc)
    return JobDetailResponse(
        **base.model_dump(),
        checkpoints=[serialize_checkpoint(cp) for cp in cp_docs],
        child_jobs=[serialize_job(c) for c in child_docs],
        n8n_execution_url=exec_url,
        follow_up_actions=(blueprint_doc.get("follow_up_actions", []) if blueprint_doc else []),
    )


async def create_and_trigger_job(
    db: Any,
    payload: JobCreate,
    settings: RuntimeSettings,
    n8n_client: N8nClient,
) -> JobResponse:
    bp = await get_blueprint_doc(db, payload.blueprint_id)
    now = datetime.now(timezone.utc)
    job_id = str(uuid4())

    inferred_title = (
        payload.title
        or str(payload.inputs.get("topic") or payload.inputs.get("title") or "").strip()
        or f"{bp['name']} #{job_id[:6]}"
    )

    doc: dict[str, Any] = {
        "_id": job_id,
        "blueprint_id": str(bp["_id"]),
        "blueprint_name": bp["name"],
        "parent_job_id": None,
        "trigger_action_label": None,
        "title": inferred_title,
        "status": "running",
        "inputs": payload.inputs,
        "n8n_execution_id": None,
        "current_checkpoint_id": None,
        "final_artifact": None,
        "error_message": None,
        "created_at": now,
        "updated_at": now,
    }
    await db["jobs"].insert_one(doc)

    webhook_payload = {
        "job_id": job_id,
        "blueprint_id": str(bp["_id"]),
        "blueprint_slug": bp["slug"],
        "title": inferred_title,
        "inputs": payload.inputs,
        "callback_base_url": settings.callback_base_url,
        "callback_token": settings.webhook_secret,
    }

    try:
        resp = await n8n_client.trigger_webhook(bp["trigger_webhook_url"], webhook_payload)
        exec_id = resp.get("executionId") or resp.get("n8n_execution_id")
        if exec_id:
            doc["n8n_execution_id"] = str(exec_id)
            await db["jobs"].update_one(
                {"_id": job_id},
                {"$set": {"n8n_execution_id": str(exec_id), "updated_at": datetime.now(timezone.utc)}},
            )
    except N8nClientError as exc:
        err_now = datetime.now(timezone.utc)
        doc["status"] = "failed"
        doc["error_message"] = str(exc)
        doc["updated_at"] = err_now
        await db["jobs"].update_one(
            {"_id": job_id},
            {"$set": {"status": "failed", "error_message": str(exc), "updated_at": err_now}},
        )

    return serialize_job(doc)


async def handle_checkpoint_webhook(
    db: Any, payload: CheckpointWebhookPayload
) -> CheckpointResponse:
    job = await db["jobs"].find_one({"_id": payload.job_id})
    if not job:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Job '{payload.job_id}' not found",
        )

    now = datetime.now(timezone.utc)
    # Expire any previously pending checkpoints for this job so only the latest Wait node is active
    await db["checkpoints"].update_many(
        {"job_id": payload.job_id, "status": "pending"},
        {"$set": {"status": "expired", "decided_at": now}},
    )

    existing_count = await db["checkpoints"].count_documents({"job_id": payload.job_id})
    cp_id = str(uuid4())
    cp_doc = {
        "_id": cp_id,
        "job_id": payload.job_id,
        "version": existing_count + 1,
        "step_key": payload.step_key,
        "step_name": payload.step_name,
        "resume_url": payload.resume_url,
        "n8n_execution_id": payload.n8n_execution_id or job.get("n8n_execution_id"),
        "status": "pending",
        "artifact": payload.artifact.model_dump(),
        "available_actions": payload.available_actions,
        "decision": None,
        "created_at": now,
        "decided_at": None,
    }
    await db["checkpoints"].insert_one(cp_doc)

    job_updates: dict[str, Any] = {
        "status": "waiting_review",
        "current_checkpoint_id": cp_id,
        "error_message": None,
        "updated_at": now,
    }
    if payload.n8n_execution_id:
        job_updates["n8n_execution_id"] = payload.n8n_execution_id

    await db["jobs"].update_one({"_id": payload.job_id}, {"$set": job_updates})
    return serialize_checkpoint(cp_doc)


async def submit_checkpoint_decision(
    db: Any,
    job_id: str,
    checkpoint_id: str,
    decision: DecisionPayload,
    settings: RuntimeSettings,
    n8n_client: N8nClient,
) -> JobDetailResponse:
    cp = await db["checkpoints"].find_one({"_id": checkpoint_id, "job_id": job_id})
    if not cp:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Checkpoint '{checkpoint_id}' not found for job '{job_id}'",
        )
    if cp["status"] != "pending":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Checkpoint is already '{cp['status']}'",
        )
    if decision.action not in cp.get("available_actions", ["approve", "revise", "discard"]):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Action '{decision.action}' is not allowed for this checkpoint",
        )

    resume_payload = {
        "job_id": job_id,
        "checkpoint_id": checkpoint_id,
        "action": decision.action,
        "feedback": decision.feedback,
        "edited_artifact": (
            decision.edited_artifact.model_dump() if decision.edited_artifact else None
        ),
        "extra_params": decision.extra_params,
    }

    resume_warning: str | None = None
    try:
        await n8n_client.resume_wait_node(cp["resume_url"], resume_payload)
    except N8nClientError as exc:
        if decision.action != "discard":
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"n8n Wait 노드를 재개하지 못했습니다: {exc}",
            ) from exc
        resume_warning = f"작업은 폐기되었으나 n8n Wait 노드 통지에 실패했습니다: {exc}"

    now = datetime.now(timezone.utc)
    cp_status_map = {
        "approve": "approved",
        "revise": "revised",
        "discard": "discarded",
    }
    next_job_status = "discarded" if decision.action == "discard" else "running"

    await db["checkpoints"].update_one(
        {"_id": checkpoint_id},
        {
            "$set": {
                "status": cp_status_map[decision.action],
                "decision": decision.model_dump(),
                "decided_at": now,
            }
        },
    )

    job_updates: dict[str, Any] = {
        "status": next_job_status,
        "current_checkpoint_id": None,
        "updated_at": now,
    }
    if resume_warning:
        job_updates["error_message"] = resume_warning
    await db["jobs"].update_one({"_id": job_id}, {"$set": job_updates})

    return await get_job_detail(db, job_id, settings)


async def handle_complete_webhook(db: Any, payload: CompleteWebhookPayload) -> JobResponse:
    job = await db["jobs"].find_one({"_id": payload.job_id})
    if not job:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Job '{payload.job_id}' not found",
        )

    now = datetime.now(timezone.utc)
    updates: dict[str, Any] = {
        "status": "completed",
        "current_checkpoint_id": None,
        "final_artifact": payload.final_artifact.model_dump(),
        "error_message": None,
        "updated_at": now,
    }
    if payload.n8n_execution_id:
        updates["n8n_execution_id"] = payload.n8n_execution_id

    await db["jobs"].update_one({"_id": payload.job_id}, {"$set": updates})
    return serialize_job({**job, **updates})


async def handle_error_webhook(db: Any, payload: ErrorWebhookPayload) -> JobResponse:
    job = await db["jobs"].find_one({"_id": payload.job_id})
    if not job:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Job '{payload.job_id}' not found",
        )

    now = datetime.now(timezone.utc)
    updates: dict[str, Any] = {
        "status": "failed",
        "current_checkpoint_id": None,
        "error_message": payload.error_message,
        "updated_at": now,
    }
    if payload.n8n_execution_id:
        updates["n8n_execution_id"] = payload.n8n_execution_id

    await db["jobs"].update_one({"_id": payload.job_id}, {"$set": updates})
    return serialize_job({**job, **updates})


async def trigger_follow_up_job(
    db: Any,
    parent_job_id: str,
    req: JobFollowUpRequest,
    settings: RuntimeSettings,
    n8n_client: N8nClient,
) -> JobResponse:
    parent = await db["jobs"].find_one({"_id": parent_job_id})
    if not parent:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Parent job '{parent_job_id}' not found",
        )

    bp = await db["blueprints"].find_one({"_id": parent["blueprint_id"]})
    webhook_url = req.webhook_url
    action_label = req.label or "후속 워크플로"

    if req.action_id and bp:
        matched = next(
            (a for a in bp.get("follow_up_actions", []) if a["id"] == req.action_id),
            None,
        )
        if not matched:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Follow-up action '{req.action_id}' not found on blueprint",
            )
        webhook_url = matched["webhook_url"]
        action_label = req.label or matched["label"]

    if not webhook_url:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Either a valid action_id or webhook_url must be provided.",
        )

    source_artifact = parent.get("final_artifact")
    if not source_artifact:
        latest_cp = await db["checkpoints"].find_one(
            {"job_id": parent_job_id}, sort=[("version", -1)]
        )
        if latest_cp:
            decision = latest_cp.get("decision") or {}
            source_artifact = decision.get("edited_artifact") or latest_cp.get("artifact")

    if not source_artifact:
        source_artifact = ArtifactPayload(title=parent["title"], body="").model_dump()

    now = datetime.now(timezone.utc)
    child_id = str(uuid4())
    child_title = f"[{action_label}] {parent['title']}"

    child_doc: dict[str, Any] = {
        "_id": child_id,
        "blueprint_id": parent["blueprint_id"],
        "blueprint_name": parent["blueprint_name"],
        "parent_job_id": parent_job_id,
        "trigger_action_label": action_label,
        "title": child_title,
        "status": "running",
        "inputs": req.inputs,
        "n8n_execution_id": None,
        "current_checkpoint_id": None,
        "final_artifact": None,
        "error_message": None,
        "created_at": now,
        "updated_at": now,
    }
    await db["jobs"].insert_one(child_doc)

    webhook_payload = {
        "job_id": child_id,
        "parent_job_id": parent_job_id,
        "action_id": req.action_id,
        "action_label": action_label,
        "parent_artifact": source_artifact,
        "inputs": req.inputs,
        "callback_base_url": settings.callback_base_url,
        "callback_token": settings.webhook_secret,
    }

    try:
        resp = await n8n_client.trigger_webhook(webhook_url, webhook_payload)
        exec_id = resp.get("executionId") or resp.get("n8n_execution_id")
        if exec_id:
            child_doc["n8n_execution_id"] = str(exec_id)
            await db["jobs"].update_one(
                {"_id": child_id},
                {"$set": {"n8n_execution_id": str(exec_id), "updated_at": datetime.now(timezone.utc)}},
            )
    except N8nClientError as exc:
        err_now = datetime.now(timezone.utc)
        child_doc["status"] = "failed"
        child_doc["error_message"] = str(exc)
        child_doc["updated_at"] = err_now
        await db["jobs"].update_one(
            {"_id": child_id},
            {"$set": {"status": "failed", "error_message": str(exc), "updated_at": err_now}},
        )

    return serialize_job(child_doc)


async def sync_job_from_n8n(
    db: Any,
    job_id: str,
    settings: RuntimeSettings,
    n8n_client: N8nClient,
) -> JobDetailResponse:
    job = await db["jobs"].find_one({"_id": job_id})
    if not job:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Job '{job_id}' not found",
        )
    exec_id = job.get("n8n_execution_id")
    if not exec_id:
        return await get_job_detail(db, job_id, settings)

    try:
        execution = await n8n_client.get_execution(exec_id)
    except N8nClientError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    n8n_status = str(execution.get("status", "")).lower()
    now = datetime.now(timezone.utc)
    if n8n_status in {"error", "crashed"} and job["status"] not in {"completed", "discarded"}:
        await db["jobs"].update_one(
            {"_id": job_id},
            {
                "$set": {
                    "status": "failed",
                    "error_message": f"n8n execution {exec_id} ended with status '{n8n_status}'",
                    "updated_at": now,
                }
            },
        )
    elif n8n_status == "canceled" and job["status"] not in {"completed", "discarded"}:
        await db["jobs"].update_one(
            {"_id": job_id},
            {"$set": {"status": "discarded", "updated_at": now}},
        )

    return await get_job_detail(db, job_id, settings)
