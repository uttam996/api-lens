import { MongoClient, Db } from 'mongodb';
import { ApiLensConfig } from '../config/defaults';

let client: MongoClient | null = null;
let db: Db | null = null;
let connected = false;

export async function connectMongo(config: ApiLensConfig): Promise<void> {
  if (connected) return;

  try {
    client = new MongoClient(config.mongoUri, {
      serverSelectionTimeoutMS: 5000,
    });
    await client.connect();
    db = client.db();
    connected = true;
    console.log(`[api-lens] Successfully connected to MongoDB database: "${db.databaseName}"`);
  } catch (error) {
    console.error('[api-lens] Failed to connect to MongoDB. Logs will be dropped.', error);
  }
}

export function getDb(): Db | null {
  return db;
}

export function isConnected(): boolean {
  return connected;
}

export async function closeMongo(): Promise<void> {
  if (client && connected) {
    await client.close();
    connected = false;
    client = null;
    db = null;
  }
}
