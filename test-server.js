const express = require('express');
const { createApiLens } = require('./dist/index.js');

const app = express();
app.use(express.json());

async function start() {
  try {
    // 1. Initialize API Lens with Advanced Features
    const apiLens = await createApiLens({
      mongoUri: "mongodb://localhost:27017/api_lens_test",
      serviceName: "platinum-edge-service",
      environment: "staging",
      
      partition: { strategy: 'daily' },
      queue: {
        enabled: true,
        batchSize: 50,
        flushIntervalMs: 3000
      },

      dashboard: {
        enabled: true,
        path: "/api-lens",
        auth: { enabled: false }
      },
      
      debug: true,
      sensitiveFields: ["password", "token", "apiKey"]
    });

    // 2. Mount the middleware
    app.use(apiLens.express());

    // 3. Test Routes
    app.get('/api/v1/health', (req, res) => res.json({ status: "healthy", version: "1.0.4" }));
    app.get('/api/v1/fast', (req, res) => res.json({ message: "Rabbit response!", speed: "lightning" }));
    app.get('/api/v1/slow', async (req, res) => {
      const delay = Math.floor(Math.random() * 2000) + 500;
      await new Promise(resolve => setTimeout(resolve, delay));
      res.json({ message: "Turtle response...", latency: `${delay}ms` });
    });
    app.post('/api/v1/secure', (req, res) => res.status(201).json({ status: "processed" }));
    app.get('/api/v1/error', (req, res) => res.status(503).json({ error: "Service Unavailable" }));

    // 4. Initialization
    const PORT = 5001;
    const server = app.listen(PORT, () => {
      console.log(`\n\x1b[36m%s\x1b[0m`, `  💎 API Lens Platinum Suite Ready`);
      console.log(`\x1b[90m%s\x1b[0m`, `  --------------------------------------------------`);
      console.log(`  🚀 Server:    http://localhost:${PORT}`);
      console.log(`  📊 Dashboard: http://localhost:${PORT}/api-lens`);
      console.log(`  📡 Pipeline:  Batching Enabled (size: 50, t: 3s)`);
      console.log(`\x1b[90m%s\x1b[0m`, `  --------------------------------------------------`);
      console.log(`\n  Hit endpoints to generate traffic:`);
      console.log(`  - GET  http://localhost:${PORT}/api/v1/fast`);
      console.log(`  - GET  http://localhost:${PORT}/api/v1/slow`);
      console.log(`  - POST http://localhost:${PORT}/api/v1/secure`);
      console.log(`  - GET  http://localhost:${PORT}/api/v1/error`);
    });

  } catch (error) {
    console.error("Critical Failure:", error);
  }
}

start();
