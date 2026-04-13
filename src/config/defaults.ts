import { Request } from 'express';

export interface ApiLensCaptureConfig {
  requestBody?: boolean;
  responseBody?: boolean;
  requestHeaders?: boolean;
  responseHeaders?: boolean;
  userAgent?: boolean;
  ip?: boolean;
  userId?: boolean;
}

export interface ApiLensExpiryConfig {
  enabled?: boolean;
  ttlDays?: number;
  strategy?: 'ttl-index' | 'manual';
}

export interface ApiLensDashboardConfig {
  enabled?: boolean;
  path?: string;
  port?: number;
  refreshIntervalMs?: number;
  auth?: {
    enabled?: boolean;
    username?: string;
    password?: string;
  };
}

export interface ApiLensRedisConfig {
  enabled?: boolean;
  host?: string;
  port?: number;
  password?: string;
  keyPrefix?: string;
  batchSize?: number;
  flushIntervalMs?: number;
}

export interface ApiLensPartitionConfig {
  strategy?: 'monthly' | 'daily' | 'custom-field' | 'sharded';
  customField?: string; // e.g., 'service', 'request.method'
  maxDocsPerPartition?: number; // Optional: split partitions if they exceed this limit
  shardField?: string; // Field to use for sharding (e.g., 'userId', 'apiKey')
  shardCount?: number; // For hash-based sharding (e.g., 10)
  shardRanges?: { label: string; start: string; end: string }[]; // For range-based sharding (e.g., [{label: 'a-c', start: 'a', end: 'c'}])
}

export interface ApiLensQueueConfig {
  enabled?: boolean;
  batchSize?: number;
  flushIntervalMs?: number;
  maxQueueSize?: number;
}

export interface ApiLensAlertsConfig {
  enabled?: boolean;
  errorRate?: {
    threshold: number; // e.g., 0.1 for 10%
    windowMs: number;  // timeframe in ms, e.g., 60000 for 1 minute
    minRequests?: number; // minimum requests in window to trigger
    coolDownMs?: number; // optional cooldown after trigger
  };
  responseTime?: {
    thresholdMs: number; // e.g., 500ms
    windowMs: number;    // timeframe in ms
    minRequests?: number;
    coolDownMs?: number;
  };
  webhookUrl?: string; // URL to send POST request on trigger
  discordWebhookUrl?: string; // Dedicated Discord webhook support
  services?: string[]; // Optional: only trigger alerts for these services
  patterns?: {
    statusCodes?: number[];
    errorMessageRegex?: string;
    pathRegex?: string;
    name?: string;
  }[];
  onTrigger?: (reason: string, context: any) => void | Promise<void>;
}

export interface LogDocument {
  _id?: any; // MongoDB ID can be any, but usually ObjectId or string
  timestamp: Date;
  request: {
    method: string;
    path: string;
    url: string;
    headers?: Record<string, string | string[] | undefined>;
    body?: any;
    query?: Record<string, any>;
    ip?: string;
    user_agent?: string;
  };
  response: {
    status_code: number;
    headers?: Record<string, string | string[] | undefined>;
    body?: any;
    response_time_ms: number;
  };
  auth?: {
    user_id?: string | null;
    api_key?: string | null;
  };
  service?: string;
  environment?: string;
  error?: {
    message: string | null;
    stack?: string | null;
  };
  [key: string]: any; // Allow for custom fields during sharding/indexing
}

export interface ApiLensConfig {
  mongoUri: string;
  enabled?: boolean;
  redis?: ApiLensRedisConfig;
  queue?: ApiLensQueueConfig;
  partition?: ApiLensPartitionConfig;
  capture?: ApiLensCaptureConfig;
  alerts?: ApiLensAlertsConfig;
  // Shorthand options
  captureBody?: boolean; 
  captureHeaders?: boolean;
  captureIp?: boolean;
  userResolver?: (req: Request) => string | null;
  apiKeyResolver?: (req: Request) => string | null;
  excludePaths?: string[];
  excludeMethods?: string[];
  sensitiveFields?: string[];
  maxBodySize?: number;
  expiry?: ApiLensExpiryConfig;
  dashboard?: ApiLensDashboardConfig;
  serviceName?: string;
  environment?: string;
  debug?: boolean;
  consoleLog?: boolean;
}

export const defaultConfig: Omit<ApiLensConfig, 'mongoUri'> = {
  enabled: true,
  capture: {
    requestBody: true,
    responseBody: true,
    requestHeaders: true,
    responseHeaders: true,
    userAgent: true,
    ip: true,
    userId: true,
  },
  userResolver: (req: Request) => (req as any).user?.id ?? null,
  apiKeyResolver: (req: Request) => (req.headers ? req.headers['x-api-key'] as string : null),
  excludePaths: ['/health', '/metrics'],
  excludeMethods: [],
  sensitiveFields: ['password', 'token', 'authorization', 'secret', 'key'],
  maxBodySize: 100000, // 100KB default
  partition: {
    strategy: 'monthly',
  },
  queue: {
    enabled: true,
    batchSize: 100,
    flushIntervalMs: 5000,
    maxQueueSize: 5000,
  },
  expiry: {
    enabled: true,
    ttlDays: 30,
    strategy: 'ttl-index',
  },
  dashboard: {
    enabled: true,
    path: '/api-lens',
    refreshIntervalMs: 30000,
    auth: {
      enabled: false,
    },
  },
  alerts: {
    enabled: false,
  },
  redis: {
    enabled: false,
    host: 'localhost',
    port: 6379,
    keyPrefix: 'api-lens:',
    batchSize: 100,
    flushIntervalMs: 5000,
  },
  serviceName: 'api-lens-service',
  environment: process.env.NODE_ENV || 'development',
  debug: false,
  consoleLog: true,
};

export function mergeConfig(userConfig: Partial<ApiLensConfig> & { mongoUri: string }): ApiLensConfig {
  const merged = {
    ...defaultConfig,
    ...userConfig,
    capture: { ...defaultConfig.capture, ...userConfig.capture },
    expiry: { ...defaultConfig.expiry, ...userConfig.expiry },
    partition: { ...defaultConfig.partition, ...userConfig.partition },
    queue: { ...defaultConfig.queue, ...userConfig.queue },
    dashboard: {
      ...defaultConfig.dashboard,
      ...userConfig.dashboard,
      auth: { ...defaultConfig.dashboard?.auth, ...userConfig.dashboard?.auth },
    },
    alerts: { ...defaultConfig.alerts, ...userConfig.alerts },
    redis: { ...defaultConfig.redis, ...userConfig.redis },
  } as ApiLensConfig;

  // Handle shorthand options
  if (userConfig.captureBody !== undefined) {
    merged.capture!.requestBody = userConfig.captureBody;
    merged.capture!.responseBody = userConfig.captureBody;
  }
  if (userConfig.captureHeaders !== undefined) {
    merged.capture!.requestHeaders = userConfig.captureHeaders;
    merged.capture!.responseHeaders = userConfig.captureHeaders;
  }
  if (userConfig.captureIp !== undefined) {
    merged.capture!.ip = userConfig.captureIp;
  }

  return merged;
}
