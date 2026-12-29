import type { Collection, Db } from 'mongodb';
import type {
  AuthChallengeRepository,
  DeviceSessionRepository,
  PairingCodeRepository,
  TrustedDeviceRepository,
} from '../../application/ports/auth.js';
import type {
  AuthChallenge,
  DeviceSession,
  PairingCode,
  TrustedDevice,
} from '../../domain/entities/auth.js';

interface TrustedDeviceDoc {
  _id: string;
  name: string;
  public_key_spki: string;
  key_fingerprint: string;
  user_agent: string;
  created_at: Date;
  last_seen_at: Date;
  last_ip: string | null;
  revoked_at: Date | null;
}

interface DeviceSessionDoc {
  _id: string;
  device_id: string;
  token_hash: string;
  created_at: Date;
  expires_at: Date;
  last_seen_at: Date;
  ip: string | null;
  user_agent: string;
}

interface PairingCodeDoc {
  _id: string;
  code_hash: string;
  label: string;
  created_by_device_id: string | null;
  created_at: Date;
  expires_at: Date;
  used_at: Date | null;
  used_by_device_id: string | null;
}

interface AuthChallengeDoc {
  _id: string;
  device_id: string;
  nonce: string;
  created_at: Date;
  expires_at: Date;
  used_at: Date | null;
}

function toDevice(doc: TrustedDeviceDoc): TrustedDevice {
  return {
    id: doc._id,
    name: doc.name,
    public_key_spki: doc.public_key_spki,
    key_fingerprint: doc.key_fingerprint,
    user_agent: doc.user_agent,
    created_at: new Date(doc.created_at),
    last_seen_at: new Date(doc.last_seen_at),
    last_ip: doc.last_ip ?? null,
    revoked_at: doc.revoked_at ? new Date(doc.revoked_at) : null,
  };
}

function toSession(doc: DeviceSessionDoc): DeviceSession {
  return {
    id: doc._id,
    device_id: doc.device_id,
    token_hash: doc.token_hash,
    created_at: new Date(doc.created_at),
    expires_at: new Date(doc.expires_at),
    last_seen_at: new Date(doc.last_seen_at),
    ip: doc.ip ?? null,
    user_agent: doc.user_agent,
  };
}

function toPairingCode(doc: PairingCodeDoc): PairingCode {
  return {
    id: doc._id,
    code_hash: doc.code_hash,
    label: doc.label,
    created_by_device_id: doc.created_by_device_id ?? null,
    created_at: new Date(doc.created_at),
    expires_at: new Date(doc.expires_at),
    used_at: doc.used_at ? new Date(doc.used_at) : null,
    used_by_device_id: doc.used_by_device_id ?? null,
  };
}

function toChallenge(doc: AuthChallengeDoc): AuthChallenge {
  return {
    id: doc._id,
    device_id: doc.device_id,
    nonce: doc.nonce,
    created_at: new Date(doc.created_at),
    expires_at: new Date(doc.expires_at),
    used_at: doc.used_at ? new Date(doc.used_at) : null,
  };
}

export class MongoTrustedDeviceRepository implements TrustedDeviceRepository {
  private readonly col: Collection<TrustedDeviceDoc>;

  constructor(db: Db) {
    this.col = db.collection<TrustedDeviceDoc>('trusted_devices');
  }

  async listActive(): Promise<TrustedDevice[]> {
    const docs = await this.col
      .find({ revoked_at: null })
      .sort({ last_seen_at: -1, created_at: -1 })
      .toArray();
    return docs.map(toDevice);
  }

  async countActive(): Promise<number> {
    return this.col.countDocuments({ revoked_at: null });
  }

  async findById(id: string): Promise<TrustedDevice | null> {
    const doc = await this.col.findOne({ _id: id });
    return doc ? toDevice(doc) : null;
  }

  async findByPublicKey(publicKeySpki: string): Promise<TrustedDevice | null> {
    const doc = await this.col.findOne({ public_key_spki: publicKeySpki });
    return doc ? toDevice(doc) : null;
  }

