import { generateKeyPairSync, sign } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildApplication, type ApplicationContainer } from '../../src/container.js';
import { buildChallengeSigningMessage } from '../../src/domain/entities/auth.js';
import { N8nHttpGateway } from '../../src/infrastructure/n8n/N8nHttpGateway.js';
import {
  InMemoryCheckpointRepository,
  InMemoryJobRepository,
  InMemoryProjectRepository,
  InMemorySettingsRepository,
} from '../fakes/inMemoryRepositories.js';

function createDeviceKeyPair() {
  const { publicKey, privateKey } = generateKeyPairSync('ec', {
    namedCurve: 'prime256v1',
  });
  const spkiDer = publicKey.export({ format: 'der', type: 'spki' });
  return {
    publicKeySpki: Buffer.from(spkiDer).toString('base64'),
    signMessage(message: string): string {
      const sig = sign('sha256', Buffer.from(message, 'utf8'), {
        key: privateKey,
        dsaEncoding: 'ieee-p1363',
      });
      return sig.toString('base64');
    },
  };
}

function extractSessionCookie(setCookieHeader: string | string[] | undefined): string {
  const raw = Array.isArray(setCookieHeader) ? setCookieHeader[0] : setCookieHeader;
  expect(raw).toBeTruthy();
  return raw!.split(';')[0]!;
}

