import {
  buildChallengeSigningMessage,
  formatPairingCode,
  isExpired,
  normalizePairingCode,
  validateDeviceName,
  type AuthStatus,
  type DeviceSession,
  type TrustedDevice,
} from '../../domain/entities/auth.js';
import {
  ConflictError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '../../domain/errors.js';
import type {
  AuthChallengeRepository,
  AuthCryptoPort,
  DeviceSessionRepository,
  PairingCodeRepository,
  TrustedDeviceRepository,
} from '../ports/auth.js';
import type { Clock, IdGenerator } from '../ports/system.js';

export interface ZeroTrustConfig {
  enabled: boolean;
  allowLocalBypass: boolean;
  bootstrapCode: string;
  sessionTtlMs: number;
  pairingCodeTtlMs: number;
  challengeTtlMs: number;
}

export interface IssuedPairingCode {
  code: string;
  label: string;
  expires_at: Date;
}

export interface IssuedAuthChallenge {
  challenge_id: string;
  nonce: string;
  expires_at: Date;
}

export interface AuthenticatedDeviceResult {
  device: TrustedDevice;
  session: DeviceSession;
  sessionToken: string;
}

const TOUCH_INTERVAL_MS = 60_000;

export class AuthUseCases {
  constructor(
    private readonly config: ZeroTrustConfig,
    private readonly deviceRepo: TrustedDeviceRepository,
    private readonly sessionRepo: DeviceSessionRepository,
    private readonly pairingCodeRepo: PairingCodeRepository,
    private readonly challengeRepo: AuthChallengeRepository,
    private readonly crypto: AuthCryptoPort,
    private readonly clock: Clock,
    private readonly idGen: IdGenerator,
  ) {}

  getConfig(): ZeroTrustConfig {
    return this.config;
  }

  async authenticateSession(
    rawToken: string | null,
    ip: string | null,
  ): Promise<{ session: DeviceSession; device: TrustedDevice } | null> {
    if (!rawToken || !rawToken.trim()) return null;

    const tokenHash = this.crypto.sha256Hex(rawToken.trim());
    const session = await this.sessionRepo.findByTokenHash(tokenHash);
    if (!session) return null;

    const now = this.clock.now();
    if (isExpired(session.expires_at, now)) {
      await this.sessionRepo.deleteById(session.id);
      return null;
    }

    const device = await this.deviceRepo.findById(session.device_id);
    if (!device || device.revoked_at !== null) {
      await this.sessionRepo.deleteById(session.id);
      return null;
    }

    if (now.getTime() - session.last_seen_at.getTime() >= TOUCH_INTERVAL_MS) {
      await Promise.all([
        this.sessionRepo.touchLastSeen(session.id, now, ip),
        this.deviceRepo.touchLastSeen(device.id, now, ip),
      ]);
      device.last_seen_at = now;
      device.last_ip = ip;
    }

    return { session, device };
  }

  async getStatus(params: {
    rawToken: string | null;
    isLocalBypass: boolean;
    ip: string | null;
  }): Promise<AuthStatus> {
    const activeCount = await this.deviceRepo.countActive();
    const bootstrapAvailable = activeCount === 0 && Boolean(this.config.bootstrapCode.trim());

    if (!this.config.enabled) {
      return {
        enabled: false,
        authenticated: true,
        mode: 'disabled',
        device: null,
        has_registered_devices: activeCount > 0,
        bootstrap_available: bootstrapAvailable,
      };
    }

    const sessionAuth = await this.authenticateSession(params.rawToken, params.ip);
    if (sessionAuth) {
      return {
        enabled: true,
        authenticated: true,
        mode: 'device',
        device: sessionAuth.device,
        has_registered_devices: activeCount > 0,
        bootstrap_available: bootstrapAvailable,
      };
    }

    if (params.isLocalBypass) {
      return {
        enabled: true,
        authenticated: true,
        mode: 'local',
        device: null,
        has_registered_devices: activeCount > 0,
        bootstrap_available: bootstrapAvailable,
      };
    }

    return {
      enabled: true,
      authenticated: false,
      mode: 'unauthenticated',
      device: null,
      has_registered_devices: activeCount > 0,
      bootstrap_available: bootstrapAvailable,
    };
  }

  async createPairingCode(params: {
    label?: string;
    createdByDeviceId: string | null;
  }): Promise<IssuedPairingCode> {
    const now = this.clock.now();
    const rawCode = this.crypto.generatePairingCode();
    const normalized = normalizePairingCode(rawCode);
    const formatted = formatPairingCode(normalized);
    const label = (params.label ?? '').trim().slice(0, 80);
    const expiresAt = new Date(now.getTime() + this.config.pairingCodeTtlMs);

    await this.pairingCodeRepo.insert({
      id: this.idGen.nextId(),
      code_hash: this.crypto.sha256Hex(normalized),
      label,
      created_by_device_id: params.createdByDeviceId,
      created_at: now,
      expires_at: expiresAt,
      used_at: null,
      used_by_device_id: null,
    });

    return {
      code: formatted,
      label,
      expires_at: expiresAt,
    };
  }

  async registerDevice(params: {
    pairingCode: string;
    deviceName: string;
    publicKeySpki: string;
    userAgent: string;
    ip: string | null;
  }): Promise<AuthenticatedDeviceResult> {
    const deviceName = validateDeviceName(params.deviceName);
    const publicKeySpki = params.publicKeySpki.trim();
    if (!this.crypto.validateP256SpkiBase64(publicKeySpki)) {
      throw new ValidationError('유효하지 않은 기기 공개키(ECDSA P-256) 형식입니다.');
    }

    const normalizedCode = normalizePairingCode(params.pairingCode);
    if (!normalizedCode) {
      throw new UnauthorizedError('기기 등록 코드를 입력해주세요.');
    }

    const now = this.clock.now();
    const existingByKey = await this.deviceRepo.findByPublicKey(publicKeySpki);
    if (existingByKey && existingByKey.revoked_at === null) {
      throw new ConflictError('이미 등록된 기기 키입니다.');
    }

    const deviceId = this.idGen.nextId();
    const codeHash = this.crypto.sha256Hex(normalizedCode);
    const storedPairingCode = await this.pairingCodeRepo.findByCodeHash(codeHash);

    let authorized = false;
    if (storedPairingCode) {
      if (storedPairingCode.used_at !== null || isExpired(storedPairingCode.expires_at, now)) {
        throw new UnauthorizedError('만료되었거나 이미 사용된 등록 코드입니다.');
      }
      const consumed = await this.pairingCodeRepo.markUsed(storedPairingCode.id, deviceId, now);
      if (!consumed) {
        throw new UnauthorizedError('이미 사용된 등록 코드입니다.');
      }
      authorized = true;
    } else if (this.config.bootstrapCode.trim()) {
      const activeCount = await this.deviceRepo.countActive();
      const expectedHash = this.crypto.sha256Hex(normalizePairingCode(this.config.bootstrapCode));
      if (activeCount === 0 && this.crypto.timingSafeEqualHex(codeHash, expectedHash)) {
        authorized = true;
      }
    }

    if (!authorized) {
      throw new UnauthorizedError('유효하지 않은 기기 등록 코드입니다.');
    }

    const device: TrustedDevice = {
      id: deviceId,
      name: deviceName,
      public_key_spki: publicKeySpki,
      key_fingerprint: this.crypto.sha256Hex(publicKeySpki).slice(0, 16),
      user_agent: params.userAgent.slice(0, 300),
      created_at: now,
      last_seen_at: now,
      last_ip: params.ip,
      revoked_at: null,
    };

    await this.deviceRepo.insert(device);

    const { session, sessionToken } = await this.createSessionForDevice({
      deviceId: device.id,
      userAgent: params.userAgent,
      ip: params.ip,
      now,
    });

    return { device, session, sessionToken };
  }

  async createChallenge(deviceId: string): Promise<IssuedAuthChallenge> {
    const trimmedId = deviceId.trim();
    if (!trimmedId) {
      throw new ValidationError('기기 ID가 필요합니다.');
    }

    const device = await this.deviceRepo.findById(trimmedId);
    if (!device || device.revoked_at !== null) {
      throw new UnauthorizedError('등록되지 않았거나 차단된 기기입니다.');
    }

    const now = this.clock.now();
    const challengeId = this.idGen.nextId();
    const nonce = this.crypto.generateToken(32);
    const expiresAt = new Date(now.getTime() + this.config.challengeTtlMs);

    await this.challengeRepo.insert({
      id: challengeId,
      device_id: device.id,
      nonce,
      created_at: now,
      expires_at: expiresAt,
      used_at: null,
    });

    return {
      challenge_id: challengeId,
      nonce,
      expires_at: expiresAt,
    };
  }

  async verifyChallenge(params: {
    deviceId: string;
    challengeId: string;
    signatureBase64: string;
    userAgent: string;
    ip: string | null;
  }): Promise<AuthenticatedDeviceResult> {
    const now = this.clock.now();
    const challenge = await this.challengeRepo.findById(params.challengeId.trim());
    if (
      !challenge ||
      challenge.device_id !== params.deviceId.trim() ||
      challenge.used_at !== null ||
      isExpired(challenge.expires_at, now)
    ) {
      throw new UnauthorizedError('유효하지 않거나 만료된 인증 챌린지입니다.');
    }

    const device = await this.deviceRepo.findById(challenge.device_id);
    if (!device || device.revoked_at !== null) {
      throw new UnauthorizedError('등록되지 않았거나 차단된 기기입니다.');
    }

    const message = buildChallengeSigningMessage({
      challengeId: challenge.id,
      nonce: challenge.nonce,
      deviceId: device.id,
    });

    const validSignature = this.crypto.verifyP256Signature({
      spkiBase64: device.public_key_spki,
      message,
      signatureBase64: params.signatureBase64.trim(),
    });

    if (!validSignature) {
      throw new UnauthorizedError('기기 서명 검증에 실패했습니다.');
    }

    const consumed = await this.challengeRepo.markUsed(challenge.id, now);
    if (!consumed) {
      throw new UnauthorizedError('이미 사용된 인증 챌린지입니다.');
    }

    await this.deviceRepo.touchLastSeen(device.id, now, params.ip);
    device.last_seen_at = now;
    device.last_ip = params.ip;

    const { session, sessionToken } = await this.createSessionForDevice({
      deviceId: device.id,
      userAgent: params.userAgent,
      ip: params.ip,
      now,
    });

    return { device, session, sessionToken };
  }

  async logout(rawToken: string | null): Promise<void> {
    if (!rawToken || !rawToken.trim()) return;
    const tokenHash = this.crypto.sha256Hex(rawToken.trim());
    const session = await this.sessionRepo.findByTokenHash(tokenHash);
    if (session) {
      await this.sessionRepo.deleteById(session.id);
    }
  }

  async listDevices(): Promise<TrustedDevice[]> {
    return this.deviceRepo.listActive();
  }

  async revokeDevice(deviceId: string): Promise<void> {
    const device = await this.deviceRepo.findById(deviceId.trim());
    if (!device || device.revoked_at !== null) {
      throw new NotFoundError('등록된 기기를 찾을 수 없습니다.');
    }
    const now = this.clock.now();
    await this.deviceRepo.revoke(device.id, now);
    await this.sessionRepo.deleteByDeviceId(device.id);
  }

  private async createSessionForDevice(params: {
    deviceId: string;
    userAgent: string;
    ip: string | null;
    now: Date;
  }): Promise<{ session: DeviceSession; sessionToken: string }> {
    const sessionToken = this.crypto.generateToken(32);
    const session: DeviceSession = {
      id: this.idGen.nextId(),
      device_id: params.deviceId,
      token_hash: this.crypto.sha256Hex(sessionToken),
      created_at: params.now,
      expires_at: new Date(params.now.getTime() + this.config.sessionTtlMs),
      last_seen_at: params.now,
      ip: params.ip,
      user_agent: params.userAgent.slice(0, 300),
    };
    await this.sessionRepo.insert(session);
    return { session, sessionToken };
  }
}
