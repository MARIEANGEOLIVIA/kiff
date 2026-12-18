import { StandardSchemaValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { env, frontOrigins } from './config/env.js';
import { LOCAL_UPLOADS_DIR, StorageService } from './media/storage.service.js';

/** Everything main.ts sets on the app, shared with the e2e tests. */
export function configureApp(app: NestExpressApplication) {
  const e = env();
  if (e.NODE_ENV === 'production' && e.TRUST_PROXY > 0) app.set('trust proxy', e.TRUST_PROXY);
  app.setGlobalPrefix(new URL(e.API_URL).pathname.replace(/^\/|\/$/g, '') || 'api/v1');
  // Images served by the API (local uploads) are displayed by the front, on another origin.
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cookieParser());
  app.enableCors({ origin: frontOrigins(e), credentials: true });
  app.useBodyParser('json', { limit: '200kb' });
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  if (app.get(StorageService).driver === 'local') {
    app.useStaticAssets(LOCAL_UPLOADS_DIR, {
      prefix: '/uploads',
      immutable: true,
      maxAge: '365d',
      setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff'),
    });
  }
  app.enableShutdownHooks();
  return app;
}
