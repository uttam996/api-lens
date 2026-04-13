import { IncomingMessage, ServerResponse } from 'http';
import { ApiLensConfig } from '../config/defaults';
import { saveLogToDb, StandardLog } from '../core/logger';
import { parse } from 'url';

export function createUniversalHandler(config: ApiLensConfig) {
  return function universalHandler(req: IncomingMessage & { query?: unknown; body?: unknown; payload?: unknown; ip?: string; user?: { id?: string } }, res: ServerResponse & { locals?: { error?: { stack?: string } } }, next?: () => void) {
    if (config.enabled === false) {
      return next?.();
    }
    const dashboardPath = config.dashboard?.path || '/api-lens';
    const parsedUrl = parse(req.url || '', true);
    const path = parsedUrl.pathname || '';

    // Self-exclusion
    if (path.startsWith(dashboardPath)) {
      return next?.();
    }

    if (config.excludePaths?.includes(path)) {
      return next?.();
    }

    if (config.excludeMethods?.includes(req.method || '')) {
      return next?.();
    }

    const startTime = process.hrtime();
    const timestamp = new Date();

    // Intercept response body (universal method for res.write/res.end)
    const chunks: Buffer[] = [];
    let currentSize = 0;
    const maxBodySize = config.maxBodySize || 100000;
    const originalWrite = res.write;
    const originalEnd = res.end;

    res.write = function (chunk: any, encoding?: any, callback?: any) {
      if (chunk && currentSize < maxBodySize) {
        const buf = Buffer.from(chunk);
        chunks.push(buf);
        currentSize += buf.length;
      }
      return (originalWrite as Function).apply(res, arguments);
    };

    res.end = function (chunk?: any, encoding?: any, callback?: any) {
      if (chunk && currentSize < maxBodySize) {
        const buf = Buffer.from(chunk);
        chunks.push(buf);
        currentSize += buf.length;
      }
      
      const responseBodyBuffer = Buffer.concat(chunks);
      let responseBody: unknown;
      try {
        const str = responseBodyBuffer.toString('utf8');
        responseBody = JSON.parse(str);
      } catch (e) {
        responseBody = responseBodyBuffer.toString('utf8');
      }

      setImmediate(() => {
        const diff = process.hrtime(startTime);
        const responseTimeMs = Math.round((diff[0] * 1e9 + diff[1]) / 1e6);

        if (config.consoleLog || config.debug) {
          const statusColor = res.statusCode >= 500 ? '\x1b[31m' : res.statusCode >= 400 ? '\x1b[33m' : '\x1b[32m';
          console.log(`[api-lens] ${req.method} ${path} ${statusColor}${res.statusCode}\x1b[0m - ${responseTimeMs}ms`);
        }

        // Standardized extraction
        const log: StandardLog = {
          timestamp,
          request: {
            method: req.method || 'UNKNOWN',
            path,
            url: req.url || '',
            query: req.query || parsedUrl.query || {},
            headers: req.headers || {},
            body: req.body || req.payload || null,
            ip: req.ip || req.socket?.remoteAddress || req.connection?.remoteAddress,
            userAgent: req.headers?.['user-agent'] as string,
          },
          response: {
            status_code: res.statusCode,
            responseTimeMs,
            headers: typeof res.getHeaders === 'function' ? res.getHeaders() : {},
            body: responseBody,
          },
          auth: {
            user_id: config.userResolver ? config.userResolver(req as any) : (req.user?.id || null),
            api_key: config.apiKeyResolver ? config.apiKeyResolver(req as any) : (req.headers ? req.headers['x-api-key'] as string | null : null),
          }
        };

        if (res.statusCode >= 400) {
          log.error = {
            message: res.statusMessage || null,
            stack: res.locals?.error?.stack || null,
          };
        }

        if (config.debug) {
          console.log(`[api-lens] Triggering saveLogToDb for ${path}`);
        }
        saveLogToDb(log, config);
      });

      return (originalEnd as Function).apply(res, arguments);
    };

    next?.();
  };
}
