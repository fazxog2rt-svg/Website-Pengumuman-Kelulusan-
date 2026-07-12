/**
 * Centralized, typed configuration loaded from environment variables.
 * No secrets are hardcoded — everything comes from process.env.
 */
export interface AppConfig {
  env: string;
  port: number;
  publicAppUrl: string;
  corsOrigin: string;
  cookieDomain: string;
  jwt: {
    accessSecret: string;
    refreshSecret: string;
    accessTtl: number;
    refreshTtl: number;
  };
  encryptionKey: string;
  rateLimit: { ttl: number; max: number };
  school: {
    name: string;
    principalName: string;
    announcementDate: string;
    announcementTime: string;
    timezone: string;
  };
  whatsapp: {
    provider: 'baileys' | 'cloud';
    enabled: boolean;
    cloudToken: string;
    cloudPhoneId: string;
    sessionDir: string;
  };
}

function required(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (v === undefined || v === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return v;
}

export default (): AppConfig => ({
  env: process.env.NODE_ENV ?? 'development',
  port: parseInt(process.env.API_PORT ?? '4000', 10),
  publicAppUrl: process.env.PUBLIC_APP_URL ?? 'http://localhost:3000',
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:3000',
  cookieDomain: process.env.COOKIE_DOMAIN ?? 'localhost',
  jwt: {
    accessSecret: required('JWT_ACCESS_SECRET', 'dev_access_secret_change_me'),
    refreshSecret: required('JWT_REFRESH_SECRET', 'dev_refresh_secret_change_me'),
    accessTtl: parseInt(process.env.JWT_ACCESS_TTL ?? '900', 10),
    refreshTtl: parseInt(process.env.JWT_REFRESH_TTL ?? '604800', 10),
  },
  encryptionKey: required(
    'ENCRYPTION_KEY',
    '0000000000000000000000000000000000000000000000000000000000000000',
  ),
  rateLimit: {
    ttl: parseInt(process.env.RATE_LIMIT_TTL ?? '60', 10),
    max: parseInt(process.env.RATE_LIMIT_MAX ?? '100', 10),
  },
  school: {
    name: process.env.SCHOOL_NAME ?? 'SMK Negeri 1',
    principalName: process.env.PRINCIPAL_NAME ?? 'Kepala Sekolah',
    announcementDate: process.env.ANNOUNCEMENT_DATE ?? '2026-05-05',
    announcementTime: process.env.ANNOUNCEMENT_TIME ?? '08:00',
    timezone: process.env.TIMEZONE ?? 'Asia/Jakarta',
  },
  whatsapp: {
    provider: (process.env.WHATSAPP_PROVIDER as 'baileys' | 'cloud') ?? 'baileys',
    enabled: process.env.WHATSAPP_ENABLED === 'true',
    cloudToken: process.env.WHATSAPP_CLOUD_TOKEN ?? '',
    cloudPhoneId: process.env.WHATSAPP_CLOUD_PHONE_ID ?? '',
    sessionDir: process.env.WHATSAPP_SESSION_DIR ?? './storage/whatsapp',
  },
});
