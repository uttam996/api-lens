import { uuidv7 } from 'uuidv7';
import { ApiLensConfig, LogDocument } from '../config/defaults';
import { redactFields, truncateBody } from '../middleware/redact';
import { getCollection, getCollectionName } from '../storage/partition';
import { pushToRedis } from '../storage/redis';
import { monitorLog } from './alerts';

// In-memory queue state
let memoryQueue: LogDocument[] = [];
let memoryFlushTimer: NodeJS.Timeout | null = null;
let isFlushingMemory = false;

export async function getQueueStatus(config: ApiLensConfig) {
  let redisQueueSize = 0;
  if (config.redis?.enabled) {
    const { getRedisInstance } = await import('../storage/redis');
    const redis = getRedisInstance();
    if (redis && redis.status === 'ready') {
      try {
        redisQueueSize = await redis.llen('log_queue');
      } catch (e) {}
    }
  }

  return {
    memoryQueueSize: memoryQueue.length,
    redisQueueSize,
  };
}

export async function forceFlushMemoryQueue(config: ApiLensConfig) {
  if (config.debug) console.log(`[API Lens] Manual flush requested.`);
  return flushMemoryQueue(config);
}

async function flushMemoryQueue(config: ApiLensConfig) {
  if (memoryQueue.length === 0) return;
  if (isFlushingMemory) {
    if (config.debug) console.log(`[API Lens] Flush in progress, skipping.`);
    return;
  }
  
  isFlushingMemory = true;
  const batch = [...memoryQueue];
  memoryQueue = []; 

  try {
    if (config.debug) console.log(`[API Lens] Flushing batch of ${batch.length} logs...`);
    
    const logsByCollection: Record<string, LogDocument[]> = {};
    const collectionPromises: Promise<string>[] = [];

    for (const log of batch) {
      const date = new Date(log.timestamp);
      collectionPromises.push(getCollectionName(date, config, log));
    }

    const collectionNames = await Promise.all(collectionPromises);
    
    for (let i = 0; i < batch.length; i++) {
      const name = collectionNames[i];
      if (!logsByCollection[name]) logsByCollection[name] = [];
      logsByCollection[name].push(batch[i]);
    }

    const flushPromises = Object.entries(logsByCollection).map(async ([collName, collLogs]) => {
      const firstLogDate = new Date(collLogs[0].timestamp);
      const collection = await getCollection(firstLogDate, config, collLogs[0]);
      if (collection) {
        await collection.insertMany(collLogs as any, { ordered: false });
        if (config.debug || config.consoleLog) {
          console.log(`\x1b[32m[API Lens] Successfully flushed ${collLogs.length} logs to ${collName}\x1b[0m`);
        }
      } else if (config.debug) {
        console.warn(`[API Lens] Connection lost during flush to ${collName}.`);
      }
    });

    await Promise.all(flushPromises);
  } catch (error) {
    console.error(`[API Lens] Flush failed:`, error);
    // Recover batch: put them back at the head, but respect maxQueueSize
    const maxQueueSize = config.queue?.maxQueueSize || 5000;
    const availableSpace = maxQueueSize - memoryQueue.length;
    if (availableSpace > 0) {
      const toRecover = batch.slice(0, availableSpace);
      memoryQueue = [...toRecover, ...memoryQueue];
    }
  } finally {
    isFlushingMemory = false;
  }
}

function startMemoryFlushTimer(config: ApiLensConfig) {
  if (memoryFlushTimer) return;
  const interval = config.queue?.flushIntervalMs || 5000;
  memoryFlushTimer = setInterval(() => flushMemoryQueue(config), interval);
  // Ensure we don't hold the Node process open just for this timer
  memoryFlushTimer.unref();
}

export interface StandardLog {
  request: {
    method: string;
    path: string;
    url: string;
    query: Record<string, unknown> | unknown;
    headers?: Record<string, unknown> | unknown;
    body?: unknown;
    ip?: string;
    userAgent?: string;
  };
  response: {
    status_code: number;
    responseTimeMs: number;
    headers?: Record<string, unknown> | unknown;
    body?: unknown;
  };
  auth: {
    user_id: string | null;
    api_key: string | null;
  };
  error?: {
    message: string | null;
    stack: string | null;
  };
  timestamp: Date;
}