  async insert(device: TrustedDevice): Promise<void> {
    await this.col.insertOne({
      _id: device.id,
      name: device.name,
      public_key_spki: device.public_key_spki,
      key_fingerprint: device.key_fingerprint,
      user_agent: device.user_agent,
      created_at: device.created_at,
      last_seen_at: device.last_seen_at,
      last_ip: device.last_ip,
      revoked_at: device.revoked_at,
    });
  }

  async touchLastSeen(id: string, now: Date, ip: string | null): Promise<void> {
    await this.col.updateOne({ _id: id }, { $set: { last_seen_at: now, last_ip: ip } });
  }

  async revoke(id: string, now: Date): Promise<void> {
    await this.col.updateOne({ _id: id }, { $set: { revoked_at: now } });
  }
}

export class MongoDeviceSessionRepository implements DeviceSessionRepository {
  private readonly col: Collection<DeviceSessionDoc>;

  constructor(db: Db) {
    this.col = db.collection<DeviceSessionDoc>('device_sessions');
  }

  async findByTokenHash(tokenHash: string): Promise<DeviceSession | null> {
    const doc = await this.col.findOne({ token_hash: tokenHash });
    return doc ? toSession(doc) : null;
  }

  async insert(session: DeviceSession): Promise<void> {
    await this.col.insertOne({
      _id: session.id,
      device_id: session.device_id,
      token_hash: session.token_hash,
      created_at: session.created_at,
      expires_at: session.expires_at,
      last_seen_at: session.last_seen_at,
      ip: session.ip,
      user_agent: session.user_agent,
    });
  }

  async touchLastSeen(id: string, now: Date, ip: string | null): Promise<void> {
    await this.col.updateOne({ _id: id }, { $set: { last_seen_at: now, ip } });
  }

  async deleteById(id: string): Promise<void> {
    await this.col.deleteOne({ _id: id });
  }

  async deleteByDeviceId(deviceId: string): Promise<void> {
    await this.col.deleteMany({ device_id: deviceId });
  }
}

export class MongoPairingCodeRepository implements PairingCodeRepository {
  private readonly col: Collection<PairingCodeDoc>;

  constructor(db: Db) {
    this.col = db.collection<PairingCodeDoc>('pairing_codes');
  }

  async findByCodeHash(codeHash: string): Promise<PairingCode | null> {
    const doc = await this.col.findOne({ code_hash: codeHash });
    return doc ? toPairingCode(doc) : null;
  }

  async insert(code: PairingCode): Promise<void> {
    await this.col.insertOne({
      _id: code.id,
      code_hash: code.code_hash,
      label: code.label,
      created_by_device_id: code.created_by_device_id,
      created_at: code.created_at,
      expires_at: code.expires_at,
      used_at: code.used_at,
      used_by_device_id: code.used_by_device_id,
    });
  }

  async markUsed(id: string, deviceId: string, now: Date): Promise<boolean> {
    const res = await this.col.updateOne(
      { _id: id, used_at: null },
      { $set: { used_at: now, used_by_device_id: deviceId } },
    );
    return res.modifiedCount === 1;
  }
}

export class MongoAuthChallengeRepository implements AuthChallengeRepository {
  private readonly col: Collection<AuthChallengeDoc>;

  constructor(db: Db) {
    this.col = db.collection<AuthChallengeDoc>('auth_challenges');
  }

  async findById(id: string): Promise<AuthChallenge | null> {
    const doc = await this.col.findOne({ _id: id });
    return doc ? toChallenge(doc) : null;
  }

  async insert(challenge: AuthChallenge): Promise<void> {
    await this.col.insertOne({
      _id: challenge.id,
      device_id: challenge.device_id,
      nonce: challenge.nonce,
      created_at: challenge.created_at,
      expires_at: challenge.expires_at,
      used_at: challenge.used_at,
    });
  }

  async markUsed(id: string, now: Date): Promise<boolean> {
    const res = await this.col.updateOne(
      { _id: id, used_at: null },
      { $set: { used_at: now } },
    );
    return res.modifiedCount === 1;
  }
}
