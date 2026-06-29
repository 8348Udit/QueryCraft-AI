import fs from 'fs';
import path from 'path';

const logsDir = path.resolve(process.env.LOG_DIR || './logs');

function ensureLogsDir() {
  if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir, { recursive: true });
  }
}

function serialize(details?: unknown) {
  if (!details) return '';
  if (details instanceof Error) return ` ${details.stack || details.message}`;
  if (typeof details === 'string') return ` ${details}`;
  return ` ${JSON.stringify(details)}`;
}

export function log(channel: 'application' | 'database' | 'email' | 'authentication' | 'errors' | 'approval-requests', message: string, details?: unknown) {
  ensureLogsDir();
  const line = `${new Date().toISOString()} ${message}${serialize(details)}\n`;
  fs.appendFileSync(path.join(logsDir, `${channel}.log`), line, 'utf-8');
}

export function logInfo(message: string, details?: unknown) {
  log('application', message, details);
  console.info(message, details || '');
}

export function logError(message: string, details?: unknown) {
  log('errors', message, details);
  console.error(message, details || '');
}

