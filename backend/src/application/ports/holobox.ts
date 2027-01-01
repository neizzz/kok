import type { HoloboxBaseTheme, PersonaVoiceMeta } from '../../domain/entities/asset.js';
import type {
  HoloboxPersonaApplyResult,
  HoloboxPersonaSummary,
  HoloboxReactionApplyResult,
  HoloboxReactionSummary,
  HoloboxReactionTriggerType,
  HoloboxStudioStatus,
} from '../../domain/entities/holobox.js';

export interface HoloboxBinaryAttachment {
  bytes: Uint8Array;
  fileName: string;
  contentType: string;
}

export interface HoloboxRemotePersonaRequest {
  personaId: string;
  personaName: string;
  baseTheme: HoloboxBaseTheme;
  prompt: string;
  traits?: Record<string, unknown> | null;
  voiceMeta?: PersonaVoiceMeta | null;
  vrm?: HoloboxBinaryAttachment | null;
  vrmUrlFallback?: string | null;
  voice?: HoloboxBinaryAttachment | null;
  voiceUrlFallback?: string | null;
  sourceAssetIds: {
    vrmAssetId?: string | null;
    voiceAssetId?: string | null;
    promptAssetId?: string | null;
  };
}

export interface HoloboxRemoteReactionRequest {
  personaId: string;
  reactionId: string;
  reactionName: string;
  triggerType: HoloboxReactionTriggerType;
  triggerKeywords: string[];
  minSuperchatKrw: number | null;
  baseTheme: HoloboxBaseTheme | null;
  cameraTimeline: Record<string, unknown> | null;
  stageSpec: Record<string, unknown> | null;
  vrma?: HoloboxBinaryAttachment | null;
  vrmaUrlFallback?: string | null;
  audio?: HoloboxBinaryAttachment | null;
  audioUrlFallback?: string | null;
  backdrop?: HoloboxBinaryAttachment | null;
  backdropUrlFallback?: string | null;
  activateNow: boolean;
  sourceAssetIds: {
    vrmaAssetId?: string | null;
    backdropAssetId?: string | null;
    cameraAssetId?: string | null;
  };
}

export interface HoloboxStudioGateway {
  getBaseUrl(): string;
  checkHealth(): Promise<HoloboxStudioStatus>;
  listPersonas(): Promise<HoloboxPersonaSummary[]>;
  listPersonaReactions(personaId: string): Promise<HoloboxReactionSummary[]>;
  applyPersonaProfile(request: HoloboxRemotePersonaRequest): Promise<HoloboxPersonaApplyResult>;
  applyPersonaReaction(request: HoloboxRemoteReactionRequest): Promise<HoloboxReactionApplyResult>;
}
