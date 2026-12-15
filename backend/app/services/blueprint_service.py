from datetime import datetime, timezone
import re
from typing import Any
from uuid import uuid4

from fastapi import HTTPException, status

from app.models.blueprint import (
    BlueprintCreate,
    BlueprintResponse,
    BlueprintUpdate,
    FollowUpActionDef,
    InputFieldDef,
)
from app.models.settings import RuntimeSettings
from app.services.n8n_client import N8nClient, N8nClientError, extract_webhook_paths


def slugify(value: str) -> str:
    slug = re.sub(r"[^a-zA-Z0-9가-힣]+", "-", value.strip().lower()).strip("-")
    return slug or f"blueprint-{uuid4().hex[:6]}"


def serialize_blueprint(doc: dict[str, Any], settings: RuntimeSettings) -> BlueprintResponse:
    wf_id = doc.get("n8n_workflow_id")
    editor_url = f"{settings.n8n_public_url}/workflow/{wf_id}" if wf_id else None
    return BlueprintResponse(
        id=str(doc["_id"]),
        name=doc["name"],
        slug=doc["slug"],
        description=doc.get("description", ""),
        category=doc.get("category", "general"),
        n8n_workflow_id=wf_id,
        n8n_workflow_name=doc.get("n8n_workflow_name"),
        trigger_webhook_url=doc["trigger_webhook_url"],
        n8n_editor_url=editor_url,
        input_schema=doc.get("input_schema", []),
        follow_up_actions=doc.get("follow_up_actions", []),
        created_at=doc["created_at"],
        updated_at=doc["updated_at"],
    )


async def list_blueprints(db: Any, settings: RuntimeSettings) -> list[BlueprintResponse]:
    cursor = db["blueprints"].find({}).sort("created_at", -1)
    docs = await cursor.to_list(length=200)
    return [serialize_blueprint(doc, settings) for doc in docs]


async def get_blueprint_doc(db: Any, blueprint_id: str) -> dict[str, Any]:
    doc = await db["blueprints"].find_one({"_id": blueprint_id})
    if not doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Blueprint '{blueprint_id}' not found",
        )
    return doc


async def create_blueprint(
    db: Any, payload: BlueprintCreate, settings: RuntimeSettings
) -> BlueprintResponse:
    now = datetime.now(timezone.utc)
    base_slug = slugify(payload.slug or payload.name)
    slug = base_slug
    if await db["blueprints"].find_one({"slug": slug}):
        slug = f"{base_slug}-{uuid4().hex[:4]}"

    doc = {
        "_id": str(uuid4()),
        "name": payload.name,
        "slug": slug,
        "description": payload.description,
        "category": payload.category,
        "n8n_workflow_id": payload.n8n_workflow_id,
        "n8n_workflow_name": payload.n8n_workflow_name,
        "trigger_webhook_url": payload.trigger_webhook_url.strip(),
        "input_schema": [f.model_dump() for f in payload.input_schema],
        "follow_up_actions": [a.model_dump() for a in payload.follow_up_actions],
        "created_at": now,
        "updated_at": now,
    }
    await db["blueprints"].insert_one(doc)
    return serialize_blueprint(doc, settings)


async def update_blueprint(
    db: Any, blueprint_id: str, payload: BlueprintUpdate, settings: RuntimeSettings
) -> BlueprintResponse:
    existing = await get_blueprint_doc(db, blueprint_id)
    updates = payload.model_dump(exclude_none=True)
    if "trigger_webhook_url" in updates:
        updates["trigger_webhook_url"] = updates["trigger_webhook_url"].strip()
    if "input_schema" in updates:
        updates["input_schema"] = [
            f.model_dump() if isinstance(f, InputFieldDef) else f
            for f in updates["input_schema"]
        ]
    if "follow_up_actions" in updates:
        updates["follow_up_actions"] = [
            a.model_dump() if isinstance(a, FollowUpActionDef) else a
            for a in updates["follow_up_actions"]
        ]

    updates["updated_at"] = datetime.now(timezone.utc)
    await db["blueprints"].update_one({"_id": blueprint_id}, {"$set": updates})
    merged = {**existing, **updates}
    return serialize_blueprint(merged, settings)


