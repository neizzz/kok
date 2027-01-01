import type {
  ApplyHoloboxPersonaPayload,
  ApplyHoloboxPersonaResponse,
  ApplyHoloboxReactionPayload,
  ApplyHoloboxReactionResponse,
  HoloboxPersonaListResponse,
  HoloboxReactionListResponse,
  HoloboxStudioStatus,
} from '../../domain/entities/holobox.ts';
import type { HoloboxGateway } from '../ports/gateways.ts';
import type { NotifierPort } from '../ports/notifier.ts';

export class HoloboxUseCases {
  private readonly gateway: HoloboxGateway;
  private readonly notifier: NotifierPort;

  constructor(gateway: HoloboxGateway, notifier: NotifierPort) {
    this.gateway = gateway;
    this.notifier = notifier;
  }

  getStatus(): Promise<HoloboxStudioStatus> {
    return this.gateway.getStatus();
  }

  listPersonas(): Promise<HoloboxPersonaListResponse> {
    return this.gateway.listPersonas();
  }

  listPersonaReactions(personaId: string): Promise<HoloboxReactionListResponse> {
    return this.gateway.listPersonaReactions(personaId);
  }

  async applyPersona(payload: ApplyHoloboxPersonaPayload): Promise<ApplyHoloboxPersonaResponse> {
    const res = await this.gateway.applyPersona(payload);
    this.notifier.success(res.message);
    return res;
  }

  async applyReaction(payload: ApplyHoloboxReactionPayload): Promise<ApplyHoloboxReactionResponse> {
    const res = await this.gateway.applyReaction(payload);
    this.notifier.success(res.message);
    return res;
  }
}
