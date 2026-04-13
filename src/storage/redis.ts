import Redis from 'ioredis';
import { ApiLensConfig, LogDocument } from '../config/defaults';
import { getCollection, getCollectionName } from './partition';

let redis: Redis | null = null;
let flushTimer: NodeJS.Timeout | null = null;
const QUEUE_KEY = 'log_queue';

export function getRedisInstance(): Redis | null {
  return redis;
}

export async function connectRedis(config: ApiLensConfig): Promise<void> {
  if (!config.redis?.enabled) return;

  try {
    redis = new Redis({
      host: config.redis.host || 'localhost',
      port: config.redis.port || 6379,
      password: config.redis.password,
      keyPrefix: config.redis.keyPrefix || 'api-lens:',
      retryStrategy: (times) => {
        const delay = Math.min(times * 50, 2000);
        return delay;
      },
    });

    redis.on('error', (err) => {
      if (config.debug) {
        console.error('[api-lens] Redis error:', err);
      }
    });

    redis.on('connect', () => {
      if (config.debug) {
        console.log('[api-lens] Successfully connected to Redis');
      }
    });

    // Start background flush timer
    startFlushTimer(config);
  } catch (error) {
    if (config.debug) {
      console.error('[api-lens] Failed to initialize Redis:', error);
    }
  }
}

function startFlushTimer(config: ApiLensConfig) {
  if (flushTimer) clearInterval(flushTimer);
  
  const interval = config.redis?.flushIntervalMs || 5000;
  flushTimer = setInterval(() => {
    flushBatch(config);
  }, interval);
}

export async function pushToRedis(logDoc: LogDocument, config: ApiLensConfig): Promise<boolean> {
  if (!redis || redis.status !== 'ready') {
    if (config.debug) {
      console.warn(`[api-lens] Redis is not ready (status: ${redis?.status || 'null'}). Skipping queue.`);
    }
    return false;
  }

  try {
    await redis.rpush(QUEUE_KEY, JSON.stringify(logDoc));
    
    // Check if we should flush based on size
    const length = await redis.llen(QUEUE_KEY);
    if (length >= (config.redis?.batchSize || 100)) {
      flushBatch(config);
    }
    return true;
  } catch (error) {
    if (config.debug || config.consoleLog) {
      console.error('[api-lens] Error pushing to Redis:', error);
    }
    return false;
  }
}

let isFlushing = false;

export async function flushBatch(config: ApiLensConfig): Promise<void> {
  if (!redis || redis.status !== 'ready' || isFlushing) return;

  isFlushing = true;
  try {
    const batchSize = config.redis?.batchSize || 100;
    const rawLogs = await redis.lrange(QUEUE_KEY, 0, batchSize - 1);
    
    if (rawLogs.length === 0) {
      isFlushing = false;
      return;
    }

    if (config.debug) {
      console.log(`[api-lens] [Redis] Flushing ${rawLogs.length} logs to MongoDB...`);
    }

    const logs: LogDocument[] = rawLogs.map(l => {
      const parsed = JSON.parse(l);
      if (parsed.timestamp) parsed.timestamp = new Date(parsed.timestamp);
      return parsed;
    });

    const logsByCollection: Record<string, LogDocument[]> = {};
    for (const log of logs) {
      const date = new Date(log.timestamp);
      const name = await getCollectionName(date, config, log);
      if (!logsByCollection[name]) logsByCollection[name] = [];
      logsByCollection[name].push(log);
    }

    const flushPromises = Object.entries(logsByCollection).map(async ([collName, collLogs]) => {
      const firstLogDate = new Date(collLogs[0].timestamp);
      const collection = await getCollection(firstLogDate, config, collLogs[0]);
      if (collection) {
        await collection.insertMany(collLogs as any, { ordered: false });
      }
    });

    await Promise.all(flushPromises);
    await redis.ltrim(QUEUE_KEY, rawLogs.length, -1);
  } catch (error) {
    if (config.debug || config.consoleLog) {
      console.error('[api-lens] [Redis] Error flushing batch:', error);
    }
  } finally {
    isFlushing = false;
  }
}

export async function closeRedis(): Promise<void> {
  if (flushTimer) {
    clearInterval(flushTimer);
    flushTimer = null;
  }
  if (redis) {
    await redis.quit();
    redis = null;
  }
}
