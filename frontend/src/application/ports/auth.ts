import type {
  AuthChallenge,
  AuthStatus,
  IssuedPairingCode,
  TrustedDevice,
} from '../../domain/entities/auth.ts';

export interface AuthGateway {
  getStatus(): Promise<AuthStatus>;
  registerDevice(input: {
    pairingCode: string;
    deviceName: string;
    publicKeySpki: string;
  }): Promise<{ authenticated: boolean; device: TrustedDevice; expires_at: string }>;
  createChallenge(deviceId: string): Promise<AuthChallenge>;
  verifyChallenge(input: {
    deviceId: string;
    challengeId: string;
    signature: string;
  }): Promise<{ authenticated: boolean; device: TrustedDevice; expires_at: string }>;
  logout(): Promise<void>;
  listDevices(): Promise<TrustedDevice[]>;
  createPairingCode(label?: string): Promise<IssuedPairingCode>;
  revokeDevice(deviceId: string): Promise<void>;
}

export interface DeviceKeyStorePort {
  isSupported(): boolean;
  getStoredDeviceId(): Promise<string | null>;
  generateAndStorePendingKeyPair(): Promise<{ publicKeySpki: string }>;
  commitPendingKeyPair(deviceId: string): Promise<void>;
  signMessage(message: string): Promise<string>;
  clear(): Promise<void>;
}
