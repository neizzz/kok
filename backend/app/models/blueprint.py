from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, Field


InputFieldType = Literal["text", "textarea", "select", "number", "tags"]


class InputFieldDef(BaseModel):
    key: str = Field(..., min_length=1, max_length=64)
    label: str = Field(..., min_length=1, max_length=120)
    type: InputFieldType = "text"
    required: bool = True
    placeholder: str = ""
    default_value: Any = None
    options: list[str] = Field(default_factory=list)


class FollowUpActionDef(BaseModel):
    id: str = Field(..., min_length=1, max_length=64)
    label: str = Field(..., min_length=1, max_length=120)
    description: str = ""
    n8n_workflow_id: str | None = None
    webhook_url: str = Field(..., min_length=1)


class BlueprintCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    slug: str | None = Field(default=None, max_length=120)
    description: str = ""
    category: str = "general"
    n8n_workflow_id: str | None = None
    n8n_workflow_name: str | None = None
    trigger_webhook_url: str = Field(..., min_length=1)
    input_schema: list[InputFieldDef] = Field(default_factory=list)
    follow_up_actions: list[FollowUpActionDef] = Field(default_factory=list)


class BlueprintUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    description: str | None = None
    category: str | None = None
    n8n_workflow_id: str | None = None
    n8n_workflow_name: str | None = None
    trigger_webhook_url: str | None = None
    input_schema: list[InputFieldDef] | None = None
    follow_up_actions: list[FollowUpActionDef] | None = None


class BlueprintResponse(BaseModel):
    id: str
    name: str
    slug: str
    description: str = ""
    category: str = "general"
    n8n_workflow_id: str | None = None
    n8n_workflow_name: str | None = None
    trigger_webhook_url: str
    n8n_editor_url: str | None = None
    input_schema: list[InputFieldDef] = Field(default_factory=list)
    follow_up_actions: list[FollowUpActionDef] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


class CloneWorkflowRequest(BaseModel):
    new_workflow_name: str | None = None
    activate: bool = False
