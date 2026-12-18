import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // Each file boots the app on a fresh in-memory PostgreSQL (PGlite) and applies the migrations.
    hookTimeout: 120_000,
    testTimeout: 60_000,
  },
});