export async function saveLogToDb(log: StandardLog, config: ApiLensConfig) {
  const logDoc: LogDocument = {
    _id: uuidv7(),
    service: config.serviceName,
    environment: config.environment,
    timestamp: log.timestamp,
    request: {
      method: log.request.method,
      path: log.request.path,
      url: log.request.url,
      query: (log.request.query as Record<string, any>) || {},
    },
    response: {
      status_code: log.response.status_code,
      response_time_ms: log.response.responseTimeMs,
    },
    auth: log.auth,
  };

  // Redaction and Truncation logic applied centrally
  if (config.capture?.requestHeaders && log.request.headers) {
    logDoc.request.headers = redactFields(log.request.headers, config.sensitiveFields || []) as Record<string, string | string[] | undefined>;
  }
  if (config.capture?.requestBody && log.request.body) {
    logDoc.request.body = truncateBody(
      redactFields(log.request.body, config.sensitiveFields || []),
      config.maxBodySize || 100000
    );
  }
  if (config.capture?.ip) logDoc.request.ip = log.request.ip;
  if (config.capture?.userAgent) logDoc.request.user_agent = log.request.userAgent;

  if (config.capture?.responseHeaders && log.response.headers) {
    logDoc.response.headers = redactFields(log.response.headers, config.sensitiveFields || []) as Record<string, string | string[] | undefined>;
  }
  if (config.capture?.responseBody && log.response.body) {
    logDoc.response.body = truncateBody(
      redactFields(log.response.body, config.sensitiveFields || []),
      config.maxBodySize || 100000
    );
  }

  if (log.error) {
    logDoc.error = log.error;
  }

  // Monitor for alerts/triggers
  monitorLog(logDoc, config).catch(e => console.error(`[API Lens] Alert monitor error:`, e));

  let saved = false;

  // 1. Try Redis first if enabled
  if (config.redis?.enabled) {
    const success = await pushToRedis(logDoc, config);
    if (success) {
      saved = true;
      if (config.debug) console.log(`[API Lens] Log buffered in Redis.`);
    } else if (config.debug) {
      console.warn(`[API Lens] Redis failed, falling back to local queue.`);
    }
  }

  // 2. Fallback to Memory Queue or Immediate Save
  if (!saved) {
    const queueEnabled = config.queue?.enabled !== false;
    
    if (queueEnabled) {
      startMemoryFlushTimer(config);
      
      const maxQueueSize = config.queue?.maxQueueSize || 5000;
      if (memoryQueue.length >= maxQueueSize) {
        if (config.debug || config.consoleLog) {
          console.warn(`[API Lens] Memory queue full (${memoryQueue.length}/${maxQueueSize}). Dropping log.`);
        }
        return;
      }
      
      memoryQueue.push(logDoc);
      
      const batchSize = config.queue?.batchSize || 100;
      if (memoryQueue.length >= batchSize) {
        if (config.debug) console.log(`[API Lens] Batch size reached (${memoryQueue.length}). Auto-flushing...`);
        flushMemoryQueue(config).catch(e => console.error(`[API Lens] Auto-flush error:`, e));
      } else if (config.debug) {
        console.log(`[API Lens] Log buffered locally (${memoryQueue.length}/${batchSize}).`);
      }
    } else {
      // 3. Immediate Save
      try {
        const collection = await getCollection(log.timestamp, config, logDoc);
        if (collection) {
          await collection.insertOne(logDoc);
          if (config.debug || config.consoleLog) {
            console.log(`[API Lens] Log saved immediately: ${log.request.method} ${log.request.path} [${log.response.status_code}]`);
          }
        }
      } catch (error) {
        console.error(`[API Lens] Immediate save failed:`, error);
      }
    }
  }
}
