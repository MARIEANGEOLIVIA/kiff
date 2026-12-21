import { z } from 'zod';

/**
 * Environment variables, validated once at startup (see .env.example).
 * A missing or malformed required value stops the app with a clear message.
 */
const bool = z
  .enum(['true', 'false', '1', '0', ''])
  .optional()
  .transform((v) => v === 'true' || v === '1');

const optionalString = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() ? v.trim() : undefined));

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),

  /** URL of the React front (CORS, email links, redirects). Several: comma-separated. */
  FRONT_URL: z.string().default('http://localhost:5173'),
  /**
   * Public URL of this API, used in email links. On Render, defaults to the service's own URL
   * (RENDER_EXTERNAL_URL) followed by /api/v1.
   */
  API_URL: z.string().default(process.env.RENDER_EXTERNAL_URL ? `${process.env.RENDER_EXTERNAL_URL.replace(/\/$/, '')}/api/v1` : 'http://localhost:3000/api/v1'),

  /**
   * Neon (postgresql://...) or a local PGlite database: "pglite:./.data/pglite"
   * (folder) or "pglite:memory" (in-memory, tests).
   */
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  /** Neon's direct (non-pooled) connection, used only to run migrations when set. */
  DATABASE_URL_UNPOOLED: optionalString,
  /** Apply pending migrations at startup. */
  MIGRATE_ON_START: bool.default(true),

  /** HS256 secret for access tokens: at least 32 bytes (openssl rand -base64 48). */
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  ACCESS_TOKEN_TTL: z.string().default('15m'),
  REFRESH_TOKEN_DAYS: z.coerce.number().int().positive().default(30),
  COOKIE_SECURE: bool,
  COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  COOKIE_DOMAIN: optionalString,

  GOOGLE_CLIENT_ID: optionalString,

  /**
   * Cloudinary (photos and videos): console.cloudinary.com > Settings > API Keys.
   * Without these values files are stored on disk in ./uploads (development only).
   */
  CLOUDINARY_CLOUD_NAME: optionalString,
  CLOUDINARY_API_KEY: optionalString,
  CLOUDINARY_API_SECRET: optionalString,
  /** Folder that holds Kiff's files in the Cloudinary media library. */
  CLOUDINARY_FOLDER: z.string().default('kiff'),

  /**
   * TURN relay for audio and video calls between members behind strict NATs (optional; STUN alone works on most networks).
   * TURN_URLS: comma-separated, e.g. turn:global.relay.metered.ca:80,turns:global.relay.metered.ca:443?transport=tcp
   */
  TURN_URLS: optionalString,
  TURN_USERNAME: optionalString,
  TURN_CREDENTIAL: optionalString,

  /** Brevo (transactional emails). Without a key, emails are written to the logs. */
  BREVO_API_KEY: optionalString,
  /** Sender address: must be a sender verified in Brevo (Senders, Domains & Dedicated IPs). */
  EMAIL_FROM_ADDRESS: optionalString,
  EMAIL_FROM_NAME: z.string().default('Kiff'),

  /** Proxies in front of the app (Render: 1), so rate limiting sees the client's IP. */
  TRUST_PROXY: z.coerce.number().int().min(0).default(1),

  THROTTLE_LIMIT: z.coerce.number().int().positive().default(300),
  AUTH_THROTTLE_LIMIT: z.coerce.number().int().positive().default(10),
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | undefined;

/** Parsed environment. Throws with every problem listed when it is invalid. */
export function env(): Env {
  if (cached) return cached;
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid environment variables:\n${problems}`);
  }
  if (parsed.data.NODE_ENV === 'production') {
    if (!isStorageConfigured(parsed.data)) throw new Error('Cloudinary must be configured in production (CLOUDINARY_* variables).');
    if (frontOrigins(parsed.data).some((o) => o.includes('localhost'))) {
      throw new Error('FRONT_URL must be the public URL of the front in production (not localhost).');
    }
    if (parsed.data.BREVO_API_KEY && !parsed.data.EMAIL_FROM_ADDRESS) {
      throw new Error('EMAIL_FROM_ADDRESS is required with BREVO_API_KEY (a sender verified in Brevo).');
    }
  }
  cached = parsed.data;
  return cached;
}

/** Forget the parsed values (tests change process.env between files). */
export function resetEnv() {
  cached = undefined;
}

export function isStorageConfigured(e: Env) {
  return Boolean(e.CLOUDINARY_CLOUD_NAME && e.CLOUDINARY_API_KEY && e.CLOUDINARY_API_SECRET);
}

export function frontOrigins(e: Env = env()) {
  return e.FRONT_URL.split(',').map((u) => u.trim().replace(/\/$/, '')).filter(Boolean);
}
