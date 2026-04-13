import { Collection, Db, Document } from 'mongodb';
import { getDb, isConnected } from './mongo';
import { ApiLensConfig, LogDocument } from '../config/defaults';

// Cache to store shard numbers for collections
const shardCache: Record<string, number> = {};
let lastShardCheck = 0;
const SHARD_CHECK_INTERVAL = 30000; // 30 seconds

// Simple string hashing for shard distribution
function getHashCode(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash |= 0; // Convert to 32bit integer
  }
  return Math.abs(hash);
}

function getFieldValue(doc: LogDocument | Record<string, unknown>, fieldPath: string): unknown {
  if (!doc || !fieldPath) return undefined;
  const parts = fieldPath.split('.');
  let val: any = doc;
  for (const part of parts) {
    if (val && typeof val === 'object') val = (val as Record<string, unknown>)[part];
    else { val = undefined; break; }
  }
  return val;
}

export async function getCollectionName(date: Date = new Date(), config?: ApiLensConfig, logDoc?: LogDocument): Promise<string> {
  const strategy = config?.partition?.strategy || 'monthly';
  let baseName = '';

  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');

  if (strategy === 'custom-field' && config?.partition?.customField && logDoc) {
    const val = getFieldValue(logDoc, config.partition.customField);
    if (val && typeof val === 'string') {
      const sanitized = val.toLowerCase().replace(/[^a-z0-9]/g, '_');
      baseName = `api_logs_field_${sanitized}`;
    } else {
      baseName = `api_logs_field_default`;
    }
  } else if (strategy === 'sharded' && config?.partition?.shardField && logDoc) {
    const val = getFieldValue(logDoc, config.partition.shardField);
    const datePart = config.partition.strategy === 'daily' ? `${year}_${month}_${day}` : `${year}_${month}`;
    const basePrefix = `api_logs_${datePart}`;

    if (val === undefined || val === null) {
      baseName = `${basePrefix}_default`;
    } else {
      const valStr = String(val).toLowerCase();
      
      // Range-based check
      if (config.partition.shardRanges && config.partition.shardRanges.length > 0) {
        const firstChar = valStr[0];
        let foundRange = false;
        for (const range of config.partition.shardRanges) {
          if (firstChar >= range.start.toLowerCase() && firstChar <= range.end.toLowerCase()) {
            baseName = `${basePrefix}_range_${range.label}`;
            foundRange = true;
            break;
          }
        }
        if (!foundRange) baseName = `${basePrefix}_range_other`;
      } 
      // Hash-based check
      else if (config.partition.shardCount && config.partition.shardCount > 0) {
        const bucket = (getHashCode(valStr) % config.partition.shardCount) + 1;
        baseName = `${basePrefix}_s${bucket}`;
      } else {
        baseName = basePrefix;
      }
    }
  } else {
    if (strategy === 'daily') {
      baseName = `api_logs_${year}_${month}_${day}`;
    } else {
      baseName = `api_logs_${year}_${month}`;
    }
  }

  // Handle sharding (size-based auto-splitting)
  const maxDocs = config?.partition?.maxDocsPerPartition;
  if (!maxDocs || !isConnected()) return baseName;

  const now = Date.now();
  if (shardCache[baseName] === undefined || (now - lastShardCheck > SHARD_CHECK_INTERVAL)) {
    const db = getDb();
    if (db) {
      // Find the highest shard number existing for this baseName
      const existing = await db.listCollections({ name: new RegExp(`^${baseName}(_s[0-9]+)?$`) }).toArray();
      let highestShard = 0;
      for (const col of existing) {
        if (col.name.includes('_s')) {
          const s = parseInt(col.name.split('_s').pop() || '0', 10);
          if (s > highestShard) highestShard = s;
        }
      }

      // Check count of the highest shard
      const currentCollName = highestShard > 0 ? `${baseName}_s${highestShard}` : baseName;
      const count = await db.collection(currentCollName).estimatedDocumentCount();
      
      if (count >= maxDocs) {
        shardCache[baseName] = highestShard + 1;
        // Pre-emptively create indexes on the new shard
        const { setupCollectionIndexes } = await import('./indexes');
        await setupCollectionIndexes(db.collection(`${baseName}_s${highestShard + 1}`), config);
      } else {
        shardCache[baseName] = highestShard;
      }
      lastShardCheck = now;
    }
  }

  const shard = shardCache[baseName];
  return shard > 0 ? `${baseName}_s${shard}` : baseName;
}

