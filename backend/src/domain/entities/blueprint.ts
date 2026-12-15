import { NotFoundError, ValidationError } from '../errors.js';

export type InputFieldType = 'text' | 'textarea' | 'select' | 'number' | 'tags';

export interface InputFieldDef {
  key: string;
  label: string;
  type: InputFieldType;
  required: boolean;
  placeholder: string;
  defaultValue: unknown;
  options: string[];
}

export interface FollowUpActionDef {
  id: string;
  label: string;
  description: string;
  n8nWorkflowId: string | null;
  webhookUrl: string;
}

export interface BlueprintProps {
  id: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  n8nWorkflowId: string | null;
  n8nWorkflowName: string | null;
  triggerWebhookUrl: string;
  inputSchema: InputFieldDef[];
  followUpActions: FollowUpActionDef[];
  createdAt: Date;
  updatedAt: Date;
}

export interface BlueprintUpdatePatch {
  name?: string;
  description?: string;
  category?: string;
  n8nWorkflowId?: string | null;
  n8nWorkflowName?: string | null;
  triggerWebhookUrl?: string;
  inputSchema?: InputFieldDef[];
  followUpActions?: FollowUpActionDef[];
}

export function slugify(value: string, fallbackSuffix: string): string {
  const slug = value
    .trim()
    .toLowerCase()
    .replace(/[^a-zA-Z0-9가-힣]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || `blueprint-${fallbackSuffix}`;
}

export class Blueprint {
  private readonly props: BlueprintProps;

  constructor(props: BlueprintProps) {
    this.props = {
      ...props,
      triggerWebhookUrl: props.triggerWebhookUrl.trim(),
      inputSchema: props.inputSchema.map((f) => ({ ...f, options: [...f.options] })),
      followUpActions: props.followUpActions.map((a) => ({ ...a })),
    };
  }

  get id(): string {
    return this.props.id;
  }
  get name(): string {
    return this.props.name;
  }
  get slug(): string {
    return this.props.slug;
  }
  get description(): string {
    return this.props.description;
  }
  get category(): string {
    return this.props.category;
  }
  get n8nWorkflowId(): string | null {
    return this.props.n8nWorkflowId;
  }
  get n8nWorkflowName(): string | null {
    return this.props.n8nWorkflowName;
  }
  get triggerWebhookUrl(): string {
    return this.props.triggerWebhookUrl;
  }
  get inputSchema(): InputFieldDef[] {
    return this.props.inputSchema;
  }
  get followUpActions(): FollowUpActionDef[] {
    return this.props.followUpActions;
  }
  get createdAt(): Date {
    return this.props.createdAt;
  }
  get updatedAt(): Date {
    return this.props.updatedAt;
  }

  toProps(): BlueprintProps {
    return {
      ...this.props,
      inputSchema: this.props.inputSchema.map((f) => ({ ...f, options: [...f.options] })),
      followUpActions: this.props.followUpActions.map((a) => ({ ...a })),
    };
  }

  withUpdates(patch: BlueprintUpdatePatch, now: Date): Blueprint {
    return new Blueprint({
      ...this.toProps(),
      ...(patch.name !== undefined ? { name: patch.name } : {}),
      ...(patch.description !== undefined ? { description: patch.description } : {}),
      ...(patch.category !== undefined ? { category: patch.category } : {}),
      ...(patch.n8nWorkflowId !== undefined ? { n8nWorkflowId: patch.n8nWorkflowId } : {}),
      ...(patch.n8nWorkflowName !== undefined ? { n8nWorkflowName: patch.n8nWorkflowName } : {}),
      ...(patch.triggerWebhookUrl !== undefined
        ? { triggerWebhookUrl: patch.triggerWebhookUrl.trim() }
        : {}),
      ...(patch.inputSchema !== undefined ? { inputSchema: patch.inputSchema } : {}),
      ...(patch.followUpActions !== undefined ? { followUpActions: patch.followUpActions } : {}),
      updatedAt: now,
    });
  }

  requireLinkedWorkflowId(): string {
    if (!this.props.n8nWorkflowId) {
      throw new ValidationError('Blueprint does not have a linked n8n_workflow_id to clone.');
    }
    return this.props.n8nWorkflowId;
  }

  linkClonedWorkflow(
    clonedWorkflowId: string,
    clonedWorkflowName: string,
    webhookPaths: string[],
    now: Date,
  ): Blueprint {
    const nextTriggerUrl =
      webhookPaths.length > 0 ? `/webhook/${webhookPaths[0]}` : this.props.triggerWebhookUrl;

    return new Blueprint({
      ...this.toProps(),
      n8nWorkflowId: clonedWorkflowId,
      n8nWorkflowName: clonedWorkflowName,
      triggerWebhookUrl: nextTriggerUrl,
      updatedAt: now,
    });
  }

  findFollowUpAction(actionId: string): FollowUpActionDef {
    const matched = this.props.followUpActions.find((a) => a.id === actionId);
    if (!matched) {
      throw new NotFoundError(`Follow-up action '${actionId}' not found on blueprint`);
    }
    return matched;
  }
}

export const STARTER_BLOG_BLUEPRINT_SLUG = 'starter-blog-hitl';
export const STARTER_BLOG_WORKFLOW_NAME = '[Starter] Blog Content HITL Workflow';

export function buildStarterBlogBlueprintProps(params: {
  id: string;
  blogWorkflowId: string | null;
  followupWorkflowId: string | null;
  now: Date;
}): BlueprintProps {
  return {
    id: params.id,
    name: '기술 블로그 포스트 (HITL)',
    slug: STARTER_BLOG_BLUEPRINT_SLUG,
    description:
      '초안 생성 후 Web UI에서 검토/수정/재생성/승인을 거쳐 확정하고, SNS 요약 후속 워크플로까지 실행하는 기본 템플릿입니다.',
    category: 'blog',
    n8nWorkflowId: params.blogWorkflowId,
    n8nWorkflowName: params.blogWorkflowId ? STARTER_BLOG_WORKFLOW_NAME : null,
    triggerWebhookUrl: '/webhook/content-blog-hitl',
    inputSchema: [
      {
        key: 'topic',
        label: '컨텐츠 주제',
        type: 'text',
        required: true,
        placeholder: '예: n8n으로 사내 컨텐츠 파이프라인 자동화하기',
        defaultValue: null,
        options: [],
      },
      {
        key: 'audience',
        label: '대상 독자',
        type: 'text',
        required: false,
        placeholder: '예: 스타트업 마케터, 백엔드 개발자',
        defaultValue: '프로덕트 메이커 및 개발자',
        options: [],
      },
      {
        key: 'tone',
        label: '톤앤매너',
        type: 'select',
        required: true,
        placeholder: '',
        defaultValue: '전문적이면서 친근한',
        options: ['전문적이면서 친근한', '간결한 기술 문서체', '스토리텔링 중심', '캐주얼 SNS 톤'],
      },
    ],
    followUpActions: [
      {
        id: 'sns-summary',
        label: 'SNS 요약본 생성',
        description:
          '승인된 블로그 본문을 기반으로 LinkedIn/X 배포용 요약 컨텐츠를 생성합니다.',
        n8nWorkflowId: params.followupWorkflowId,
        webhookUrl: '/webhook/content-followup-sns',
      },
    ],
    createdAt: params.now,
    updatedAt: params.now,
  };
}
