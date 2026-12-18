import { MongoClient, type Db } from 'mongodb';

export async function ensureMongoIndexes(db: Db): Promise<void> {
  await Promise.all([
    db.collection('blueprints').createIndex({ slug: 1 }, { unique: true }),
    db.collection('jobs').createIndex({ created_at: -1 }),
    db.collection('jobs').createIndex({ status: 1 }),
    db.collection('jobs').createIndex({ blueprint_id: 1 }),
    db.collection('jobs').createIndex({ parent_job_id: 1 }),
    db.collection('checkpoints').createIndex({ job_id: 1, version: -1 }),
    db.collection('schedules').createIndex({ status: 1, next_run_at: 1 }),
    db.collection('schedules').createIndex({ blueprint_id: 1 }),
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
