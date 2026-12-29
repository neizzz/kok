import {
  buildChallengeSigningMessage,
  type AuthStatus,
  type IssuedPairingCode,
  type TrustedDevice,
} from '../../domain/entities/auth.ts';
import { AppError } from '../../domain/errors.ts';
import type { AuthGateway, DeviceKeyStorePort } from '../ports/auth.ts';
import type { NotifierPort } from '../ports/notifier.ts';

export class AuthUseCases {
  private readonly gateway: AuthGateway;
  private readonly keyStore: DeviceKeyStorePort;
  private readonly notifier: NotifierPort;

  constructor(
    gateway: AuthGateway,
    keyStore: DeviceKeyStorePort,
    notifier: NotifierPort,
  ) {
    this.gateway = gateway;
    this.keyStore = keyStore;
    this.notifier = notifier;
  }

  isDeviceKeySupported(): boolean {
    return this.keyStore.isSupported();
  }

  async getStatus(): Promise<AuthStatus> {
    return this.gateway.getStatus();
  }

  async hasStoredDeviceKey(): Promise<boolean> {
    if (!this.keyStore.isSupported()) return false;
    const deviceId = await this.keyStore.getStoredDeviceId();
    return Boolean(deviceId);
  }

  async verifyStoredDevice(options?: { silent?: boolean }): Promise<TrustedDevice | null> {
    if (!this.keyStore.isSupported()) return null;
    const deviceId = await this.keyStore.getStoredDeviceId();
    if (!deviceId) return null;

    try {
      const challenge = await this.gateway.createChallenge(deviceId);
      const message = buildChallengeSigningMessage({
        challengeId: challenge.challenge_id,
        nonce: challenge.nonce,
        deviceId,
      });
      const signature = await this.keyStore.signMessage(message);
      const verified = await this.gateway.verifyChallenge({
        deviceId,
        challengeId: challenge.challenge_id,
        signature,
      });
      if (!options?.silent) {
        this.notifier.success(`'${verified.device.name}' 기기로 인증되었습니다.`);
      }
      return verified.device;
    } catch (error) {
      if (error instanceof AppError && error.status === 401) {
        await this.keyStore.clear();
        if (!options?.silent) {
          this.notifier.error('등록이 해제되었거나 차단된 기기입니다. 새 등록 코드로 다시 등록하세요.');
        }
        return null;
      }
      throw error;
    }
  }

  async registerCurrentDevice(params: {
    pairingCode: string;
    deviceName: string;
  }): Promise<TrustedDevice> {
    if (!this.keyStore.isSupported()) {
      throw new AppError(
        0,
        '보안 컨텍스트(HTTPS 또는 localhost)에서만 Zero Trust 기기 키를 생성할 수 있습니다.',
        '/api/auth/devices/register',
      );
    }

    const { publicKeySpki } = await this.keyStore.generateAndStorePendingKeyPair();
    const res = await this.gateway.registerDevice({
      pairingCode: params.pairingCode.trim(),
      deviceName: params.deviceName.trim(),
      publicKeySpki,
    });
    await this.keyStore.commitPendingKeyPair(res.device.id);
    this.notifier.success(`'${res.device.name}' 기기가 등록되었습니다.`);
    return res.device;
  }

  async logout(): Promise<void> {
    await this.gateway.logout();
    this.notifier.info('현재 세션을 잠갔습니다.');
  }

  async listDevices(): Promise<TrustedDevice[]> {
    return this.gateway.listDevices();
  }

  async createPairingCode(label?: string): Promise<IssuedPairingCode> {
    const issued = await this.gateway.createPairingCode(label?.trim() || undefined);
    this.notifier.success('1회용 기기 등록 코드를 발급했습니다.');
    return issued;
  }

  async revokeDevice(deviceId: string, deviceName?: string): Promise<void> {
    await this.gateway.revokeDevice(deviceId);
    const localDeviceId = this.keyStore.isSupported()
      ? await this.keyStore.getStoredDeviceId()
      : null;
    if (localDeviceId === deviceId) {
      await this.keyStore.clear();
    }
    this.notifier.info(
      deviceName ? `'${deviceName}' 기기의 접근 권한을 차단했습니다.` : '기기 접근 권한을 차단했습니다.',
    );
  }
}
