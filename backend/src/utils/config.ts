import dotenv from 'dotenv';

dotenv.config();

export const APP_VERSION = process.env.npm_package_version || '1.0.0';
export const NODE_ENV = process.env.NODE_ENV || 'development';
export const IS_PRODUCTION = NODE_ENV === 'production';
export const PORT = Number(process.env.PORT || 5000);

const DEFAULT_DEV_FRONTEND = 'http://localhost:5173';

export function getAllowedOrigins(): string[] {
  const configured = [
    process.env.FRONTEND_URL,
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined,
    !IS_PRODUCTION ? DEFAULT_DEV_FRONTEND : undefined
  ];

  return configured.filter((origin): origin is string => Boolean(origin));
}

export function getRequiredSecret(name: string, fallback?: string): string {
  const value = process.env[name];
  if (value) return value;
  if (!IS_PRODUCTION && fallback) return fallback;
  throw new Error(`${name} must be configured in ${NODE_ENV} environment.`);
}

export function getPublicBackendUrl(): string {
  return process.env.BACKEND_URL || `http://localhost:${PORT}`;
}

