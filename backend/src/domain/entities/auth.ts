import { ValidationError } from '../errors.js';

export interface TrustedDevice {
  id: string;
  name: string;
  public_key_spki: string;
  key_fingerprint: string;
  user_agent: string;
  created_at: Date;
  last_seen_at: Date;
  last_ip: string | null;
  revoked_at: Date | null;
}

export interface DeviceSession {
  id: string;
  device_id: string;
  token_hash: string;
  created_at: Date;
  expires_at: Date;
  last_seen_at: Date;
  ip: string | null;
  user_agent: string;
}

export interface PairingCode {
  id: string;
  code_hash: string;
  label: string;
  created_by_device_id: string | null;
  created_at: Date;
  expires_at: Date;
  used_at: Date | null;
  used_by_device_id: string | null;
}

export interface AuthChallenge {
  id: string;
  device_id: string;
  nonce: string;
  created_at: Date;
  expires_at: Date;
  used_at: Date | null;
}

export type AuthMode = 'device' | 'local' | 'disabled' | 'unauthenticated';

export interface AuthStatus {
  enabled: boolean;
  authenticated: boolean;
  mode: AuthMode;
  device: TrustedDevice | null;
  has_registered_devices: boolean;
  bootstrap_available: boolean;
}

export function normalizePairingCode(raw: string): string {
  return raw.replace(/[\s-]+/g, '').trim().toUpperCase();
}

export function formatPairingCode(normalized: string): string {
  const clean = normalizePairingCode(normalized);
  if (clean.length === 8) {
    return `${clean.slice(0, 4)}-${clean.slice(4)}`;
  }
  return clean;
}

export function validateDeviceName(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new ValidationError('기기 이름을 입력해주세요.');
  }
  if (trimmed.length > 80) {
    throw new ValidationError('기기 이름은 80자 이하로 입력해주세요.');
  }
  return trimmed;
}

export function buildChallengeSigningMessage(params: {
  challengeId: string;
  nonce: string;
  deviceId: string;
}): string {
  return `kok-zt-v1:${params.challengeId}:${params.nonce}:${params.deviceId}`;
}

export function isExpired(expiresAt: Date, now: Date): boolean {
  return expiresAt.getTime() <= now.getTime();
}

function stripPort(hostHeader: string): string {
  const trimmed = hostHeader.trim().toLowerCase();
  if (trimmed.startsWith('[')) {
    const end = trimmed.indexOf(']');
    return end >= 0 ? trimmed.slice(1, end) : trimmed;
  }
  const colonIdx = trimmed.indexOf(':');
  return colonIdx >= 0 ? trimmed.slice(0, colonIdx) : trimmed;
}

function normalizeIp(ip: string): string {
  const trimmed = ip.trim().toLowerCase();
  return trimmed.startsWith('::ffff:') ? trimmed.slice(7) : trimmed;
}

function isLocalOrDockerGatewayIp(rawIp: string): boolean {
  const ip = normalizeIp(rawIp);
  if (!ip) return true;
  if (ip === '127.0.0.1' || ip === '::1' || ip === 'localhost') return true;
  if (ip.startsWith('10.') || ip.startsWith('192.168.')) return true;
  if (ip.startsWith('172.')) {
    const second = Number(ip.split('.')[1]);
    if (Number.isInteger(second) && second >= 16 && second <= 31) return true;
  }
  return false;
}

export interface LocalBypassCheckInput {
  allowLocalBypass: boolean;
  hostHeader?: string;
  cfConnectingIp?: string;
  cfRay?: string;
  forwardedHost?: string;
  forwardedFor?: string;
  realIp?: string;
  remoteIp?: string;
}

export function isTrustedLocalRequest(input: LocalBypassCheckInput): boolean {
  if (!input.allowLocalBypass) return false;
  if (input.cfConnectingIp?.trim() || input.cfRay?.trim() || input.forwardedHost?.trim()) {
    return false;
  }

  const hostname = stripPort(input.hostHeader ?? '');
  if (hostname !== 'localhost' && hostname !== '127.0.0.1' && hostname !== '::1') {
    return false;
  }

  if (input.forwardedFor) {
    const hops = input.forwardedFor
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    if (hops.some((hop) => !isLocalOrDockerGatewayIp(hop))) {
      return false;
    }
  }

  if (input.realIp && !isLocalOrDockerGatewayIp(input.realIp)) {
    return false;
  }

  if (input.remoteIp && !isLocalOrDockerGatewayIp(input.remoteIp)) {
    return false;
  }

  return true;
}
