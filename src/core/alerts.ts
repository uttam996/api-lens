import { ApiLensConfig, ApiLensAlertsConfig, LogDocument } from '../config/defaults';
import { getDynamicAlerts } from '../storage/alerts';

interface LogSummary {
  timestamp: number;
  isError: boolean;
  responseTimeMs: number;
}

// Map to store recent logs per alert config (static or dynamic)
const alertWindows = new Map<string, LogSummary[]>();
// Running stats to avoid O(N) calculations on every log
const windowStats = new Map<string, { errorCount: number, totalResponseTime: number }>();
// Map to store last alert timestamp per alert config
const lastAlertTimestamps = new Map<string, number>();

let cachedDynamicAlerts: (ApiLensAlertsConfig & { _id: string })[] = [];
let lastCacheUpdate = 0;
const CACHE_TTL = 30000; // 30 seconds

export async function refreshAlertsCache() {
  try {
    cachedDynamicAlerts = await getDynamicAlerts() as any;
    lastCacheUpdate = Date.now();
  } catch (e) {
    console.error('[API Lens] Failed to refresh dynamic alerts cache:', e);
  }
}

async function getCachedAlerts() {
  const now = Date.now();
  if (now - lastCacheUpdate > CACHE_TTL) {
    await refreshAlertsCache();
  }
  return cachedDynamicAlerts;
}

