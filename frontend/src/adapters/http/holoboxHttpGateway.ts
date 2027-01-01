import type { HoloboxGateway } from '../../application/ports/gateways.ts';
import type {
  ApplyHoloboxPersonaPayload,
  ApplyHoloboxPersonaResponse,
  ApplyHoloboxReactionPayload,
  ApplyHoloboxReactionResponse,
  HoloboxPersonaListResponse,
  HoloboxReactionListResponse,
  HoloboxStudioStatus,
} from '../../domain/entities/holobox.ts';
import type { HttpTransport } from './httpTransport.ts';

export class HttpHoloboxGateway implements HoloboxGateway {
  private readonly http: HttpTransport;

  constructor(http: HttpTransport) {
    this.http = http;
  }

  getStatus(): Promise<HoloboxStudioStatus> {
    return this.http.request<HoloboxStudioStatus>('/api/holobox/status');
  }

  listPersonas(): Promise<HoloboxPersonaListResponse> {
    return this.http.request<HoloboxPersonaListResponse>('/api/holobox/personas');
  }

  listPersonaReactions(personaId: string): Promise<HoloboxReactionListResponse> {
    return this.http.request<HoloboxReactionListResponse>(
      `/api/holobox/personas/${encodeURIComponent(personaId)}/reactions`,
    );
  }

  applyPersona(payload: ApplyHoloboxPersonaPayload): Promise<ApplyHoloboxPersonaResponse> {
    return this.http.request<ApplyHoloboxPersonaResponse>('/api/holobox/personas/apply', {
      method: 'POST',
      body: payload,
    });
  }

  applyReaction(payload: ApplyHoloboxReactionPayload): Promise<ApplyHoloboxReactionResponse> {
    return this.http.request<ApplyHoloboxReactionResponse>('/api/holobox/reactions/apply', {
      method: 'POST',
      body: payload,
    });
  }
}
