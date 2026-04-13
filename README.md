# API Lens 🔍

**Enterprise-grade API observability suite with a Built-in Control Center.**

API Lens is a high-performance monitoring middleware for Node.js (Hono, Express, Koa, Fastify). It provides a professional, Platinum-grade dashboard to visualize real-time traffic, analyze performance benchmarks (Rabbit vs. Turtle queries), and manage ingestion pipelines at scale.

[![npm version](https://img.shields.io/npm/v/api-lens.svg)](https://www.npmjs.com/package/api-lens)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)

---

## ✨ Features

- 💎 **Platinum UI**: Ultra-clean "Platinum Light" dashboard with glassmorphic elements and high-density Data Grids.
- 🏎️ **Ingestion Control**: Switch between High-Performance Batching and real-time Immediate Mode via the Control Center.
- 🗄️ **Smart Partitioning**: Automated MongoDB collection partitioning (Daily, Monthly, or Field-based) for lightning-fast historical queries.
- 📊 **Performance Forensics**: Instantly identify your fastest and slowest endpoints with dedicated benchmark monitoring.
- 🔐 **Security Suite**: Enterprise redaction logic for sensitive headers/bodies and secure dashboard authentication.
- 🚀 **Universal Compatibility**: First-class support for Hono, Express, Koa, and Fastify.

---

## 🚀 Quick Start

### 1. Installation

```bash
npm install api-lens
```

### 2. Integration (Express Example)

```javascript
const { createApiLens } = require('api-lens');
const express = require('express');

async function start() {
  const app = express();
  
  // Initialize with optimized defaults
  const lens = await createApiLens({
    mongoUri: "mongodb://localhost:27017/my_logs",
    serviceName: "api-gateway"
  });

  // Mount Integrated Router (Middleware + Dashboard)
  app.use(lens.express());
  
  app.listen(3000);
}
```

---

## ⚙️ Advanced Control Center

Manage your infrastructure directly from the UI without restarting your process.

### Ingestion Pipeline
Control how logs are persisted to MongoDB to balance between performance and real-time visibility.
- **Batching Mode**: Buffers logs in memory or Redis. Flushes based on `batchSize` or `flushIntervalMs`.
- **Immediate Mode**: Bypasses all buffers for real-time debugging.

### Scalable Partitioning
Keep your database healthy as your traffic grows.
```javascript
partition: {
  strategy: 'daily' // 'daily', 'monthly', or 'custom-field'
}
```

### Data Re-partitioning
Changing your partitioning strategy mid-project? API Lens handles the migration for you.
- **UI Control**: Trigger migration from the **Control Center > Storage Migration**.
- **Programmatic API**:
  ```javascript
  const { repartitionData } = require('api-lens');
  await repartitionData(config); // Migrates existing logs to new collections
  ```
- **Smarter Queries**: Query logic automatically fetches from both new and old partitions, ensuring no data is lost during transitions.

---

## 🛠️ Configuration API

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `mongoUri` | `string` | **Required** | MongoDB connection string. |
| `serviceName` | `string` | `'api-lens-service'` | Identifier for the service. |
| `queue.enabled` | `boolean` | `true` | Enable batching (recommended for prod). |
| `queue.batchSize`| `number` | `100` | Logs per bulk write. |
| `partition.strategy`| `string` | `'monthly'` | Storage strategy: `daily`\|`monthly`\|`custom-field`. |
| `sensitiveFields` | `string[]` | `[...]` | List of keys to redact automatically. |
| `dashboard.path` | `string` | `'/api-lens'` | Endpoint for the UI Suite. |

---

## 🔐 Enterprise Redaction

API Lens automatically scans and redacts sensitive data from both request and response bodies/headers. Default fields include `password`, `token`, `authorization`, `secret`, and `key`.

---

## 📄 License

MIT © 2026 API Lens Observer. Built for high-scale Node.js applications.
