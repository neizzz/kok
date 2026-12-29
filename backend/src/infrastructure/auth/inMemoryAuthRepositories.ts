import type {
  AuthChallengeRepository,
  DeviceSessionRepository,
  PairingCodeRepository,
  TrustedDeviceRepository,
} from '../../application/ports/auth.js';
import type {
  AuthChallenge,
  DeviceSession,
  PairingCode,
  TrustedDevice,
} from '../../domain/entities/auth.js';

export class InMemoryTrustedDeviceRepository implements TrustedDeviceRepository {
  private readonly items = new Map<string, TrustedDevice>();

  async listActive(): Promise<TrustedDevice[]> {
    return Array.from(this.items.values())
      .filter((d) => d.revoked_at === null)
      .sort((a, b) => b.last_seen_at.getTime() - a.last_seen_at.getTime());
  }

  async countActive(): Promise<number> {
    return (await this.listActive()).length;
  }

  async findById(id: string): Promise<TrustedDevice | null> {
    const found = this.items.get(id);
    return found ? { ...found } : null;
  }

  async findByPublicKey(publicKeySpki: string): Promise<TrustedDevice | null> {
    for (const d of this.items.values()) {
      if (d.public_key_spki === publicKeySpki) {
        return { ...d };
      }
    }
    return null;
  }

  async insert(device: TrustedDevice): Promise<void> {
    this.items.set(device.id, { ...device });
  }

  async touchLastSeen(id: string, now: Date, ip: string | null): Promise<void> {
    const existing = this.items.get(id);
    if (existing) {
      this.items.set(id, { ...existing, last_seen_at: now, last_ip: ip });
    }
  }

  async revoke(id: string, now: Date): Promise<void> {
    const existing = this.items.get(id);
    if (existing) {
      this.items.set(id, { ...existing, revoked_at: now });
    }
  }
}

export class InMemoryDeviceSessionRepository implements DeviceSessionRepository {
  private readonly items = new Map<string, DeviceSession>();

  async findByTokenHash(tokenHash: string): Promise<DeviceSession | null> {
    for (const s of this.items.values()) {
      if (s.token_hash === tokenHash) {
        return { ...s };
      }
    }
    return null;
  }

  async insert(session: DeviceSession): Promise<void> {
    this.items.set(session.id, { ...session });
  }

  async touchLastSeen(id: string, now: Date, ip: string | null): Promise<void> {
    const existing = this.items.get(id);
    if (existing) {
      this.items.set(id, { ...existing, last_seen_at: now, ip });
    }
  }

  async deleteById(id: string): Promise<void> {
    this.items.delete(id);
  }

  async deleteByDeviceId(deviceId: string): Promise<void> {
    for (const [id, s] of this.items.entries()) {
      if (s.device_id === deviceId) {
        this.items.delete(id);
      }
    }
  }
}

export class InMemoryPairingCodeRepository implements PairingCodeRepository {
  private readonly items = new Map<string, PairingCode>();

  async findByCodeHash(codeHash: string): Promise<PairingCode | null> {
    for (const item of this.items.values()) {
      if (item.code_hash === codeHash) {
        return { ...item };
      }
    }
    return null;
  }

  async insert(code: PairingCode): Promise<void> {
    this.items.set(code.id, { ...code });
  }

  async markUsed(id: string, deviceId: string, now: Date): Promise<boolean> {
    const existing = this.items.get(id);
    if (!existing || existing.used_at !== null) return false;
    this.items.set(id, { ...existing, used_at: now, used_by_device_id: deviceId });
    return true;
  }
}

export class InMemoryAuthChallengeRepository implements AuthChallengeRepository {
  private readonly items = new Map<string, AuthChallenge>();

  async findById(id: string): Promise<AuthChallenge | null> {
    const found = this.items.get(id);
    return found ? { ...found } : null;
  }

  async insert(challenge: AuthChallenge): Promise<void> {
    this.items.set(challenge.id, { ...challenge });
  }

  async markUsed(id: string, now: Date): Promise<boolean> {
    const existing = this.items.get(id);
    if (!existing || existing.used_at !== null) return false;
    this.items.set(id, { ...existing, used_at: now });
    return true;
  }
}
