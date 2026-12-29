import {
  createHash,
  createPublicKey,
  randomBytes,
  timingSafeEqual,
  verify,
} from 'node:crypto';
import type { AuthCryptoPort } from '../../application/ports/auth.js';

const PAIRING_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export class NodeAuthCrypto implements AuthCryptoPort {
  generateToken(byteLength = 32): string {
    return randomBytes(byteLength).toString('base64url');
  }

  generatePairingCode(): string {
    const bytes = randomBytes(8);
    let out = '';
    for (let i = 0; i < 8; i += 1) {
      out += PAIRING_ALPHABET[bytes[i]! % PAIRING_ALPHABET.length];
    }
    return `${out.slice(0, 4)}-${out.slice(4)}`;
  }

  sha256Hex(input: string): string {
    return createHash('sha256').update(input, 'utf8').digest('hex');
  }

  timingSafeEqualHex(a: string, b: string): boolean {
    if (a.length !== b.length) return false;
    const bufA = Buffer.from(a, 'hex');
    const bufB = Buffer.from(b, 'hex');
    if (bufA.length !== bufB.length || bufA.length === 0) return false;
    return timingSafeEqual(bufA, bufB);
  }

  validateP256SpkiBase64(spkiBase64: string): boolean {
    try {
      const der = Buffer.from(spkiBase64, 'base64');
      if (der.length < 64 || der.length > 512) return false;
      const keyObj = createPublicKey({
        key: der,
        format: 'der',
        type: 'spki',
      });
      return (
        keyObj.asymmetricKeyType === 'ec' &&
        keyObj.asymmetricKeyDetails?.namedCurve === 'prime256v1'
      );
    } catch {
      return false;
    }
  }

  verifyP256Signature(params: {
    spkiBase64: string;
    message: string;
    signatureBase64: string;
  }): boolean {
    try {
      const keyObj = createPublicKey({
        key: Buffer.from(params.spkiBase64, 'base64'),
        format: 'der',
        type: 'spki',
      });
      if (
        keyObj.asymmetricKeyType !== 'ec' ||
        keyObj.asymmetricKeyDetails?.namedCurve !== 'prime256v1'
      ) {
        return false;
      }

      const sigBuf = Buffer.from(params.signatureBase64, 'base64');
      if (sigBuf.length === 0) return false;

      // WebCrypto ECDSA P-256 produces 64-byte IEEE P1363 signatures; also allow DER fallback.
      const dsaEncoding = sigBuf.length === 64 ? 'ieee-p1363' : 'der';
      return verify(
        'sha256',
        Buffer.from(params.message, 'utf8'),
        { key: keyObj, dsaEncoding },
        sigBuf,
      );
    } catch {
      return false;
    }
  }
}
