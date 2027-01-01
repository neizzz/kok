import type { FastifyInstance } from 'fastify';
import type { HoloboxUseCases } from '../../../application/useCases/holobox.js';
import {
  presentHoloboxPersonaApplyResult,
  presentHoloboxPersonaList,
  presentHoloboxReactionApplyResult,
  presentHoloboxReactionList,
  presentHoloboxStatus,
} from '../presenters.js';
import {
  applyHoloboxPersonaSchema,
  applyHoloboxReactionSchema,
} from '../schemas.js';

export interface HoloboxRoutesDeps {
  holobox: HoloboxUseCases;
}

export function registerHoloboxRoutes(app: FastifyInstance, deps: HoloboxRoutesDeps): void {
  app.get('/api/holobox/status', async () => {
    const status = await deps.holobox.getStatus();
    return presentHoloboxStatus(status);
  });

  app.get('/api/holobox/personas', async () => {
    const result = await deps.holobox.listPersonas();
    return presentHoloboxPersonaList(result);
  });

  app.get<{ Params: { personaId: string } }>(
    '/api/holobox/personas/:personaId/reactions',
    async (request) => {
      const result = await deps.holobox.listPersonaReactions(request.params.personaId);
      return presentHoloboxReactionList(result);
    },
  );

  app.post('/api/holobox/personas/apply', async (request) => {
    const body = applyHoloboxPersonaSchema.parse(request.body);
    const result = await deps.holobox.createAndApplyPersona({
      personaId: body.persona_id,
      personaName: body.persona_name,
      baseTheme: body.base_theme,
      vrmAssetId: body.vrm_asset_id ?? null,
      voiceAssetId: body.voice_asset_id ?? null,
      promptAssetId: body.prompt_asset_id ?? null,
      promptText: body.prompt_text ?? null,
      saveProfileAsset: body.save_profile_asset,
    });
    return presentHoloboxPersonaApplyResult(result);
  });

  app.post('/api/holobox/reactions/apply', async (request) => {
    const body = applyHoloboxReactionSchema.parse(request.body);
    const result = await deps.holobox.createAndApplyReaction({
      personaId: body.persona_id,
      reactionId: body.reaction_id ?? null,
      reactionName: body.reaction_name,
      triggerType: body.trigger_type,
      triggerKeywords: body.trigger_keywords,
      minSuperchatKrw: body.min_superchat_krw ?? null,
      vrmaAssetId: body.vrma_asset_id ?? null,
      backdropAssetId: body.backdrop_asset_id ?? null,
      cameraAssetId: body.camera_asset_id ?? null,
      baseTheme: body.base_theme ?? null,
      includeRigAudio: body.include_rig_audio,
      activateNow: body.activate_now,
    });
    return presentHoloboxReactionApplyResult(result);
  });
}
