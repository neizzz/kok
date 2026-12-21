export type InputFieldType = 'text' | 'textarea' | 'select' | 'number' | 'tags';

export interface InputFieldDef {
  key: string;
  label: string;
  type: InputFieldType;
  required: boolean;
  placeholder: string;
  default_value?: unknown;
  options: string[];
}

export interface FollowUpActionDef {
  id: string;
  label: string;
  description: string;
  n8n_workflow_id?: string | null;
  webhook_url: string;
}

export interface Blueprint {
  id: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  n8n_workflow_id?: string | null;
  n8n_workflow_name?: string | null;
  trigger_webhook_url: string;
  n8n_editor_url?: string | null;
  input_schema: InputFieldDef[];
  follow_up_actions: FollowUpActionDef[];
  created_at: string;
  updated_at: string;
}

export type BlueprintInput = Omit<
  Blueprint,
  'id' | 'slug' | 'n8n_editor_url' | 'created_at' | 'updated_at'
> & {
  slug?: string;
};

export function buildInitialInputsFromSchema(schema: InputFieldDef[]): Record<string, unknown> {
  const defaults: Record<string, unknown> = {};
  for (const field of schema) {
    if (field.default_value !== undefined && field.default_value !== null) {
      defaults[field.key] = field.default_value;
    }
  }
  return defaults;
}

export function normalizeBlueprintInput(draft: BlueprintInput): BlueprintInput {
  return {
    ...draft,
    name: draft.name.trim(),
    category: draft.category.trim() || 'general',
    description: draft.description.trim(),
    n8n_workflow_id: draft.n8n_workflow_id?.trim() || null,
    n8n_workflow_name: draft.n8n_workflow_name?.trim() || null,
    trigger_webhook_url: draft.trigger_webhook_url.trim(),
    input_schema: draft.input_schema.filter((f) => f.key.trim().length > 0),
    follow_up_actions: draft.follow_up_actions.filter((a) => a.webhook_url.trim().length > 0),
  };
}