describe('Zero Trust Device Authentication', () => {
  let app: ApplicationContainer;
  let fakeNow: Date;

  beforeEach(async () => {
    fakeNow = new Date('2026-12-28T07:00:00.000Z');
    app = await buildApplication({
      corsOrigins: ['https://kok.cchsv.me', 'http://localhost:24100'],
      settingsDefaults: {
        n8nBaseUrl: 'http://n8n:5678',
        n8nPublicUrl: 'http://localhost:5678',
        n8nApiKey: 'test-api-key',
        webhookSecret: 'test-secret',
        callbackBaseUrl: 'http://backend:8000',
      },
      zeroTrust: {
        enabled: true,
        allowLocalBypass: true,
        bootstrapCode: 'INIT-9999',
        sessionTtlMs: 24 * 60 * 60 * 1000,
        pairingCodeTtlMs: 10 * 60 * 1000,
        challengeTtlMs: 2 * 60 * 1000,
      },
      jobRepo: new InMemoryJobRepository(),
      checkpointRepo: new InMemoryCheckpointRepository(),
      projectRepo: new InMemoryProjectRepository(),
      settingsRepo: new InMemorySettingsRepository(),
      workflowEngine: new N8nHttpGateway(async () => Response.json({ ok: true })),
      clock: { now: () => new Date(fakeNow.getTime()) },
    });
  });

  it('blocks unauthenticated external requests, prevents localhost spoofing, and allows n8n webhooks', async () => {
    const blocked = await app.server.inject({
      method: 'GET',
      url: '/api/jobs',
      headers: {
        host: 'kok.cchsv.me',
        'cf-connecting-ip': '203.0.113.10',
        'cf-ray': '999999-ICN',
      },
    });
    expect(blocked.statusCode).toBe(401);

    const spoofed = await app.server.inject({
      method: 'GET',
      url: '/api/jobs',
      headers: {
        host: 'localhost:24100',
        'cf-ray': 'spoof-ray',
      },
    });
    expect(spoofed.statusCode).toBe(401);

    const webhook = await app.server.inject({
      method: 'POST',
      url: '/api/webhooks/n8n/feed',
      headers: {
        host: 'kok.cchsv.me',
        'cf-connecting-ip': '203.0.113.10',
        'x-webhook-secret': 'test-secret',
      },
      payload: {
        source_name: 'n8n 테스트',
        artifact: {
          content_type: 'markdown',
          title: '웹훅 허용 테스트',
          body: '- 정상 수신',
        },
      },
    });
    expect(webhook.statusCode).toBe(201);
  });

  it('supports one-time pairing registration, challenge-response verification, and instant revocation', async () => {
    // 1. Localhost issues a 1-time pairing code
    const codeResp = await app.server.inject({
      method: 'POST',
      url: '/api/auth/pairing-codes',
      headers: { host: 'localhost:24100' },
      payload: { label: '내 안드로이드 폰' },
    });
    expect(codeResp.statusCode).toBe(201);
    const { code } = codeResp.json() as { code: string };
    expect(code).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);

    // 2. Register device remotely using pairing code + ECDSA P-256 public key
    const deviceKey = createDeviceKeyPair();
    const regResp = await app.server.inject({
      method: 'POST',
      url: '/api/auth/devices/register',
      headers: {
        host: 'kok.cchsv.me',
        'cf-connecting-ip': '203.0.113.20',
        'x-forwarded-proto': 'https',
        'user-agent': 'Mozilla/5.0 (Linux; Android 15) Chrome/135.0',
      },
      payload: {
        pairing_code: code,
        device_name: '내 갤럭시',
        public_key_spki: deviceKey.publicKeySpki,
      },
    });
    expect(regResp.statusCode).toBe(201);
    const regBody = regResp.json() as { device: { id: string; name: string } };
    const sessionCookie = extractSessionCookie(regResp.headers['set-cookie']);

    // Reusing the same 1-time code fails
    const otherKey = createDeviceKeyPair();
    const reuseResp = await app.server.inject({
      method: 'POST',
      url: '/api/auth/devices/register',
      headers: { host: 'kok.cchsv.me' },
      payload: {
        pairing_code: code,
        device_name: '공격자 기기',
        public_key_spki: otherKey.publicKeySpki,
      },
    });
    expect(reuseResp.statusCode).toBe(401);

    // 3. Access protected endpoint remotely with session cookie -> 200
    const authedJobs = await app.server.inject({
      method: 'GET',
      url: '/api/jobs',
      headers: {
        host: 'kok.cchsv.me',
        'cf-connecting-ip': '203.0.113.20',
        cookie: sessionCookie,
      },
    });
    expect(authedJobs.statusCode).toBe(200);

    // 4. Logout clears session; challenge-response re-authenticates with private key
    await app.server.inject({
      method: 'POST',
      url: '/api/auth/logout',
      headers: { host: 'kok.cchsv.me', cookie: sessionCookie },
    });

    const afterLogout = await app.server.inject({
      method: 'GET',
      url: '/api/jobs',
      headers: { host: 'kok.cchsv.me', cookie: sessionCookie },
    });
    expect(afterLogout.statusCode).toBe(401);

    const chResp = await app.server.inject({
      method: 'POST',
      url: '/api/auth/challenge',
      headers: { host: 'kok.cchsv.me' },
      payload: { device_id: regBody.device.id },
    });
    expect(chResp.statusCode).toBe(200);
    const challenge = chResp.json() as { challenge_id: string; nonce: string };

    const msg = buildChallengeSigningMessage({
      challengeId: challenge.challenge_id,
      nonce: challenge.nonce,
      deviceId: regBody.device.id,
    });

    // Wrong key signature fails
    const badVerify = await app.server.inject({
      method: 'POST',
      url: '/api/auth/verify',
      headers: { host: 'kok.cchsv.me' },
      payload: {
        device_id: regBody.device.id,
        challenge_id: challenge.challenge_id,
        signature: otherKey.signMessage(msg),
      },
    });
    expect(badVerify.statusCode).toBe(401);

    // Valid device private key signature succeeds
    const goodVerify = await app.server.inject({
      method: 'POST',
      url: '/api/auth/verify',
      headers: { host: 'kok.cchsv.me', 'x-forwarded-proto': 'https' },
      payload: {
        device_id: regBody.device.id,
        challenge_id: challenge.challenge_id,
        signature: deviceKey.signMessage(msg),
      },
    });
    expect(goodVerify.statusCode).toBe(200);
    const freshCookie = extractSessionCookie(goodVerify.headers['set-cookie']);

    // Replaying used challenge fails
    const replayVerify = await app.server.inject({
      method: 'POST',
      url: '/api/auth/verify',
      headers: { host: 'kok.cchsv.me' },
      payload: {
        device_id: regBody.device.id,
        challenge_id: challenge.challenge_id,
        signature: deviceKey.signMessage(msg),
      },
    });
    expect(replayVerify.statusCode).toBe(401);

    // 5. Revoke device immediately kills active session and blocks new challenges
    const revokeResp = await app.server.inject({
      method: 'DELETE',
      url: `/api/auth/devices/${regBody.device.id}`,
      headers: { host: 'localhost:24100' },
    });
    expect(revokeResp.statusCode).toBe(204);

    const blockedAfterRevoke = await app.server.inject({
      method: 'GET',
      url: '/api/jobs',
      headers: { host: 'kok.cchsv.me', cookie: freshCookie },
    });
    expect(blockedAfterRevoke.statusCode).toBe(401);

    const challengeAfterRevoke = await app.server.inject({
      method: 'POST',
      url: '/api/auth/challenge',
      headers: { host: 'kok.cchsv.me' },
      payload: { device_id: regBody.device.id },
    });
    expect(challengeAfterRevoke.statusCode).toBe(401);
  });

  it('allows bootstrap code only when zero devices are registered', async () => {
    const firstKey = createDeviceKeyPair();
    const firstReg = await app.server.inject({
      method: 'POST',
      url: '/api/auth/devices/register',
      headers: { host: 'kok.cchsv.me' },
      payload: {
        pairing_code: 'INIT-9999',
        device_name: '첫 번째 기기',
        public_key_spki: firstKey.publicKeySpki,
      },
    });
    expect(firstReg.statusCode).toBe(201);

    const secondKey = createDeviceKeyPair();
    const secondReg = await app.server.inject({
      method: 'POST',
      url: '/api/auth/devices/register',
      headers: { host: 'kok.cchsv.me' },
      payload: {
        pairing_code: 'INIT-9999',
        device_name: '두 번째 기기',
        public_key_spki: secondKey.publicKeySpki,
      },
    });
    expect(secondReg.statusCode).toBe(401);
  });
});
