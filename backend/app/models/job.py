from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, Field


JobStatus = Literal[
    "queued",
    "running",
    "waiting_review",
    "completed",
    "discarded",
    "failed",
]

ArtifactContentType = Literal["markdown", "text", "html", "json", "media"]


class MediaItem(BaseModel):
    type: Literal["image", "video", "audio", "file"] = "image"
    url: str
    caption: str = ""


class ArtifactPayload(BaseModel):
    content_type: ArtifactContentType = "markdown"
    title: str = ""
    body: str = ""
    media: list[MediaItem] = Field(default_factory=list)
    metadata: dict[str, Any] = Field(default_factory=dict)


class JobCreate(BaseModel):
    blueprint_id: str
    title: str | None = None
    inputs: dict[str, Any] = Field(default_factory=dict)


class JobFollowUpRequest(BaseModel):
    action_id: str | None = None
    label: str | None = None
    webhook_url: str | None = None
    inputs: dict[str, Any] = Field(default_factory=dict)


class JobResponse(BaseModel):
    id: str
    blueprint_id: str
    blueprint_name: str
    parent_job_id: str | None = None
    trigger_action_label: str | None = None
    title: str
    status: JobStatus
    inputs: dict[str, Any] = Field(default_factory=dict)
    n8n_execution_id: str | None = None
    current_checkpoint_id: str | None = None
    final_artifact: ArtifactPayload | None = None
    error_message: str | None = None
    created_at: datetime
    updated_at: datetime


class JobStatsResponse(BaseModel):
    total: int = 0
    queued: int = 0
    running: int = 0
    waiting_review: int = 0
    completed: int = 0
    discarded: int = 0
    failed: int = 0
