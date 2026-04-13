import express, { Request, Response } from 'express';
import path from 'path';
import { ApiLensConfig } from '../config/defaults';
import { queryLogs, getLogStats } from '../storage/query';
import { purgeOldLogs } from '../storage/expiry';
import { getQueueStatus } from '../core/logger';
import { getDynamicAlerts, saveDynamicAlert, deleteDynamicAlert } from '../storage/alerts';
import { repartitionData } from '../storage/partition';
import { connectRedis } from '../storage/redis';

export function createDashboardRouter(config: ApiLensConfig): express.Router {
  const router = express.Router();
  router.use(express.json());

  // Basic auth middleware if enabled
  if (config.dashboard?.auth?.enabled) {
    const { username, password } = config.dashboard.auth;
    router.use((req, res, next) => {
      const b64auth = (req.headers.authorization || '').split(' ')[1] || '';
      const [login, pwd] = Buffer.from(b64auth, 'base64').toString().split(':');

      if (login && pwd && login === username && pwd === password) {
        return next();
      }

      res.status(401).send('Authentication required.');
    });
  }

  // API Endpoints
  router.get('/api/logs', async (req: Request, res: Response) => {
    try {
      const result = await queryLogs(req.query as Record<string, string | undefined>);
      res.json(result);
    } catch (e: unknown) {
      res.status(500).json({ error: (e as Error).message });
    }
  });

  router.get('/api/stats', async (req: Request, res: Response) => {
    try {
      const from = req.query.from ? new Date(req.query.from as string) : undefined;
      const to = req.query.to ? new Date(req.query.to as string) : undefined;
      const stats: any = await getLogStats(from, to);
      
      const qStatus = await getQueueStatus(config);

      // Inject system status
      stats.system = {
        queueSize: qStatus.memoryQueueSize,
        redisQueueSize: qStatus.redisQueueSize,
        partitionStrategy: config.partition?.strategy || 'monthly',
        batchSize: config.queue?.batchSize || 100,
        flushIntervalMs: config.queue?.flushIntervalMs || 5000,
        redisEnabled: !!config.redis?.enabled,
      };
      
      res.json(stats);
    } catch (e: unknown) {
      res.status(500).json({ error: (e as Error).message });
    }
  });

  router.post('/api/flush', async (req, res) => {
    try {
      const { forceFlushMemoryQueue } = await import('../core/logger');
      const { flushBatch } = await import('../storage/redis');
      
      await forceFlushMemoryQueue(config);
      if (config.redis?.enabled) {
        await flushBatch(config);
      }
      
      res.json({ success: true, message: 'Flush triggered successfully' });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  router.delete('/api/logs', async (req: Request, res: Response) => {
    try {
      const days = parseInt(req.query.days as string || '30', 10);
      const result = await purgeOldLogs(days);
      res.json(result);
    } catch (e: unknown) {
      res.status(500).json({ error: (e as Error).message });
    }
  });

  router.post('/api/repartition', async (req: Request, res: Response) => {
    try {
      const result = await repartitionData(config);
      res.json({ success: true, ...result });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // Dynamic Alerts API
  router.get('/api/alerts', async (req: Request, res: Response) => {
    try {
      const alerts = await getDynamicAlerts();
      res.json(alerts);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  router.post('/api/alerts', async (req: Request, res: Response) => {
    try {
      const id = await saveDynamicAlert(req.body);
      const { refreshAlertsCache } = await import('../core/alerts');
      await refreshAlertsCache();
      res.json({ success: true, id });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  router.post('/api/alerts/test', async (req: Request, res: Response) => {
    try {
      const { triggerAlert } = await import('../core/alerts');
      const alertConfig = req.body;
      
      await triggerAlert('TEST_ALERT_TRIGGERED', {
        message: 'This is a test alert from API Lens UI',
        triggeredBy: 'Manual UI Test',
        errorRate: 0.15,
        threshold: 0.1,
        avgResponseTime: 750,
        thresholdMs: 500,
        windowMs: 60000,
        requestCount: 100
      }, config, alertConfig);

      res.json({ success: true, message: 'Test alert sent successfully' });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  router.delete('/api/alerts/:id', async (req: Request, res: Response) => {
    try {
      await deleteDynamicAlert(req.params.id);
      res.json({ success: true });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  router.get('/api/config', (req, res) => {
    res.json({
      enabled: config.enabled !== false,
      refreshIntervalMs: config.dashboard?.refreshIntervalMs || 30000,
      serviceName: config.serviceName,
      environment: config.environment,
      redis: config.redis,
      queue: config.queue,
      partition: config.partition,
      capture: config.capture,
      excludePaths: config.excludePaths,
      excludeMethods: config.excludeMethods,
      sensitiveFields: config.sensitiveFields,
      maxBodySize: config.maxBodySize,
      expiry: config.expiry,
    });
  });

  router.post('/api/config', (req, res) => {
    const newConfig = req.body;

    if (newConfig.enabled !== undefined) {
      config.enabled = !!newConfig.enabled;
    }
    
    // Update runtime config (selective fields)
    if (newConfig.queue) {
      if (!config.queue) config.queue = {};
      config.queue.batchSize = Number(newConfig.queue.batchSize) || config.queue.batchSize;
      config.queue.flushIntervalMs = Number(newConfig.queue.flushIntervalMs) || config.queue.flushIntervalMs;
      if (newConfig.queue.enabled !== undefined) config.queue.enabled = !!newConfig.queue.enabled;
    }
    
    if (newConfig.redis) {
      const wasEnabled = !!config.redis?.enabled;
      if (!config.redis) config.redis = { enabled: false };
      config.redis.batchSize = Number(newConfig.redis.batchSize) || config.redis.batchSize;
      config.redis.flushIntervalMs = Number(newConfig.redis.flushIntervalMs) || config.redis.flushIntervalMs;
      if (newConfig.redis.enabled !== undefined) config.redis.enabled = !!newConfig.redis.enabled;

      if (config.redis.enabled && !wasEnabled) {
        connectRedis(config).catch(e => console.error('[api-lens] Runtime Redis connection failed:', e));
      } else if (!config.redis.enabled && wasEnabled) {
        import('../storage/redis').then(m => m.closeRedis());
      }
    }

    if (newConfig.capture) {
      if (!config.capture) config.capture = {};
      Object.assign(config.capture, newConfig.capture);
    }

    if (Array.isArray(newConfig.excludePaths)) config.excludePaths = newConfig.excludePaths;
    if (Array.isArray(newConfig.excludeMethods)) config.excludeMethods = newConfig.excludeMethods;
    if (Array.isArray(newConfig.sensitiveFields)) config.sensitiveFields = newConfig.sensitiveFields;
    if (newConfig.maxBodySize !== undefined) config.maxBodySize = Number(newConfig.maxBodySize);

    if (newConfig.expiry) {
      if (!config.expiry) config.expiry = {};
      if (newConfig.expiry.enabled !== undefined) config.expiry.enabled = !!newConfig.expiry.enabled;
      if (newConfig.expiry.ttlDays !== undefined) config.expiry.ttlDays = Number(newConfig.expiry.ttlDays);
      if (newConfig.expiry.strategy) config.expiry.strategy = newConfig.expiry.strategy;
    }

    if (newConfig.serviceName) config.serviceName = newConfig.serviceName;
    if (newConfig.environment) config.environment = newConfig.environment;

    res.json({ success: true, config });
  });

  // Serve Dashboard UI
  // Note: tsup builds to dist/, so from dist/index.js, the UI is at dist/ui/
  const uiPath = path.join(__dirname, 'ui');
  router.use(express.static(uiPath));

  // Fallback for SPA router
  router.get('*', (req, res) => {
    res.sendFile(path.join(uiPath, 'index.html'));
  });

  return router;
}
