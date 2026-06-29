import { getQuery, getSystemDb } from '../db/dbInit.js';
import { APP_VERSION } from './config.js';

async function checkDatabase() {
  const db = getSystemDb();
  try {
    await getQuery(db, 'SELECT 1 AS ok');
    return 'ok';
  } catch {
    return 'unavailable';
  } finally {
    db.close();
  }
}

function checkAi() {
  return process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY ? 'configured' : 'not_configured';
}

function checkEmail() {
  return process.env.SMTP_HOST && (process.env.SMTP_USERNAME || process.env.SMTP_USER) && (process.env.SMTP_PASSWORD || process.env.SMTP_PASS)
    ? 'configured'
    : 'not_configured';
}

export async function getHealthPayload(status: 'ok' | 'ready' | 'live' = 'ok') {
  return {
    success: true,
    status,
    version: APP_VERSION,
    database: await checkDatabase(),
    ai: checkAi(),
    email: checkEmail(),
    timestamp: new Date().toISOString()
  };
}

