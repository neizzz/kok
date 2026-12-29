import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { AuthUseCases } from '../../../application/useCases/auth.js';
import { isTrustedLocalRequest, type TrustedDevice } from '../../../domain/entities/auth.js';
import { UnauthorizedError } from '../../../domain/errors.js';

export const SESSION_COOKIE_NAME = 'kok_zt_session';

export interface ZeroTrustRequestContext {
  mode: 'device' | 'local' | 'disabled';
  device: TrustedDevice | null;
}

declare module 'fastify' {
  interface FastifyRequest {
    zeroTrust?: ZeroTrustRequestContext;
  }
}

function firstHeader(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

export function extractCookieValue(
  cookieHeader: string | undefined,
  name: string,
): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(eqIdx + 1).trim());
    }
  }
  return null;
}

export function extractClientIp(request: FastifyRequest): string | null {
  const cfIp = firstHeader(request.headers['cf-connecting-ip'])?.trim();
  if (cfIp) return cfIp;

  const forwarded = firstHeader(request.headers['x-forwarded-for'])?.trim();
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }

  const realIp = firstHeader(request.headers['x-real-ip'])?.trim();
  if (realIp) return realIp;

  return request.ip || null;
}

export function isRequestOverHttps(request: FastifyRequest): boolean {
  const proto = firstHeader(request.headers['x-forwarded-proto'])?.toLowerCase();
  if (proto === 'https') return true;
  const cfVisitor = firstHeader(request.headers['cf-visitor'])?.toLowerCase();
  if (cfVisitor && cfVisitor.includes('https')) return true;
  return request.protocol === 'https';
}

export function checkRequestLocalBypass(
  request: FastifyRequest,
  allowLocalBypass: boolean,
): boolean {
  return isTrustedLocalRequest({
    allowLocalBypass,
    hostHeader: firstHeader(request.headers.host),
    cfConnectingIp: firstHeader(request.headers['cf-connecting-ip']),
    cfRay: firstHeader(request.headers['cf-ray']),
    forwardedHost: firstHeader(request.headers['x-forwarded-host']),
    forwardedFor: firstHeader(request.headers['x-forwarded-for']),
    realIp: firstHeader(request.headers['x-real-ip']),
    remoteIp: request.ip,
  });
}

