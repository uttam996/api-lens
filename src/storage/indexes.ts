import { Collection } from 'mongodb';
import { getDb, isConnected } from './mongo';
import { getCollectionName } from './partition';
import { ApiLensConfig, LogDocument } from '../config/defaults';

export async function createIndexes(config: ApiLensConfig): Promise<void> {
  if (!isConnected()) return;
  const db = getDb();
  if (!db) return;

  // We ensure indexes on the current collection
  const collectionName = await getCollectionName(new Date(), config);
  const collection = db.collection<LogDocument>(collectionName);
  
  await setupCollectionIndexes(collection, config);
}

export async function setupCollectionIndexes(collection: Collection<LogDocument>, config: ApiLensConfig): Promise<void> {
  try {
    // Indexes for querying
    await collection.createIndex({ timestamp: -1 });
    await collection.createIndex({ 'response.status_code': 1 });
    await collection.createIndex({ 'request.method': 1 });
    await collection.createIndex({ 'request.path': 1 });
    await collection.createIndex({ 'auth.user_id': 1 });
    await collection.createIndex({ 'response.response_time_ms': -1 });

    // TTL Index
    if (config.expiry?.enabled && config.expiry.strategy === 'ttl-index' && config.expiry.ttlDays) {
      const expireAfterSeconds = config.expiry.ttlDays * 24 * 60 * 60;
      try {
        await collection.createIndex(
          { timestamp: 1 },
          { expireAfterSeconds, name: 'api_lens_ttl_index' }
        );
      } catch (e) {
        // If it already exists with different options, we might need to drop and recreate, 
        // but for now we just warn.
      }
    }
  } catch (err) {
    console.error(`[api-lens] Failed to create indexes on ${collection.collectionName}:`, err);
  }
}

/**
 * Ensures indexes exist on ALL partitioned collections.
 * Useful after changing partition rules or adding new indexes.
 */
export async function ensureAllIndexes(config: ApiLensConfig): Promise<void> {
  if (!isConnected()) return;
  const db = getDb();
  if (!db) return;

  const collections = await db.listCollections({ name: /^api_logs_/ }).toArray();
  for (const collInfo of collections) {
    const collection = db.collection<LogDocument>(collInfo.name);
    await setupCollectionIndexes(collection, config);
  }
}
