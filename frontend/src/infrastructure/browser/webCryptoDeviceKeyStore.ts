import type { DeviceKeyStorePort } from '../../application/ports/auth.ts';

const DB_NAME = 'kok-zero-trust-keystore';
const DB_VERSION = 1;
const STORE_NAME = 'keys';
const ACTIVE_RECORD_KEY = 'active-device';
const PENDING_RECORD_KEY = 'pending-device';

interface StoredKeyRecord {
  deviceId?: string;
  privateKey: CryptoKey;
  publicKeySpki: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

function openKeyDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB keystore'));
  });
}

async function idbGet(key: string): Promise<StoredKeyRecord | null> {
  const db = await openKeyDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(key);
    req.onsuccess = () => resolve((req.result as StoredKeyRecord | undefined) ?? null);
    req.onerror = () => reject(req.error ?? new Error('Failed to read keystore'));
    tx.oncomplete = () => db.close();
  });
}

async function idbPut(key: string, value: StoredKeyRecord): Promise<void> {
  const db = await openKeyDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(value, key);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to write keystore'));
    };
  });
}

async function idbDeleteAll(): Promise<void> {
  const db = await openKeyDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to clear keystore'));
    };
  });
}

export class WebCryptoDeviceKeyStore implements DeviceKeyStorePort {
  isSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      Boolean(window.isSecureContext) &&
      typeof crypto !== 'undefined' &&
      Boolean(crypto.subtle) &&
      typeof indexedDB !== 'undefined'
    );
  }

  async getStoredDeviceId(): Promise<string | null> {
    if (!this.isSupported()) return null;
    try {
      const record = await idbGet(ACTIVE_RECORD_KEY);
      return record?.deviceId ?? null;
    } catch {
      return null;
    }
  }

  async generateAndStorePendingKeyPair(): Promise<{ publicKeySpki: string }> {
    if (!this.isSupported()) {
      throw new Error('WebCrypto is unavailable in this context');
    }

    const keyPair = await crypto.subtle.generateKey(
      {
        name: 'ECDSA',
        namedCurve: 'P-256',
      },
      false, // non-extractable private key bound to this device
      ['sign', 'verify'],
    );

    const spkiBuf = await crypto.subtle.exportKey('spki', keyPair.publicKey);
    const publicKeySpki = bytesToBase64(new Uint8Array(spkiBuf));

    await idbPut(PENDING_RECORD_KEY, {
      privateKey: keyPair.privateKey,
      publicKeySpki,
    });

    return { publicKeySpki };
  }

  async commitPendingKeyPair(deviceId: string): Promise<void> {
    const pending = await idbGet(PENDING_RECORD_KEY);
    if (!pending) {
      throw new Error('Pending device keypair not found');
    }
    await idbPut(ACTIVE_RECORD_KEY, {
      deviceId,
      privateKey: pending.privateKey,
      publicKeySpki: pending.publicKeySpki,
    });
  }

  async signMessage(message: string): Promise<string> {
    const active = await idbGet(ACTIVE_RECORD_KEY);
    if (!active?.privateKey) {
      throw new Error('Registered device private key not found');
    }
    const data = new TextEncoder().encode(message);
    const sigBuf = await crypto.subtle.sign(
      {
        name: 'ECDSA',
        hash: 'SHA-256',
      },
      active.privateKey,
      data,
    );
    return bytesToBase64(new Uint8Array(sigBuf));
  }

  async clear(): Promise<void> {
    if (!this.isSupported()) return;
    try {
      await idbDeleteAll();
    } catch {
      // Ignore cleanup errors
    }
  }
}
