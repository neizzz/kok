from typing import Any
from fastapi import APIRouter, Depends, Response, status

from app.db import get_db
from app.deps import get_n8n_client, get_settings_dep
from app.models.blueprint import (
    BlueprintCreate,
    BlueprintResponse,
    BlueprintUpdate,
    CloneWorkflowRequest,
)
from app.models.settings import RuntimeSettings
from app.services import blueprint_service
from app.services.n8n_client import N8nClient

router = APIRouter(prefix="/blueprints", tags=["blueprints"])


@router.get("", response_model=list[BlueprintResponse])
async def list_blueprints(
    db: Any = Depends(get_db),
    settings: RuntimeSettings = Depends(get_settings_dep),
):
    return await blueprint_service.list_blueprints(db, settings)


@router.post("", response_model=BlueprintResponse, status_code=status.HTTP_201_CREATED)
async def create_blueprint(
    payload: BlueprintCreate,
    db: Any = Depends(get_db),
    settings: RuntimeSettings = Depends(get_settings_dep),
):
    return await blueprint_service.create_blueprint(db, payload, settings)


@router.get("/{blueprint_id}", response_model=BlueprintResponse)
async def get_blueprint(
    blueprint_id: str,
    db: Any = Depends(get_db),
    settings: RuntimeSettings = Depends(get_settings_dep),
):
    doc = await blueprint_service.get_blueprint_doc(db, blueprint_id)
    return blueprint_service.serialize_blueprint(doc, settings)


@router.patch("/{blueprint_id}", response_model=BlueprintResponse)
async def update_blueprint(
    blueprint_id: str,
    payload: BlueprintUpdate,
    db: Any = Depends(get_db),
    settings: RuntimeSettings = Depends(get_settings_dep),
):
    return await blueprint_service.update_blueprint(db, blueprint_id, payload, settings)


@router.delete("/{blueprint_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_blueprint(blueprint_id: str, db: Any = Depends(get_db)):
    await blueprint_service.delete_blueprint(db, blueprint_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{blueprint_id}/clone-workflow", response_model=BlueprintResponse)
async def clone_blueprint_workflow(
    blueprint_id: str,
    payload: CloneWorkflowRequest,
    db: Any = Depends(get_db),
    settings: RuntimeSettings = Depends(get_settings_dep),
    n8n_client: N8nClient = Depends(get_n8n_client),
):
    return await blueprint_service.clone_blueprint_workflow(
        db=db,
        blueprint_id=blueprint_id,
        new_workflow_name=payload.new_workflow_name,
        activate=payload.activate,
        settings=settings,
        n8n_client=n8n_client,
    )
