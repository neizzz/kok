import hmac
from typing import Any
from fastapi import APIRouter, Depends, Header, HTTPException, status

from app.db import get_db
from app.deps import get_settings_dep
from app.models.checkpoint import (
    CheckpointResponse,
    CheckpointWebhookPayload,
    CompleteWebhookPayload,
    ErrorWebhookPayload,
)
from app.models.job import JobResponse
from app.models.settings import RuntimeSettings
from app.services import job_service

router = APIRouter(prefix="/webhooks/n8n", tags=["webhooks"])


def verify_webhook_secret(
    x_webhook_secret: str | None = Header(default=None, alias="X-Webhook-Secret"),
    settings: RuntimeSettings = Depends(get_settings_dep),
) -> None:
    expected = settings.webhook_secret
    if not expected:
        return
    if not x_webhook_secret or not hmac.compare_digest(x_webhook_secret, expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing X-Webhook-Secret header",
        )


@router.post(
    "/checkpoint",
    response_model=CheckpointResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(verify_webhook_secret)],
)
async def receive_checkpoint(
    payload: CheckpointWebhookPayload,
    db: Any = Depends(get_db),
):
    return await job_service.handle_checkpoint_webhook(db, payload)


@router.post(
    "/complete",
    response_model=JobResponse,
    dependencies=[Depends(verify_webhook_secret)],
)
async def receive_complete(
    payload: CompleteWebhookPayload,
    db: Any = Depends(get_db),
):
    return await job_service.handle_complete_webhook(db, payload)


@router.post(
    "/error",
    response_model=JobResponse,
    dependencies=[Depends(verify_webhook_secret)],
)
async def receive_error(
    payload: ErrorWebhookPayload,
    db: Any = Depends(get_db),
):
    return await job_service.handle_error_webhook(db, payload)
