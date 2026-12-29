import type { AuthGateway } from '../../application/ports/auth.ts';
import type {
  AuthChallenge,
  AuthStatus,
  IssuedPairingCode,
  TrustedDevice,
} from '../../domain/entities/auth.ts';
import type { HttpTransport } from './httpTransport.ts';

export class HttpAuthGateway implements AuthGateway {
  private readonly http: HttpTransport;

  constructor(http: HttpTransport) {
    this.http = http;
  }

  getStatus(): Promise<AuthStatus> {
    return this.http.request<AuthStatus>('/api/auth/status');
  }

  registerDevice(input: {
    pairingCode: string;
    deviceName: string;
    publicKeySpki: string;
  }): Promise<{ authenticated: boolean; device: TrustedDevice; expires_at: string }> {
    return this.http.request('/api/auth/devices/register', {
      method: 'POST',
      body: {
        pairing_code: input.pairingCode,
        device_name: input.deviceName,
        public_key_spki: input.publicKeySpki,
      },
    });
  }

  createChallenge(deviceId: string): Promise<AuthChallenge> {
    return this.http.request<AuthChallenge>('/api/auth/challenge', {
      method: 'POST',
      body: { device_id: deviceId },
    });
  }

  verifyChallenge(input: {
    deviceId: string;
    challengeId: string;
    signature: string;
  }): Promise<{ authenticated: boolean; device: TrustedDevice; expires_at: string }> {
    return this.http.request('/api/auth/verify', {
      method: 'POST',
      body: {
        device_id: input.deviceId,
        challenge_id: input.challengeId,
        signature: input.signature,
      },
    });
  }

  async logout(): Promise<void> {
    await this.http.request('/api/auth/logout', { method: 'POST' });
  }

  listDevices(): Promise<TrustedDevice[]> {
    return this.http.request<TrustedDevice[]>('/api/auth/devices');
  }

  createPairingCode(label?: string): Promise<IssuedPairingCode> {
    return this.http.request<IssuedPairingCode>('/api/auth/pairing-codes', {
      method: 'POST',
      body: label ? { label } : {},
    });
  }

  revokeDevice(deviceId: string): Promise<void> {
    return this.http.request<void>(`/api/auth/devices/${encodeURIComponent(deviceId)}`, {
      method: 'DELETE',
    });
  }
}
