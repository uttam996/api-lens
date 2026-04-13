import { describe, it, expect, vi, beforeEach } from 'vitest';
import express from 'express';
import { Hono } from 'hono';
import { createApiLens } from '../src/index';

// Mock dependencies
vi.mock('../src/storage/mongo', () => ({
  connectMongo: vi.fn(),
  getDb: vi.fn(),
  isConnected: vi.fn(() => true),
  closeMongo: vi.fn(),
}));

vi.mock('../src/storage/redis', () => ({
  connectRedis: vi.fn(),
  closeRedis: vi.fn(),
  pushToRedis: vi.fn(),
}));

vi.mock('../src/storage/indexes', () => ({
  createIndexes: vi.fn(),
}));

vi.mock('../src/core/logger', () => ({
  saveLogToDb: vi.fn(),
  getQueueStatus: vi.fn(() => ({ memoryQueueSize: 0, redisQueueSize: 0 })),
}));

describe('Framework Support', () => {
  const mongoUri = 'mongodb://localhost:27017/test';

  it('should support Express middleware', async () => {
    const apiLens = await createApiLens({ mongoUri });
    const app = express();
    app.use(apiLens.express());
    app.get('/test', (req, res) => res.json({ ok: true }));

    // Mock request/response for direct handler testing if needed, 
    // or use supertest in a real integration test.
    expect(apiLens.express).toBeDefined();
    expect(typeof apiLens.express()).toBe('function');
  });

  it('should support Hono middleware', async () => {
    const apiLens = await createApiLens({ mongoUri, dashboard: { enabled: true } });
    const app = new Hono();
    
    app.use('*', apiLens.hono());
    app.get('/test', (c) => c.json({ ok: true }));

    const res = await app.request('/test');
    expect(res.status).toBe(200);

    // Test dashboard endpoint in Hono
    const configRes = await app.request('/api-lens/api/config');
    expect(configRes.status).toBe(200);
    const configData = await configRes.json();
    expect(configData).toHaveProperty('serviceName');
  });
});
