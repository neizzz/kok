import type {
  AuthChallenge,
  DeviceSession,
  PairingCode,
  TrustedDevice,
} from '../../domain/entities/auth.js';

export interface AuthCryptoPort {
  generateToken(byteLength?: number): string;
  generatePairingCode(): string;
  sha256Hex(input: string): string;
  timingSafeEqualHex(a: string, b: string): boolean;
  validateP256SpkiBase64(spkiBase64: string): boolean;
  verifyP256Signature(params: {
    spkiBase64: string;
    message: string;
    signatureBase64: string;
  }): boolean;
}

export interface TrustedDeviceRepository {
  listActive(): Promise<TrustedDevice[]>;
  countActive(): Promise<number>;
  findById(id: string): Promise<TrustedDevice | null>;
  findByPublicKey(publicKeySpki: string): Promise<TrustedDevice | null>;
  insert(device: TrustedDevice): Promise<void>;
  touchLastSeen(id: string, now: Date, ip: string | null): Promise<void>;
  revoke(id: string, now: Date): Promise<void>;
}

export interface DeviceSessionRepository {
  findByTokenHash(tokenHash: string): Promise<DeviceSession | null>;
  insert(session: DeviceSession): Promise<void>;
  touchLastSeen(id: string, now: Date, ip: string | null): Promise<void>;
  deleteById(id: string): Promise<void>;
  deleteByDeviceId(deviceId: string): Promise<void>;
}

export interface PairingCodeRepository {
  findByCodeHash(codeHash: string): Promise<PairingCode | null>;
  insert(code: PairingCode): Promise<void>;
  markUsed(id: string, deviceId: string, now: Date): Promise<boolean>;
}

export interface AuthChallengeRepository {
  findById(id: string): Promise<AuthChallenge | null>;
  insert(challenge: AuthChallenge): Promise<void>;
  markUsed(id: string, now: Date): Promise<boolean>;
}
