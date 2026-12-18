import { config } from 'dotenv';
import { defineConfig } from 'drizzle-kit';

config({ path: ['.env.local', '.env'], quiet: true });

// Migrations run against the direct (unpooled) Neon URL when it is given.
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || '';

export default url.startsWith('pglite:')
  ? defineConfig({ dialect: 'postgresql', driver: 'pglite', schema: './src/db/schema.ts', out: './drizzle', dbCredentials: { url: url.slice(7) } })
  : defineConfig({ dialect: 'postgresql', schema: './src/db/schema.ts', out: './drizzle', dbCredentials: { url } });
