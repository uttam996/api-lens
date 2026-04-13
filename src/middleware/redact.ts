export function redactFields(obj: unknown, sensitiveFields: string[]): unknown {
  if (typeof obj !== 'object' || obj === null) {
    return obj;
  }

  if (Array.isArray(obj)) {
    return obj.map(item => redactFields(item, sensitiveFields));
  }

  const redactedObj: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
    if (sensitiveFields.some(field => key.toLowerCase().includes(field.toLowerCase()))) {
      redactedObj[key] = '[REDACTED]';
    } else {
      redactedObj[key] = typeof value === 'object' ? redactFields(value, sensitiveFields) : value;
    }
  }

  return redactedObj;
}

export function truncateBody(body: unknown, maxBytes: number): unknown {
  if (body === undefined || body === null) return body;

  let strBody: string;
  try {
    strBody = typeof body === 'string' ? body : JSON.stringify(body);
  } catch {
    return '[Unserializable Body]';
  }

  const byteLength = Buffer.byteLength(strBody, 'utf8');
  if (byteLength > maxBytes) {
    return `[Truncated: Exceeded ${maxBytes} bytes]`;
  }

  return body; // return original (or parsed) if within limit
}