/**
 * Re-partitions existing data based on the current configuration.
 */
export async function repartitionData(config: ApiLensConfig): Promise<{ moved: number; errors: number }> {
  if (!isConnected()) return { moved: 0, errors: 0 };
  const db = getDb();
  if (!db) return { moved: 0, errors: 0 };

  const collectionsRaw = await db.listCollections({ name: /^api_logs_/ }).toArray();
  const collectionNames = collectionsRaw.map(c => c.name);
  
  let movedCount = 0;
  let errorCount = 0;

  for (const sourceCollName of collectionNames) {
    const sourceColl = db.collection<LogDocument>(sourceCollName);
    const cursor = sourceColl.find({});
    
    const batchSize = 500;
    let batch: { doc: LogDocument; targetCollName: string }[] = [];

    while (await cursor.hasNext()) {
      const doc = await cursor.next();
      if (!doc) continue;

      const date = doc.timestamp ? new Date(doc.timestamp) : new Date();
      // During repartition, we temporarily bypass shard checks to prevent recursion 
      // or we handle sharding differently. For simplicity, we use the strategy name.
      const targetCollName = await getCollectionName(date, config, doc);

      if (targetCollName !== sourceCollName) {
        batch.push({ doc, targetCollName });
      }

      if (batch.length >= batchSize) {
        const result = await processMoveBatch(db, sourceColl, batch);
        movedCount += result.moved;
        errorCount += result.errors;
        batch = [];
      }
    }

    if (batch.length > 0) {
      const result = await processMoveBatch(db, sourceColl, batch);
      movedCount += result.moved;
      errorCount += result.errors;
    }
  }

  if (movedCount > 0) {
    const { ensureAllIndexes } = await import('./indexes');
    await ensureAllIndexes(config);
  }

  return { moved: movedCount, errors: errorCount };
}

async function processMoveBatch(db: Db, sourceColl: Collection<LogDocument>, batch: { doc: LogDocument, targetCollName: string }[]): Promise<{ moved: number; errors: number }> {
  let moved = 0;
  let errors = 0;

  const byTarget: Record<string, LogDocument[]> = {};
  for (const item of batch) {
    if (!byTarget[item.targetCollName]) byTarget[item.targetCollName] = [];
    byTarget[item.targetCollName].push(item.doc);
  }

  for (const [targetCollName, docs] of Object.entries(byTarget)) {
    try {
      const targetColl = db.collection<LogDocument>(targetCollName);
      await targetColl.insertMany(docs as any, { ordered: false });
      
      const idsToDelete = docs.map(d => d._id);
      await sourceColl.deleteMany({ _id: { $in: idsToDelete } } as any);
      
      moved += docs.length;
    } catch (e) {
      console.error(`[api-lens] Error moving batch to ${targetCollName}:`, e);
      errors += docs.length;
    }
  }

  return { moved, errors };
}

// Cache for collections that have already had indexes ensured in this session
const indexedCollections = new Set<string>();

export async function getCollection(date: Date = new Date(), config?: ApiLensConfig, logDoc?: LogDocument): Promise<Collection<LogDocument> | null> {
  if (!isConnected()) {
    return null;
  }
  const db = getDb();
  if (!db) return null;
  
  const name = await getCollectionName(date, config, logDoc);
  const collection = db.collection<LogDocument>(name);

  // Ensure indexes on new collections lazily
  if (!indexedCollections.has(name) && config) {
    const { setupCollectionIndexes } = await import('./indexes');
    setupCollectionIndexes(collection, config).catch(e => {
      if (config.debug) console.error(`[api-lens] Background index setup failed for ${name}:`, e);
    });
    indexedCollections.add(name);
  }

  return collection;
}