async def delete_blueprint(db: Any, blueprint_id: str) -> None:
    res = await db["blueprints"].delete_one({"_id": blueprint_id})
    if res.deleted_count == 0:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Blueprint '{blueprint_id}' not found",
        )


async def clone_blueprint_workflow(
    db: Any,
    blueprint_id: str,
    new_workflow_name: str | None,
    activate: bool,
    settings: RuntimeSettings,
    n8n_client: N8nClient,
) -> BlueprintResponse:
    doc = await get_blueprint_doc(db, blueprint_id)
    source_wf_id = doc.get("n8n_workflow_id")
    if not source_wf_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Blueprint does not have a linked n8n_workflow_id to clone.",
        )

    target_name = new_workflow_name or f"{doc['name']} (Custom)"
    try:
        cloned = await n8n_client.clone_workflow(
            source_workflow_id=source_wf_id,
            new_name=target_name,
            activate=activate,
        )
    except N8nClientError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    cloned_id = str(cloned.get("id"))
    webhook_paths = extract_webhook_paths(cloned)
    updates: dict[str, Any] = {
        "n8n_workflow_id": cloned_id,
        "n8n_workflow_name": cloned.get("name", target_name),
        "updated_at": datetime.now(timezone.utc),
    }
    if webhook_paths:
        updates["trigger_webhook_url"] = f"/webhook/{webhook_paths[0]}"

    await db["blueprints"].update_one({"_id": blueprint_id}, {"$set": updates})
    merged = {**doc, **updates}
    return serialize_blueprint(merged, settings)


async def seed_starter_blueprints(
    db: Any,
    settings: RuntimeSettings,
    blog_workflow_id: str | None = None,
    followup_workflow_id: str | None = None,
) -> int:
    slug = "starter-blog-hitl"
    existing = await db["blueprints"].find_one({"slug": slug})
    if existing:
        updates: dict[str, Any] = {}
        if blog_workflow_id and not existing.get("n8n_workflow_id"):
            updates["n8n_workflow_id"] = blog_workflow_id
            updates["n8n_workflow_name"] = "[Starter] Blog Content HITL Workflow"
        if updates:
            updates["updated_at"] = datetime.now(timezone.utc)
            await db["blueprints"].update_one({"_id": existing["_id"]}, {"$set": updates})
        return 0

    payload = BlueprintCreate(
        name="기술 블로그 포스트 (HITL)",
        slug=slug,
        description="초안 생성 후 Web UI에서 검토/수정/재생성/승인을 거쳐 확정하고, SNS 요약 후속 워크플로까지 실행하는 기본 템플릿입니다.",
        category="blog",
        n8n_workflow_id=blog_workflow_id,
        n8n_workflow_name="[Starter] Blog Content HITL Workflow" if blog_workflow_id else None,
        trigger_webhook_url="/webhook/content-blog-hitl",
        input_schema=[
            InputFieldDef(
                key="topic",
                label="컨텐츠 주제",
                type="text",
                required=True,
                placeholder="예: n8n으로 사내 컨텐츠 파이프라인 자동화하기",
            ),
            InputFieldDef(
                key="audience",
                label="대상 독자",
                type="text",
                required=False,
                default_value="프로덕트 메이커 및 개발자",
                placeholder="예: 스타트업 마케터, 백엔드 개발자",
            ),
            InputFieldDef(
                key="tone",
                label="톤앤매너",
                type="select",
                required=True,
                default_value="전문적이면서 친근한",
                options=["전문적이면서 친근한", "간결한 기술 문서체", "스토리텔링 중심", "캐주얼 SNS 톤"],
            ),
        ],
        follow_up_actions=[
            FollowUpActionDef(
                id="sns-summary",
                label="SNS 요약본 생성",
                description="승인된 블로그 본문을 기반으로 LinkedIn/X 배포용 요약 컨텐츠를 생성합니다.",
                n8n_workflow_id=followup_workflow_id,
                webhook_url="/webhook/content-followup-sns",
            )
        ],
    )
    await create_blueprint(db, payload, settings)
    return 1
