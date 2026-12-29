export type AuthMode = 'device' | 'local' | 'disabled' | 'unauthenticated';

export interface TrustedDevice {
  id: string;
  name: string;
  key_fingerprint: string;
  user_agent: string;
  created_at: string;
  last_seen_at: string;
  last_ip: string | null;
  is_current: boolean;
}

export interface AuthStatus {
  enabled: boolean;
  authenticated: boolean;
  mode: AuthMode;
  device: TrustedDevice | null;
  has_registered_devices: boolean;
  bootstrap_available: boolean;
}

export interface IssuedPairingCode {
  code: string;
  label: string;
  expires_at: string;
}

export interface AuthChallenge {
  challenge_id: string;
  nonce: string;
  expires_at: string;
}

export function buildChallengeSigningMessage(params: {
  challengeId: string;
  nonce: string;
  deviceId: string;
}): string {
  return `kok-zt-v1:${params.challengeId}:${params.nonce}:${params.deviceId}`;
}

export function suggestDeviceName(userAgent: string): string {
  const ua = userAgent || '';
  const os = /Android/i.test(ua)
    ? 'Android'
    : /iPhone/i.test(ua)
      ? 'iPhone'
      : /iPad/i.test(ua)
        ? 'iPad'
        : /Mac OS X|Macintosh/i.test(ua)
          ? 'Mac'
          : /Windows/i.test(ua)
            ? 'Windows'
            : /Linux/i.test(ua)
              ? 'Linux'
              : '내 기기';

  const browser = /SamsungBrowser/i.test(ua)
    ? 'Samsung Internet'
    : /Edg\//i.test(ua)
      ? 'Edge'
      : /Chrome|CriOS/i.test(ua)
        ? 'Chrome'
        : /Firefox|FxiOS/i.test(ua)
          ? 'Firefox'
          : /Safari/i.test(ua)
            ? 'Safari'
            : '';

  return browser ? `${os} ${browser}` : os;
}

export function formatDeviceAgentSummary(userAgent: string): string {
  if (!userAgent.trim()) return '알 수 없는 브라우저';
  return suggestDeviceName(userAgent);
}
