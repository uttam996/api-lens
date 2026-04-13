import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import { IncomingMessage, ServerResponse } from 'http';
import { ApiLensConfig, mergeConfig } from './config/defaults';
import { connectMongo, closeMongo } from './storage/mongo';
import { connectRedis, closeRedis } from './storage/redis';
import { createIndexes } from './storage/indexes';
import { createUniversalHandler } from './middleware/universal';
import { createDashboardRouter } from './dashboard/server';
import { attachGlobalApiLens } from './core/global';
import { purgeOldLogs } from './storage/expiry';
import { repartitionData } from './storage/partition';
import { queryLogs, getLogStats } from './storage/query';
import { saveLogToDb, StandardLog } from './core/logger';

// Universal factory (Middleware approach)
export async function createApiLens(userConfig: Partial<ApiLensConfig> & { mongoUri: string }) {
  const config = mergeConfig(userConfig);

  await connectMongo(config);
  await connectRedis(config);
  await createIndexes(config);

  const universal = createUniversalHandler(config);

  if (config.dashboard?.enabled) {
    const dashboardPath = config.dashboard.path || '/api-lens';
    console.log(`[api-lens] Dashboard mounted at ${dashboardPath}`);
  }

  return {
    handler: universal,
    express: () => {
      const router = Router();
      router.use(universal);
      if (config.dashboard?.enabled) {
        const dashboardPath = config.dashboard.path || '/api-lens';
        router.use(dashboardPath, createDashboardRouter(config));
      }
      return router;
    },
    koa: () => {
      return async (ctx: { req: IncomingMessage; res: ServerResponse }, next: () => Promise<void>) => {
        await universal(ctx.req, ctx.res, next);
      };
    },
    fastify: () => {
      return (fastify: { addHook: (event: string, handler: Function) => void }, opts: unknown, done: () => void) => {
        fastify.addHook('onRequest', (request: { raw: IncomingMessage }, reply: { raw: ServerResponse }, next: () => void) => {
          universal(request.raw, reply.raw, next);
        });
        done();
      };
    },
    // Helper for Hono (Universal runtime)
    hono: () => {
      return async (c: any, next: () => Promise<void>) => {
        const dashboardPath = config.dashboard?.path || '/api-lens';
        const url = new URL(c.req.url);
        const pathName = url.pathname;

        // Redirect /api-lens to /api-lens/ so relative paths for assets work
        if (pathName === dashboardPath && !c.req.url.endsWith('/')) {
          return c.redirect(c.req.url + '/');
        }

        // Handle Dashboard
        if (config.dashboard?.enabled && (pathName === dashboardPath || pathName.startsWith(dashboardPath + '/'))) {
          // Dashboard logic remains unchanged...
          if (config.dashboard.auth?.enabled) {
            const { username, password } = config.dashboard.auth;
            const authHeader = c.req.header('authorization') || '';
            const b64auth = authHeader.split(' ')[1] || '';
            const [login, pwd] = Buffer.from(b64auth, 'base64').toString().split(':');

            if (!login || !pwd || login !== username || pwd !== password) {
              return c.text('Authentication required.', 401);
            }
          }

          const apiPath = pathName.slice(dashboardPath.length);
          if (apiPath === '/api/logs' && c.req.method === 'GET') {
            const result = await queryLogs(c.req.query());
            return c.json(result);
          }
          if (apiPath === '/api/stats' && c.req.method === 'GET') {
            const stats: any = await getLogStats(c.req.query());
            
            const { getQueueStatus } = await import('./core/logger');
            const qStatus = await getQueueStatus(config);
            stats.system = {
              queueSize: qStatus.memoryQueueSize,
              redisQueueSize: qStatus.redisQueueSize,
              partitionStrategy: config.partition?.strategy || 'monthly',
              batchSize: config.queue?.batchSize || 100,
              flushIntervalMs: config.queue?.flushIntervalMs || 5000,
              redisEnabled: !!config.redis?.enabled,
            };
            return c.json(stats);
          }
          if (apiPath === '/api/flush' && c.req.method === 'POST') {
            const { forceFlushMemoryQueue } = await import('./core/logger');
            const { flushBatch } = await import('./storage/redis');
            await forceFlushMemoryQueue(config);
            if (config.redis?.enabled) await flushBatch(config);
            return c.json({ success: true });
          }
          if (apiPath === '/api/logs' && c.req.method === 'DELETE') {
            const days = parseInt(c.req.query('days') || '30', 10);
            const result = await purgeOldLogs(days);
            return c.json(result);
          }
          if (apiPath === '/api/repartition' && c.req.method === 'POST') {
            const result = await repartitionData(config);
            return c.json({ success: true, ...result });
          }
          if (apiPath === '/api/alerts' && c.req.method === 'GET') {
            const { getDynamicAlerts } = await import('./storage/alerts');
            const alerts = await getDynamicAlerts();
            return c.json(alerts);
          }
          if (apiPath === '/api/alerts' && c.req.method === 'POST') {
            const { saveDynamicAlert } = await import('./storage/alerts');
            const body = await c.req.json();
            const id = await saveDynamicAlert(body);
            return c.json({ success: true, id });
          }
          if (apiPath.startsWith('/api/alerts/') && c.req.method === 'DELETE') {
            const { deleteDynamicAlert } = await import('./storage/alerts');
            const id = apiPath.split('/').pop()!;
            await deleteDynamicAlert(id);
            return c.json({ success: true });
          }
          if (apiPath === '/api/config' && c.req.method === 'GET') {
            return c.json({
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
          }
          if (apiPath === '/api/config' && c.req.method === 'POST') {
            const newConfig = await c.req.json();

            if (newConfig.enabled !== undefined) {
              config.enabled = !!newConfig.enabled;
            }

            if (newConfig.queue && config.queue) {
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
                connectRedis(config).catch(() => {});
              } else if (!config.redis.enabled && wasEnabled) {
                closeRedis().catch(() => {});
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
            return c.json({ success: true, config });
          }

          const uiPath = path.join(__dirname, 'ui');
          let filePath = apiPath === '' || apiPath === '/' ? 'index.html' : apiPath.slice(1);
          let fullPath = path.join(uiPath, filePath);

          if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
            fullPath = path.join(uiPath, 'index.html');
          }

          if (fs.existsSync(fullPath)) {
            const content = fs.readFileSync(fullPath);
            const ext = path.extname(fullPath);
            const contentType = {
              '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css',
              '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
            }[ext] || 'text/plain';
            return c.body(content, 200, { 'Content-Type': contentType });
          }
        }

        // Try to find raw Node.js objects (optimistic for Node environments)
        const nodeReq = c.env?.incoming || (c.req.raw as any).raw || (c.env as any)?.node?.req || (c.env as any)?.node?.res || (c.req.raw instanceof IncomingMessage ? c.req.raw : null);
        const nodeRes = c.env?.outgoing || (c.res?.raw as any)?.raw || (c.env as any)?.node?.res || (c.res?.raw instanceof ServerResponse ? c.res.raw : null);

        if (nodeReq && nodeRes) {
          // Node.js Path (using universal middleware)
          if (!nodeReq.body && c.req.header('content-type')?.includes('application/json')) {
            try {
              const body = await c.req.raw.clone().json().catch(() => null);
              if (body) nodeReq.body = body;
            } catch (e) {}
          }
          await new Promise<void>((resolve) => {
            universal(nodeReq as IncomingMessage, nodeRes as ServerResponse, async () => {
              try { await next(); } finally { resolve(); }
            });
          });
        } else {
          // Native Hono / Fetch API Path (No raw Node objects found)
          const startTime = process.hrtime();
          const timestamp = new Date();
          
          let requestBody: any = null;
          if (c.req.header('content-type')?.includes('application/json')) {
            try {
              requestBody = await c.req.raw.clone().json().catch(() => null);
            } catch (e) {}
          }

          await next();

          const diff = process.hrtime(startTime);
          const responseTimeMs = Math.round((diff[0] * 1e9 + diff[1]) / 1e6);

          let responseBody: any = null;
          const contentLength = Number(c.res.headers.get('content-length') || 0);
          const maxBodySize = config.maxBodySize || 100000;

          if (!contentLength || contentLength < maxBodySize) {
            try {
              const clonedRes = c.res.clone();
              const contentType = clonedRes.headers.get('content-type');
              if (contentType?.includes('application/json')) {
                responseBody = await clonedRes.json().catch(() => null);
              } else {
                responseBody = await clonedRes.text().catch(() => null);
                try { responseBody = JSON.parse(responseBody); } catch (e) {}
              }
            } catch (e) {}
          } else {
            responseBody = `[Truncated: Exceeded ${maxBodySize} bytes]`;
          }

          const log: StandardLog = {
            timestamp,
            request: {
              method: c.req.method,
              path: pathName,
              url: c.req.url,
              query: c.req.query(),
              headers: c.req.header(),
              body: requestBody,
              ip: c.req.header('x-forwarded-for') || c.req.header('x-real-ip') || '',
              userAgent: c.req.header('user-agent'),
            },
            response: {
              status_code: c.res.status,
              responseTimeMs,
              headers: Object.fromEntries(c.res.headers.entries()),
              body: responseBody,
            },
            auth: {
              user_id: config.userResolver ? config.userResolver(c as any) : (c.get?.('user')?.id || null),
              api_key: config.apiKeyResolver ? config.apiKeyResolver(c as any) : (c.req.header('x-api-key') || null),
            }
          };

          if (c.res.status >= 400) {
            log.error = {
              message: c.res.statusText || 'Error',
              stack: (c as any).error?.stack || null,
            };
          }

          saveLogToDb(log, config);
        }
      };
    }
  };
}

export { 
  attachGlobalApiLens,
  purgeOldLogs, 
  repartitionData,
  queryLogs, 
  getLogStats, 
  closeMongo,
  closeRedis,
  createUniversalHandler
};

export type { ApiLensConfig };
