from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, Field

from app.models.job import ArtifactPayload, JobResponse


CheckpointStatus = Literal["pending", "approved", "revised", "discarded", "expired"]
DecisionAction = Literal["approve", "revise", "discard"]


class DecisionPayload(BaseModel):
    action: DecisionAction
    feedback: str = ""
    edited_artifact: ArtifactPayload | None = None
    extra_params: dict[str, Any] = Field(default_factory=dict)


class CheckpointWebhookPayload(BaseModel):
    job_id: str
    step_key: str = "review"
    step_name: str = "검토 대기"
    resume_url: str
    n8n_execution_id: str | None = None
    artifact: ArtifactPayload
    available_actions: list[DecisionAction] = Field(
        default_factory=lambda: ["approve", "revise", "discard"]
    )


class CompleteWebhookPayload(BaseModel):
    job_id: str
    n8n_execution_id: str | None = None
    final_artifact: ArtifactPayload


class ErrorWebhookPayload(BaseModel):
    job_id: str
    n8n_execution_id: str | None = None
    error_message: str = "Workflow execution failed"


class CheckpointResponse(BaseModel):
    id: str
    job_id: str
    version: int
    step_key: str
    step_name: str
    resume_url: str
    n8n_execution_id: str | None = None
    status: CheckpointStatus
    artifact: ArtifactPayload
    available_actions: list[DecisionAction]
    decision: DecisionPayload | None = None
    created_at: datetime
    decided_at: datetime | None = None


class JobDetailResponse(JobResponse):
    checkpoints: list[CheckpointResponse] = Field(default_factory=list)
    child_jobs: list[JobResponse] = Field(default_factory=list)
    n8n_execution_url: str | None = None
    follow_up_actions: list[dict[str, Any]] = Field(default_factory=list)