export async function triggerAlert(reason: string, context: any, config: ApiLensConfig, alertConfig: ApiLensAlertsConfig) {
  const { onTrigger, webhookUrl, discordWebhookUrl } = alertConfig;

  // 1. Call custom handler (from static config usually)
  if (onTrigger) {
    try {
      await onTrigger(reason, context);
    } catch (e) {
      console.error(`[API Lens] onTrigger handler error:`, e);
    }
  }

  // 2. Call Webhook if configured
  if (webhookUrl) {
    try {
      const payload = {
        alert: reason,
        service: config.serviceName,
        environment: config.environment,
        timestamp: new Date().toISOString(),
        details: context
      };
      
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      
      if (!res.ok) {
        console.warn(`[API Lens] Webhook ${webhookUrl} returned status ${res.status}`);
      }
    } catch (e) {
      console.error(`[API Lens] Webhook trigger error:`, e);
    }
  }

  // 3. Call Discord if configured
  if (discordWebhookUrl) {
    try {
      const isErrorRate = reason === 'ERROR_RATE_THRESHOLD_EXCEEDED';
      const isResponseTime = reason === 'RESPONSE_TIME_THRESHOLD_EXCEEDED';
      const color = isErrorRate ? 0xFF0000 : (isResponseTime ? 0xFFFF00 : 0xFFAA00); // Red for error rate, Yellow for response time, Orange for patterns
      
      const fields = [
        { name: 'Service', value: `\`${config.serviceName || 'Unknown'}\``, inline: true },
        { name: 'Environment', value: `\`${config.environment || 'N/A'}\``, inline: true },
        { name: 'Time', value: new Date().toLocaleTimeString(), inline: true }
      ];

      if (isErrorRate) {
        fields.push(
          { name: 'Error Rate', value: `${(context.errorRate * 100).toFixed(1)}%`, inline: true },
          { name: 'Threshold', value: `${(context.threshold * 100).toFixed(1)}%`, inline: true },
          { name: 'Window', value: `${context.windowMs / 1000}s`, inline: true }
        );
      } else if (isResponseTime) {
        fields.push(
          { name: 'Avg Response Time', value: `${context.avgResponseTime.toFixed(0)}ms`, inline: true },
          { name: 'Threshold', value: `${context.thresholdMs}ms`, inline: true },
          { name: 'Window', value: `${context.windowMs / 1000}s`, inline: true }
        );
      } else {
        fields.push(
          { name: 'Pattern', value: context.patternName, inline: true },
          { name: 'Path', value: context.log?.request?.path || 'N/A', inline: false }
        );
      }

      const payload = {
        username: 'API Lens Watcher',
        embeds: [{
          title: `🚨 ${reason.replace(/_/g, ' ')}`,
          color,
          fields,
          footer: { text: 'API Lens Real-time Monitoring' },
          timestamp: new Date().toISOString()
        }]
      };

      await fetch(discordWebhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
    } catch (e) {
      console.error(`[API Lens] Discord webhook error:`, e);
    }
  }
}

async function evaluateAlert(alert: ApiLensAlertsConfig, logDoc: LogDocument, config: ApiLensConfig, alertId: string) {
  if (alert.enabled === false) return;

  // Filter by service if provided
  if (alert.services && alert.services.length > 0) {
    if (logDoc.service && !alert.services.includes(logDoc.service)) {
      return;
    }
  }

  const now = Date.now();
  const isError = logDoc.response.status_code >= 400;
  const responseTimeMs = logDoc.response.response_time_ms || 0;

  // 1. Evaluate error rate
  if (alert.errorRate) {
    const { windowMs, threshold, minRequests, coolDownMs } = alert.errorRate;
    const errId = `${alertId}_error`;
    
    if (!alertWindows.has(errId)) {
      alertWindows.set(errId, []);
      windowStats.set(errId, { errorCount: 0, totalResponseTime: 0 });
    }
    const window = alertWindows.get(errId)!;
    const stats = windowStats.get(errId)!;

    window.push({ timestamp: now, isError, responseTimeMs });
    if (isError) stats.errorCount++;

    while (window.length > 0 && window[0].timestamp < now - windowMs) {
      const old = window.shift()!;
      if (old.isError) stats.errorCount--;
    }

    if (window.length >= (minRequests || 1)) {
      const errorRate = stats.errorCount / window.length;
      if (errorRate >= threshold) {
        const lastAlert = lastAlertTimestamps.get(errId) || 0;
        if (!coolDownMs || now - lastAlert > coolDownMs) {
          lastAlertTimestamps.set(errId, now);
          await triggerAlert('ERROR_RATE_THRESHOLD_EXCEEDED', {
            alertId,
            errorRate,
            threshold,
            windowMs,
            requestCount: window.length,
            errorCount: stats.errorCount
          }, config, alert);
        }
      }
    }
  }

  // 2. Evaluate response time
  if (alert.responseTime) {
    const { windowMs, thresholdMs, minRequests, coolDownMs } = alert.responseTime;
    const resId = `${alertId}_latency`;

    if (!alertWindows.has(resId)) {
      alertWindows.set(resId, []);
      windowStats.set(resId, { errorCount: 0, totalResponseTime: 0 });
    }
    const window = alertWindows.get(resId)!;
    const stats = windowStats.get(resId)!;

    window.push({ timestamp: now, isError, responseTimeMs });
    stats.totalResponseTime += responseTimeMs;

    while (window.length > 0 && window[0].timestamp < now - windowMs) {
      const old = window.shift()!;
      stats.totalResponseTime -= old.responseTimeMs;
    }

    if (window.length >= (minRequests || 1)) {
      const avgResponseTime = stats.totalResponseTime / window.length;
      if (avgResponseTime >= thresholdMs) {
        const lastAlert = lastAlertTimestamps.get(resId) || 0;
        if (!coolDownMs || now - lastAlert > coolDownMs) {
          lastAlertTimestamps.set(resId, now);
          await triggerAlert('RESPONSE_TIME_THRESHOLD_EXCEEDED', {
            alertId,
            avgResponseTime,
            thresholdMs,
            windowMs,
            requestCount: window.length
          }, config, alert);
        }
      }
    }
  }

  // 3. Check for pattern matches
  if (alert.patterns) {
    for (const pattern of alert.patterns) {
      let matched = false;
      const reasons: string[] = [];

      if (pattern.statusCodes && pattern.statusCodes.includes(logDoc.response.status_code)) {
        matched = true;
        reasons.push(`Status code ${logDoc.response.status_code} matched`);
      }

      if (pattern.errorMessageRegex && logDoc.error?.message) {
        try {
          const regex = new RegExp(pattern.errorMessageRegex, 'i');
          if (regex.test(logDoc.error.message)) {
            matched = true;
            reasons.push(`Error message matched regex: ${pattern.errorMessageRegex}`);
          }
        } catch (e) {}
      }

      if (pattern.pathRegex && logDoc.request.path) {
        try {
          const regex = new RegExp(pattern.pathRegex, 'i');
          if (regex.test(logDoc.request.path)) {
            matched = true;
            reasons.push(`Path matched regex: ${pattern.pathRegex}`);
          }
        } catch (e) {}
      }

      if (matched) {
        await triggerAlert('PATTERN_MATCHED', {
          alertId,
          patternName: pattern.name || 'Unnamed Pattern',
          reasons,
          log: logDoc
        }, config, alert);
      }
    }
  }
}

export async function monitorLog(logDoc: LogDocument, config: ApiLensConfig) {
  // 1. Evaluate Static Alerts from Config
  if (config.alerts?.enabled) {
    await evaluateAlert(config.alerts, logDoc, config, 'static_main');
  }

  // 2. Evaluate Dynamic Alerts from Cache
  try {
    const alerts = await getCachedAlerts();
    for (const alert of alerts) {
      await evaluateAlert(alert, logDoc, config, `dynamic_${alert._id}`);
    }
  } catch (error) {
    if (config.debug) console.error(`[API Lens] Error evaluating dynamic alerts:`, error);
  }
}
