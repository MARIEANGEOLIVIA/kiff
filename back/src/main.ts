import { existsSync } from 'node:fs';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';

// .env.local (written by neon init) then .env are read before any module evaluates its options.
for (const file of ['.env.local', '.env']) if (existsSync(file)) process.loadEnvFile(file);

const { AppModule, ObserveInstrument } = await import('./app.module.js');
const { configureApp } = await import('./app.setup.js');
const { env } = await import('./config/env.js');

const app = await NestFactory.create<NestExpressApplication>(AppModule, { instrument: ObserveInstrument });
configureApp(app);
await app.listen(env().PORT);
console.log(`Kiff API ready on ${env().API_URL}`);
