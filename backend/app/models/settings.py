from datetime import datetime
from pydantic import BaseModel, Field


class RuntimeSettings(BaseModel):
    n8n_base_url: str
    n8n_public_url: str
    n8n_api_key: str = ""
    webhook_secret: str
    callback_base_url: str
    updated_at: datetime | None = None


class SettingsUpdate(BaseModel):
    n8n_base_url: str | None = None
    n8n_public_url: str | None = None
    n8n_api_key: str | None = None
    webhook_secret: str | None = None
    callback_base_url: str | None = None


class N8nTestResult(BaseModel):
    ok: bool
    message: str
    workflow_count: int | None = None


class N8nWorkflowSummary(BaseModel):
    id: str
    name: str
    active: bool = False
    webhook_paths: list[str] = Field(default_factory=list)
    editor_url: str


class ImportedTemplateItem(BaseModel):
    filename: str
    workflow_id: str | None = None
    workflow_name: str
    status: str
    editor_url: str | None = None
    error: str | None = None


class ImportTemplatesResult(BaseModel):
    imported: list[ImportedTemplateItem] = Field(default_factory=list)
    seeded_blueprints: int = 0
