import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { PasswordHasher } from '@nestjs/authentication';
import { ThrottlerGuard } from '@nestjs/throttler';
import { exportJWK, generateKeyPair, SignJWT, type JWK } from 'jose';
import request from 'supertest';

/*
 * Boots the real app for e2e tests: PGlite in memory (real PostgreSQL, real migrations), files in a temp folder,
 * emails captured instead of sent, Google public keys served by a fake fetch.
 */

export const API = '/api/v1';
export const FRONT = 'http://localhost:5173';
export const GOOGLE_AUDIENCE = 'test-google-client.apps.googleusercontent.com';

export interface SentMail {
  to: string;
  subject: string;
  text: string;
}

export interface TestContext {
  app: NestExpressApplication;
  http: ReturnType<typeof request>;
  mails: SentMail[];
  uploadsDir: string;
  signGoogle: (claims: Record<string, unknown>) => Promise<string>;
  /** A Google token issued for another application (wrong audience). */
  signOtherAudience: (claims: Record<string, unknown>) => Promise<string>;
  close: () => Promise<void>;
}

export async function createTestApp(options: { throttle?: boolean } = {}): Promise<TestContext> {
  const uploadsDir = mkdtempSync(join(tmpdir(), 'kiff-uploads-'));
  Object.assign(process.env, {
    NODE_ENV: 'test',
    DATABASE_URL: 'pglite:memory',
    MIGRATE_ON_START: 'true',
    JWT_SECRET: 'test-secret-that-is-long-enough-for-hs256-0123456789',
    FRONT_URL: FRONT,
    API_URL: 'http://localhost:3000/api/v1',
    GOOGLE_CLIENT_ID: GOOGLE_AUDIENCE,
    UPLOADS_DIR: uploadsDir,
    CLOUDINARY_CLOUD_NAME: '',
    CLOUDINARY_API_KEY: '',
    CLOUDINARY_API_SECRET: '',
    BREVO_API_KEY: '',
    AUTH_THROTTLE_LIMIT: '3',
  });
  const { resetEnv } = await import('../src/config/env.js');
  resetEnv();

  // An RSA key pair plays Google.
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const jwk: JWK = { ...(await exportJWK(publicKey)), kid: 'test-key', alg: 'RS256', use: 'sig' };
  const fakeFetch = (async (url: string | URL) => {
    const href = String(url);
    if (href.includes('googleapis.com')) {
      return new Response(JSON.stringify({ keys: [jwk] }), { headers: { 'content-type': 'application/json' } });
    }
    throw new Error(`Unexpected fetch in tests: ${href}`);
  }) as typeof fetch;
  const sign = (issuer: string, audience: string) => (claims: Record<string, unknown>) =>
    new SignJWT(claims)
      .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
      .setIssuer(issuer)
      .setAudience(audience)
      .setIssuedAt()
      .setExpirationTime('10m')
      .sign(privateKey);

  const { AppModule } = await import('../src/app.module.js');
  const { configureApp } = await import('../src/app.setup.js');
  const { MailService } = await import('../src/mail/mail.service.js');
  const { JWKS_FETCH } = await import('../src/auth/social-verifier.service.js');

  const mails: SentMail[] = [];
  let builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PasswordHasher)
    .useValue(new PasswordHasher({ logN: 10 }))
    .overrideProvider(MailService)
    .useValue({ send: async (m: SentMail) => void mails.push(m) })
    .overrideProvider(JWKS_FETCH)
    .useValue(fakeFetch);
  if (!options.throttle) builder = builder.overrideProvider(ThrottlerGuard).useValue({ canActivate: () => true });
  const moduleRef = await builder.compile();

  const app = moduleRef.createNestApplication<NestExpressApplication>({ logger: ['error'] });
  configureApp(app);
  await app.init();

  return {
    app,
    http: request(app.getHttpServer()),
    mails,
    uploadsDir,
    signGoogle: sign('https://accounts.google.com', GOOGLE_AUDIENCE),
    signOtherAudience: sign('https://accounts.google.com', 'another-app.apps.googleusercontent.com'),
    close: async () => {
      await app.close();
      rmSync(uploadsDir, { recursive: true, force: true });
    },
  };
}

export const PASSWORD = 'Motdepasse!2026';
let counter = 0;

export interface TestUser {
  id: string;
  username: string;
  email: string;
  token: string;
  auth: { Authorization: string };
  cookie: string;
}

/** Signs a member up through the real routes: register, open the emailed link, sign in. */
export async function signUp(ctx: TestContext, first = 'Awa'): Promise<TestUser> {
  counter += 1;
  const username = `${first.toLowerCase()}.${counter}${Date.now() % 100000}`;
  const email = `${username}@test.kiff`;
  await ctx.http
    .post(`${API}/auth/register`)
    .send({ firstName: first, lastName: 'Test', username, email, password: PASSWORD, birthDate: '2000-05-10', acceptTerms: true })
    .expect(201);
  const mail = [...ctx.mails].reverse().find((m) => m.to === email);
  const token = mail?.text.match(/token=([\w-]+)/)?.[1];
  if (!token) throw new Error('No verification email captured');
  await ctx.http.get(`${API}/auth/verify-email`).query({ token }).expect(302);
  const res = await ctx.http.post(`${API}/auth/login`).send({ identifier: email, password: PASSWORD }).expect(200);
  return {
    id: res.body.user.id,
    username,
    email,
    token: res.body.accessToken,
    auth: { Authorization: `Bearer ${res.body.accessToken}` },
    cookie: refreshCookie(res.headers['set-cookie']),
  };
}

export function refreshCookie(setCookie: string | string[] | undefined): string {
  const list = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  const found = list.find((c) => c.startsWith('kiff_rt='));
  return found ? found.split(';')[0]! : '';
}

/** Smallest valid files, recognised by their first bytes. */
export const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
export const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypisom'), Buffer.alloc(64, 1)]);

export async function uploadImage(ctx: TestContext, user: TestUser): Promise<string> {
  const res = await ctx.http.post(`${API}/media`).set(user.auth).attach('file', PNG, { filename: 'p.png', contentType: 'image/png' }).expect(201);
  return res.body.url as string;
}

export async function befriend(ctx: TestContext, a: TestUser, b: TestUser) {
  await ctx.http.post(`${API}/friends/requests`).set(a.auth).send({ userId: b.id }).expect(201);
  await ctx.http.post(`${API}/friends/requests/${a.id}/accept`).set(b.auth).expect(200);
}
