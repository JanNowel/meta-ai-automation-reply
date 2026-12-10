import { getDatabase } from '../config/firebase.js';
import { generateId } from '../utils/crypto.js';
import type { LogDocument, LogLevel } from '../models/types.js';

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordHash',
  'apiKey',
  'token',
  'authorization',
  'secret',
  'jwtSecret',
  'privateKey'
]);

function redactObject(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(redactObject);
  }
  if (value && typeof value === 'object') {
    const output: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.has(key) || /key|secret|token|password/i.test(key)) {
        output[key] = '[REDACTED]';
      } else {
        output[key] = redactObject(val);
      }
    }
    return output;
  }
  return value;
}

export async function writeLog(
  level: LogLevel,
  category: string,
  message: string,
  context?: Record<string, unknown>,
  correlationId?: string
): Promise<LogDocument> {
  const entry: LogDocument = {
    id: generateId('log'),
    level,
    category,
    message,
    correlationId,
    context: context ? (redactObject(context) as Record<string, unknown>) : undefined,
    createdAt: new Date().toISOString()
  };

  const payload = JSON.stringify({
    ts: entry.createdAt,
    level: entry.level,
    category: entry.category,
    message: entry.message,
    correlationId: entry.correlationId,
    context: entry.context
  });

  if (level === 'error' || level === 'security') {
    console.error(payload);
  } else if (process.env.NODE_ENV !== 'test') {
    console.log(payload);
  }

  try {
    const db = getDatabase();
    if (db.isConnected()) {
      await db.setDoc('logs', entry.id, entry);
    }
  } catch {
    return entry;
  }

  return entry;
}

export const logger = {
  info: (category: string, message: string, context?: Record<string, unknown>, correlationId?: string) =>
    writeLog('info', category, message, context, correlationId),
  warn: (category: string, message: string, context?: Record<string, unknown>, correlationId?: string) =>
    writeLog('warn', category, message, context, correlationId),
  error: (category: string, message: string, context?: Record<string, unknown>, correlationId?: string) =>
    writeLog('error', category, message, context, correlationId),
  security: (category: string, message: string, context?: Record<string, unknown>, correlationId?: string) =>
    writeLog('security', category, message, context, correlationId)
};
