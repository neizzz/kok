import type { HoloboxPersonaId } from './artifact.ts';

export type HoloboxReactionTriggerType = 'manual' | 'superchat' | 'keyword' | 'dance' | 'idle';

export const HOLOBOX_TRIGGER_LABELS: Record<
  HoloboxReactionTriggerType,
  { label: string; description: string }
> = {
  manual: {
    label: '수동 실행',
    description: '조정실(/control) 버튼으로 원할 때 직접 실행',
  },
  superchat: {
    label: '슈퍼챗 후원',
    description: '설정 금액 이상의 슈퍼챗이 들어오면 자동 실행',
  },
  keyword: {
    label: '채팅 키워드',
    description: '채팅에 지정 키워드가 감지되면 자동 실행',
  },
  dance: {
    label: '댄스 요청',
    description: '춤/챌린지 리액션 슬롯으로 실행',
  },
  idle: {
    label: '대기 연출',
    description: '방송 대기/전환 구간에 실행',
  },
};

export interface HoloboxStudioStatus {
  ok: boolean;
  base_url: string;
  version: string | null;
  message: string;
}

export interface HoloboxPersonaSummary {
  id: string;
  name: string;
  base_theme: HoloboxPersonaId;
  source: 'holobox' | 'builtin' | 'kok_local';
  has_vrm: boolean;
  has_voice: boolean;
  has_prompt: boolean;
  reactions_count: number;
  updated_at: string | null;
}

export interface HoloboxPersonaListResponse {
  connected: boolean;
  base_url: string;
  error: string | null;
  personas: HoloboxPersonaSummary[];
}

export interface HoloboxReactionSummary {
  id: string;
  persona_id: string;
  name: string;
  trigger_type: HoloboxReactionTriggerType;
  trigger_keywords: string[];
  min_superchat_krw: number | null;
  has_vrma: boolean;
  has_audio: boolean;
  has_backdrop: boolean;
  has_camera_timeline: boolean;
  has_stage_spec: boolean;
  updated_at: string | null;
}

export interface HoloboxReactionListResponse {
  connected: boolean;
  base_url: string;
  error: string | null;
  reactions: HoloboxReactionSummary[];
}

export interface ApplyHoloboxPersonaPayload {
  persona_id: string;
  persona_name: string;
  base_theme: HoloboxPersonaId;
  vrm_asset_id?: string | null;
  voice_asset_id?: string | null;
  prompt_asset_id?: string | null;
  prompt_text?: string | null;
  save_profile_asset?: boolean;
}

export interface ApplyHoloboxPersonaResponse {
  applied: boolean;
  persona_id: string;
  persona_name: string;
  base_theme: HoloboxPersonaId;
  profile_path: string | null;
  uploaded_files: string[];
  saved_profile_asset_id: string | null;
  message: string;
  holobox_response?: Record<string, unknown> | null;
}

export interface ApplyHoloboxReactionPayload {
  persona_id: string;
  reaction_id?: string | null;
  reaction_name: string;
  trigger_type: HoloboxReactionTriggerType;
  trigger_keywords?: string[];
  min_superchat_krw?: number | null;
  vrma_asset_id?: string | null;
  backdrop_asset_id?: string | null;
  camera_asset_id?: string | null;
  base_theme?: HoloboxPersonaId | null;
  include_rig_audio?: boolean;
  activate_now?: boolean;
}

export interface ApplyHoloboxReactionResponse {
  applied: boolean;
  persona_id: string;
  reaction_id: string;
  reaction_name: string;
  uploaded_files: string[];
  activated: boolean;
  message: string;
  holobox_response?: Record<string, unknown> | null;
}
