import { MongoClient, type Db } from 'mongodb';

export async function ensureMongoIndexes(db: Db): Promise<void> {
  await Promise.all([
    db.collection('jobs').createIndex({ created_at: -1 }),
    db.collection('jobs').createIndex({ status: 1 }),
    db.collection('jobs').createIndex({ project_id: 1 }),
    db.collection('jobs').createIndex({ parent_job_id: 1 }),
    db.collection('checkpoints').createIndex({ job_id: 1, version: -1 }),
    db.collection('projects').createIndex({ normalized_name: 1 }, { unique: true }),
    db.collection('projects').createIndex({ created_at: -1 }),
    db.collection('content_assets').createIndex({ project_key: 1, kind: 1, updated_at: -1 }),
    db.collection('content_assets').createIndex({ updated_at: -1 }),
    db.collection('content_assets').createIndex({ source_job_ids: 1 }),
    db.collection('trusted_devices').createIndex({ public_key_spki: 1 }, { unique: true }),
    db.collection('trusted_devices').createIndex({ revoked_at: 1, last_seen_at: -1 }),
    db.collection('device_sessions').createIndex({ token_hash: 1 }, { unique: true }),
    db.collection('device_sessions').createIndex({ device_id: 1 }),
    db.collection('device_sessions').createIndex({ expires_at: 1 }, { expireAfterSeconds: 0 }),
    db.collection('pairing_codes').createIndex({ code_hash: 1 }, { unique: true }),
    db.collection('pairing_codes').createIndex({ expires_at: 1 }, { expireAfterSeconds: 0 }),
    db.collection('auth_challenges').createIndex({ expires_at: 1 }, { expireAfterSeconds: 0 }),
  ]);
}

export class MongoConnection {
  private client: MongoClient | null = null;
  private database: Db | null = null;

  constructor(
    private readonly uri: string,
    private readonly dbName: string,
  ) {}

  async connect(): Promise<Db> {
    if (this.database) {
      return this.database;
    }
    this.client = new MongoClient(this.uri);
    await this.client.connect();
    this.database = this.client.db(this.dbName);
    await ensureMongoIndexes(this.database);
    return this.database;
  }

  getDb(): Db {
    if (!this.database) {
      throw new Error('MongoConnection is not connected');
    }
    return this.database;
  }

  async close(): Promise<void> {
    if (this.client) {
      await this.client.close();
      this.client = null;
      this.database = null;
    }
  }
}
