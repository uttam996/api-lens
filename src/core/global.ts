import http from 'http';
import { ApiLensConfig, mergeConfig } from '../config/defaults';
import { connectMongo } from '../storage/mongo';
import { createIndexes } from '../storage/indexes';
import { createUniversalHandler } from '../middleware/universal';
import { createDashboardRouter } from '../dashboard/server';
import express from 'express';

let isAttached = false;

export async function attachGlobalApiLens(userConfig: Partial<ApiLensConfig> & { mongoUri: string }) {
  if (isAttached) return;

  const config = mergeConfig(userConfig);
  
  // Connect to DB and ensure indexes
  await connectMongo(config);
  await createIndexes(config);

  const universal = createUniversalHandler(config);
  
  // Dashboard internal app
  const dashboardApp = express();
  const dashboardPath = config.dashboard?.path || '/api-lens';

  if (config.dashboard?.enabled) {
    dashboardApp.use(dashboardPath, createDashboardRouter(config));
    
    // Start standalone server if port is provided
    if (config.dashboard.port) {
      dashboardApp.listen(config.dashboard.port, () => {
        console.log(`[api-lens] Dashboard standalone server running at http://localhost:${config.dashboard?.port}${dashboardPath}`);
      });
    }
  }

  // Patch http.Server.prototype.emit
  const originalEmit = http.Server.prototype.emit;

  http.Server.prototype.emit = function (event: string | symbol, ...args: unknown[]) {
    if (event === 'request') {
      const req = args[0] as http.IncomingMessage;
      const res = args[1] as http.ServerResponse;
      const url = req.url || '';
      
      // 1. Dashboard Hijacking
      if (url.startsWith(dashboardPath)) {
        dashboardApp(req as express.Request, res as express.Response);
        return true; // Indicate we've handled the event
      }

      // 2. Logging Instrumentation
      // We wrap the request in our universal handler
      universal(req, res, () => {});
    }

    return originalEmit.apply(this, arguments as any);
  };

  isAttached = true;
  console.log(`[api-lens] Global instrumentation attached at ${dashboardPath}. Monitoring all HTTP traffic.`);
}
