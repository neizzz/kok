import json
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status

from app.config import get_config
from app.db import get_db
from app.deps import get_n8n_client, get_settings_dep
from app.models.settings import (
    ImportedTemplateItem,
    ImportTemplatesResult,
    N8nTestResult,
    N8nWorkflowSummary,
    RuntimeSettings,
    SettingsUpdate,
)
from app.services import blueprint_service, settings_service
from app.services.n8n_client import N8nClient, N8nClientError, extract_webhook_paths

router = APIRouter(prefix="/settings", tags=["settings"])


@router.get("", response_model=RuntimeSettings)
async def read_settings(settings: RuntimeSettings = Depends(get_settings_dep)):
    return settings


@router.put("", response_model=RuntimeSettings)
async def save_settings(payload: SettingsUpdate, db: Any = Depends(get_db)):
    return await settings_service.update_runtime_settings(db, payload)


@router.post("/test-n8n", response_model=N8nTestResult)
async def test_n8n_connection(n8n_client: N8nClient = Depends(get_n8n_client)):
    try:
        workflows = await n8n_client.list_workflows()
        return N8nTestResult(
            ok=True,
            message="n8n REST API 연결에 성공했습니다.",
            workflow_count=len(workflows),
        )
    except N8nClientError as exc:
        return N8nTestResult(ok=False, message=str(exc), workflow_count=None)


@router.get("/n8n/workflows", response_model=list[N8nWorkflowSummary])
async def list_n8n_workflows(
    settings: RuntimeSettings = Depends(get_settings_dep),
    n8n_client: N8nClient = Depends(get_n8n_client),
):
    try:
        workflows = await n8n_client.list_workflows()
    except N8nClientError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc

    summaries: list[N8nWorkflowSummary] = []
    for wf in workflows:
        wf_id = str(wf.get("id", ""))
        summaries.append(
            N8nWorkflowSummary(
                id=wf_id,
                name=wf.get("name", f"Workflow {wf_id}"),
                active=bool(wf.get("active", False)),
                webhook_paths=extract_webhook_paths(wf),
                editor_url=f"{settings.n8n_public_url}/workflow/{wf_id}",
            )
        )
    return summaries


@router.post("/n8n/import-templates", response_model=ImportTemplatesResult)
async def import_starter_templates(
    db: Any = Depends(get_db),
    settings: RuntimeSettings = Depends(get_settings_dep),
    n8n_client: N8nClient = Depends(get_n8n_client),
):
    cfg = get_config()
    templates_dir = Path(cfg.n8n_templates_dir)
    if not templates_dir.exists():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Templates directory not found: {templates_dir}",
        )

    existing_by_name: dict[str, str] = {}
    try:
        for wf in await n8n_client.list_workflows():
            if wf.get("name") and wf.get("id"):
                existing_by_name[str(wf["name"])] = str(wf["id"])
    except N8nClientError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"n8n API 연결을 먼저 확인해주세요: {exc}",
        ) from exc

    imported: list[ImportedTemplateItem] = []
    blog_wf_id: str | None = None
    followup_wf_id: str | None = None

    for path in sorted(templates_dir.glob("*.json")):
        raw = json.loads(path.read_text(encoding="utf-8"))
        wf_name = raw.get("name", path.stem)
        if wf_name in existing_by_name:
            wf_id = existing_by_name[wf_name]
            imported.append(
                ImportedTemplateItem(
                    filename=path.name,
                    workflow_id=wf_id,
                    workflow_name=wf_name,
                    status="already_exists",
                    editor_url=f"{settings.n8n_public_url}/workflow/{wf_id}",
                )
            )
        else:
            try:
                created = await n8n_client.create_workflow(raw)
                wf_id = str(created.get("id"))
                imported.append(
                    ImportedTemplateItem(
                        filename=path.name,
                        workflow_id=wf_id,
                        workflow_name=created.get("name", wf_name),
                        status="imported",
                        editor_url=f"{settings.n8n_public_url}/workflow/{wf_id}",
                    )
                )
            except N8nClientError as exc:
                wf_id = None
                imported.append(
                    ImportedTemplateItem(
                        filename=path.name,
                        workflow_id=None,
                        workflow_name=wf_name,
                        status="error",
                        error=str(exc),
                    )
                )

        if "blog-hitl" in path.name and wf_id:
            blog_wf_id = wf_id
        elif "followup" in path.name and wf_id:
            followup_wf_id = wf_id

    seeded = await blueprint_service.seed_starter_blueprints(
        db=db,
        settings=settings,
        blog_workflow_id=blog_wf_id,
        followup_workflow_id=followup_wf_id,
    )
    return ImportTemplatesResult(imported=imported, seeded_blueprints=seeded)


@router.post("/seed-starter-blueprint")
async def seed_starter_blueprint(
    db: Any = Depends(get_db),
    settings: RuntimeSettings = Depends(get_settings_dep),
):
    seeded = await blueprint_service.seed_starter_blueprints(db=db, settings=settings)
    return {"seeded_blueprints": seeded}
