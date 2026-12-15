from typing import Any
from fastapi import APIRouter, Depends, Query, status

from app.db import get_db
from app.deps import get_n8n_client, get_settings_dep
from app.models.checkpoint import DecisionPayload, JobDetailResponse
from app.models.job import JobCreate, JobFollowUpRequest, JobResponse, JobStatsResponse
from app.models.settings import RuntimeSettings
from app.services import job_service
from app.services.n8n_client import N8nClient

router = APIRouter(prefix="/jobs", tags=["jobs"])


@router.get("/stats", response_model=JobStatsResponse)
async def get_stats(db: Any = Depends(get_db)):
    return await job_service.get_job_stats(db)


@router.get("", response_model=list[JobResponse])
async def list_jobs(
    status_filter: str | None = Query(default=None, alias="status"),
    blueprint_id: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    db: Any = Depends(get_db),
):
    return await job_service.list_jobs(
        db=db,
        job_status=status_filter,
        blueprint_id=blueprint_id,
        limit=limit,
    )


@router.post("", response_model=JobResponse, status_code=status.HTTP_201_CREATED)
async def create_job(
    payload: JobCreate,
    db: Any = Depends(get_db),
    settings: RuntimeSettings = Depends(get_settings_dep),
    n8n_client: N8nClient = Depends(get_n8n_client),
):
    return await job_service.create_and_trigger_job(db, payload, settings, n8n_client)


@router.get("/{job_id}", response_model=JobDetailResponse)
async def get_job_detail(
    job_id: str,
    db: Any = Depends(get_db),
    settings: RuntimeSettings = Depends(get_settings_dep),
):
    return await job_service.get_job_detail(db, job_id, settings)


@router.post(
    "/{job_id}/checkpoints/{checkpoint_id}/decision",
    response_model=JobDetailResponse,
)
async def submit_checkpoint_decision(
    job_id: str,
    checkpoint_id: str,
    decision: DecisionPayload,
    db: Any = Depends(get_db),
    settings: RuntimeSettings = Depends(get_settings_dep),
    n8n_client: N8nClient = Depends(get_n8n_client),
):
    return await job_service.submit_checkpoint_decision(
        db=db,
        job_id=job_id,
        checkpoint_id=checkpoint_id,
        decision=decision,
        settings=settings,
        n8n_client=n8n_client,
    )


@router.post(
    "/{job_id}/follow-up",
    response_model=JobResponse,
    status_code=status.HTTP_201_CREATED,
)
async def trigger_follow_up(
    job_id: str,
    payload: JobFollowUpRequest,
    db: Any = Depends(get_db),
    settings: RuntimeSettings = Depends(get_settings_dep),
    n8n_client: N8nClient = Depends(get_n8n_client),
):
    return await job_service.trigger_follow_up_job(
        db=db,
        parent_job_id=job_id,
        req=payload,
        settings=settings,
        n8n_client=n8n_client,
    )


@router.post("/{job_id}/sync-status", response_model=JobDetailResponse)
async def sync_job_status(
    job_id: str,
    db: Any = Depends(get_db),
    settings: RuntimeSettings = Depends(get_settings_dep),
    n8n_client: N8nClient = Depends(get_n8n_client),
):
    return await job_service.sync_job_from_n8n(
        db=db,
        job_id=job_id,
        settings=settings,
        n8n_client=n8n_client,
    )