function setSessionCookie(
  reply: FastifyReply,
  request: FastifyRequest,
  token: string,
  maxAgeMs: number,
): void {
  const maxAgeSec = Math.max(60, Math.floor(maxAgeMs / 1000));
  const secure = isRequestOverHttps(request);
  const cookie = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSec}`,
    ...(secure ? ['Secure'] : []),
  ].join('; ');
  reply.header('Set-Cookie', cookie);
}

function clearSessionCookie(reply: FastifyReply, request: FastifyRequest): void {
  const secure = isRequestOverHttps(request);
  const cookie = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
    ...(secure ? ['Secure'] : []),
  ].join('; ');
  reply.header('Set-Cookie', cookie);
}

function presentTrustedDevice(device: TrustedDevice, currentDeviceId: string | null) {
  return {
    id: device.id,
    name: device.name,
    key_fingerprint: device.key_fingerprint,
    user_agent: device.user_agent,
    created_at: device.created_at.toISOString(),
    last_seen_at: device.last_seen_at.toISOString(),
    last_ip: device.last_ip,
    is_current: currentDeviceId !== null && device.id === currentDeviceId,
  };
}

const registerDeviceSchema = z.object({
  pairing_code: z.string().min(1).max(64),
  device_name: z.string().min(1).max(80),
  public_key_spki: z.string().min(32).max(1024),
});

const createPairingCodeSchema = z
  .object({
    label: z.string().max(80).optional(),
  })
  .optional();

const createChallengeSchema = z.object({
  device_id: z.string().min(1).max(128),
});

const verifyChallengeSchema = z.object({
  device_id: z.string().min(1).max(128),
  challenge_id: z.string().min(1).max(128),
  signature: z.string().min(16).max(512),
});

const PUBLIC_AUTH_PATHS = new Set([
  '/api/auth/status',
  '/api/auth/devices/register',
  '/api/auth/challenge',
  '/api/auth/verify',
  '/api/auth/logout',
]);

export function isZeroTrustPublicRoute(method: string, url: string): boolean {
  if (method.toUpperCase() === 'OPTIONS') return true;
  const pathname = url.split('?')[0] ?? '';
  if (pathname === '/health') return true;
  if (pathname.startsWith('/api/webhooks/n8n/')) return true;
  if (PUBLIC_AUTH_PATHS.has(pathname)) return true;
  if (!pathname.startsWith('/api/')) return true;
  return false;
}

export function registerZeroTrustGuard(app: FastifyInstance, auth: AuthUseCases): void {
  app.addHook('onRequest', async (request) => {
    if (isZeroTrustPublicRoute(request.method, request.url)) {
      return;
    }

    const config = auth.getConfig();
    if (!config.enabled) {
      request.zeroTrust = { mode: 'disabled', device: null };
      return;
    }

    const rawToken = extractCookieValue(request.headers.cookie, SESSION_COOKIE_NAME);
    const clientIp = extractClientIp(request);
    const sessionAuth = await auth.authenticateSession(rawToken, clientIp);
    if (sessionAuth) {
      request.zeroTrust = { mode: 'device', device: sessionAuth.device };
      return;
    }

    if (checkRequestLocalBypass(request, config.allowLocalBypass)) {
      request.zeroTrust = { mode: 'local', device: null };
      return;
    }

    throw new UnauthorizedError('등록된 기기 인증이 필요합니다.');
  });
}

export function registerAuthRoutes(app: FastifyInstance, auth: AuthUseCases): void {
  app.get('/api/auth/status', async (request) => {
    const config = auth.getConfig();
    const rawToken = extractCookieValue(request.headers.cookie, SESSION_COOKIE_NAME);
    const isLocalBypass = checkRequestLocalBypass(request, config.allowLocalBypass);
    const status = await auth.getStatus({
      rawToken,
      isLocalBypass,
      ip: extractClientIp(request),
    });

    return {
      enabled: status.enabled,
      authenticated: status.authenticated,
      mode: status.mode,
      device: status.device ? presentTrustedDevice(status.device, status.device.id) : null,
      has_registered_devices: status.has_registered_devices,
      bootstrap_available: status.bootstrap_available,
    };
  });

  app.post('/api/auth/devices/register', async (request, reply) => {
    const body = registerDeviceSchema.parse(request.body ?? {});
    const userAgent = firstHeader(request.headers['user-agent']) ?? '';
    const result = await auth.registerDevice({
      pairingCode: body.pairing_code,
      deviceName: body.device_name,
      publicKeySpki: body.public_key_spki,
      userAgent,
      ip: extractClientIp(request),
    });

    setSessionCookie(reply, request, result.sessionToken, auth.getConfig().sessionTtlMs);
    return reply.status(201).send({
      authenticated: true,
      device: presentTrustedDevice(result.device, result.device.id),
      expires_at: result.session.expires_at.toISOString(),
    });
  });

  app.post('/api/auth/challenge', async (request) => {
    const body = createChallengeSchema.parse(request.body ?? {});
    const challenge = await auth.createChallenge(body.device_id);
    return {
      challenge_id: challenge.challenge_id,
      nonce: challenge.nonce,
      expires_at: challenge.expires_at.toISOString(),
    };
  });

  app.post('/api/auth/verify', async (request, reply) => {
    const body = verifyChallengeSchema.parse(request.body ?? {});
    const userAgent = firstHeader(request.headers['user-agent']) ?? '';
    const result = await auth.verifyChallenge({
      deviceId: body.device_id,
      challengeId: body.challenge_id,
      signatureBase64: body.signature,
      userAgent,
      ip: extractClientIp(request),
    });

    setSessionCookie(reply, request, result.sessionToken, auth.getConfig().sessionTtlMs);
    return {
      authenticated: true,
      device: presentTrustedDevice(result.device, result.device.id),
      expires_at: result.session.expires_at.toISOString(),
    };
  });

  app.post('/api/auth/logout', async (request, reply) => {
    const rawToken = extractCookieValue(request.headers.cookie, SESSION_COOKIE_NAME);
    await auth.logout(rawToken);
    clearSessionCookie(reply, request);
    return { ok: true };
  });

  // Protected routes below (guarded by registerZeroTrustGuard)
  app.get('/api/auth/devices', async (request) => {
    const devices = await auth.listDevices();
    const currentDeviceId = request.zeroTrust?.device?.id ?? null;
    return devices.map((device) => presentTrustedDevice(device, currentDeviceId));
  });

  app.post('/api/auth/pairing-codes', async (request, reply) => {
    const body = createPairingCodeSchema.parse(request.body);
    const issued = await auth.createPairingCode({
      label: body?.label,
      createdByDeviceId: request.zeroTrust?.device?.id ?? null,
    });
    return reply.status(201).send({
      code: issued.code,
      label: issued.label,
      expires_at: issued.expires_at.toISOString(),
    });
  });

  app.delete<{ Params: { deviceId: string } }>(
    '/api/auth/devices/:deviceId',
    async (request, reply) => {
      const { deviceId } = request.params;
      await auth.revokeDevice(deviceId);
      if (request.zeroTrust?.device?.id === deviceId) {
        clearSessionCookie(reply, request);
      }
      return reply.status(204).send();
    },
  );
}
