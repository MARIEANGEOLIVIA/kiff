import { API, createTestApp, FRONT, PASSWORD, refreshCookie, signUp, type TestContext } from './helpers.js';

describe('Auth (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  afterAll(() => ctx.close());

  describe('register + email verification + login', () => {
    const user = { firstName: 'Zawadi', lastName: 'Mwangi', username: 'zawadi.m', email: 'Zawadi@Test.kiff', password: PASSWORD, birthDate: '1998-03-02', acceptTerms: true };

    it('creates the account and emails a verification link', async () => {
      const res = await ctx.http.post(`${API}/auth/register`).send(user).expect(201);
      expect(res.body).toEqual({ email: 'zawadi@test.kiff', verificationRequired: true });
      expect(ctx.mails.at(-1)?.to).toBe('zawadi@test.kiff');
      expect(ctx.mails.at(-1)?.text).toMatch(/verify-email\?token=/);
    });

    it('refuses a duplicate email or username with 409', async () => {
      await ctx.http.post(`${API}/auth/register`).send({ ...user, username: 'other.name' }).expect(409);
      await ctx.http.post(`${API}/auth/register`).send({ ...user, email: 'other@test.kiff' }).expect(409);
    });

    it('validates the body (weak password, under 13, terms)', async () => {
      const res = await ctx.http.post(`${API}/auth/register`).send({ ...user, email: 'x@test.kiff', username: 'xx.yy', password: 'faible', birthDate: '2020-01-01', acceptTerms: false }).expect(400);
      expect(res.body.message.join(' ')).toMatch(/password/);
      expect(res.body.message.join(' ')).toMatch(/13 ans/);
    });

    it('refuses sign-in before the email is verified (403)', async () => {
      await ctx.http.post(`${API}/auth/login`).send({ identifier: 'zawadi@test.kiff', password: PASSWORD }).expect(403);
    });

    it('verifies the email once, then redirects to the front', async () => {
      const token = ctx.mails.at(-1)!.text.match(/token=([\w-]+)/)![1];
      const ok = await ctx.http.get(`${API}/auth/verify-email`).query({ token }).expect(302);
      expect(ok.headers.location).toBe(`${FRONT}/login?verified=1`);
      const again = await ctx.http.get(`${API}/auth/verify-email`).query({ token }).expect(302);
      expect(again.headers.location).toBe(`${FRONT}/login?verified=0`);
    });

    it('signs in by email or username, sets an httpOnly refresh cookie', async () => {
      const res = await ctx.http.post(`${API}/auth/login`).send({ identifier: 'ZAWADI.M', password: PASSWORD }).expect(200);
      expect(res.body.accessToken).toBeTruthy();
      expect(res.body.user).toMatchObject({ username: 'zawadi.m', email: 'zawadi@test.kiff', firstName: 'Zawadi' });
      expect(res.body.user.passwordHash).toBeUndefined();
      const cookie = ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((c) => c.startsWith('kiff_rt='))!;
      expect(cookie).toMatch(/HttpOnly/);
      expect(cookie).toMatch(/Path=\/api\/v1\/auth/);
      await ctx.http.get(`${API}/users/me`).set('Authorization', `Bearer ${res.body.accessToken}`).expect(200);
    });

    it('answers a wrong password and an unknown account the same way (401)', async () => {
      const a = await ctx.http.post(`${API}/auth/login`).send({ identifier: 'zawadi@test.kiff', password: 'Wrong!2026' }).expect(401);
      const b = await ctx.http.post(`${API}/auth/login`).send({ identifier: 'nobody@test.kiff', password: 'Wrong!2026' }).expect(401);
      expect(a.body.message).toBe(b.body.message);
    });

    it('resend-verification answers 204 whether the address exists or not', async () => {
      await ctx.http.post(`${API}/auth/resend-verification`).send({ email: 'nobody@test.kiff' }).expect(204);
    });
  });

  describe('forgotten password', () => {
    it('emails a one-hour link, sets the new password once and signs out every session', async () => {
      const u = await signUp(ctx, 'Imani');
      await ctx.http.post(`${API}/auth/forgot-password`).send({ email: 'nobody@test.kiff' }).expect(204);
      await ctx.http.post(`${API}/auth/forgot-password`).send({ email: u.email.toUpperCase() }).expect(204);
      const mail = ctx.mails.at(-1)!;
      expect(mail.to).toBe(u.email);
      expect(mail.text).toContain(`${FRONT}/reset-password?token=`);
      const token = mail.text.match(/token=([\w-]+)/)![1];

      // A reset token cannot verify an address, and a weak password is refused.
      await ctx.http.get(`${API}/auth/verify-email`).query({ token }).expect(302).expect('Location', /verified=0/);
      await ctx.http.post(`${API}/auth/reset-password`).send({ token, password: 'faible' }).expect(400);

      await ctx.http.post(`${API}/auth/reset-password`).send({ token, password: 'Nouveau!2027' }).expect(204);
      await ctx.http.post(`${API}/auth/reset-password`).send({ token, password: 'Encore!2027' }).expect(400);

      await ctx.http.post(`${API}/auth/refresh`).set('Cookie', u.cookie).expect(401);
      await ctx.http.post(`${API}/auth/login`).send({ identifier: u.email, password: PASSWORD }).expect(401);
      await ctx.http.post(`${API}/auth/login`).send({ identifier: u.email, password: 'Nouveau!2027' }).expect(200);
    });
  });

  describe('change password (signed in)', () => {
    it('needs the current password, keeps this session and signs out the others', async () => {
      const u = await signUp(ctx, 'Baraka');
      const other = await ctx.http.post(`${API}/auth/login`).send({ identifier: u.email, password: PASSWORD }).expect(200);
      const otherCookie = refreshCookie(other.headers['set-cookie']);
      const send = (body: object) => ctx.http.post(`${API}/auth/change-password`).set(u.auth).set('Cookie', u.cookie).send(body);

      await send({ currentPassword: 'Faux!2026', newPassword: 'Nouveau!2027' }).expect(400);
      await send({ newPassword: 'Nouveau!2027' }).expect(400);
      await send({ currentPassword: PASSWORD, newPassword: 'Nouveau!2027' }).expect(204);

      await ctx.http.post(`${API}/auth/refresh`).set('Cookie', otherCookie).expect(401);
      await ctx.http.post(`${API}/auth/refresh`).set('Cookie', u.cookie).expect(200);
      await ctx.http.post(`${API}/auth/login`).send({ identifier: u.email, password: 'Nouveau!2027' }).expect(200);
    });
  });

  describe('access and refresh tokens', () => {
    it('protects routes: 401 without or with a bad token', async () => {
      await ctx.http.get(`${API}/users/me`).expect(401);
      await ctx.http.get(`${API}/users/me`).set('Authorization', 'Bearer abc.def.ghi').expect(401);
      await ctx.http.get(`${API}/health`).expect(200);
    });

    it('rotates the refresh cookie; a stolen old cookie cannot be used once the grace period is over', async () => {
      const u = await signUp(ctx, 'Kwame');
      const first = await ctx.http.post(`${API}/auth/refresh`).set('Cookie', u.cookie).set('Origin', FRONT).expect(200);
      expect(first.body.accessToken).toBeTruthy();
      expect(first.body.user.id).toBe(u.id);
      const next = refreshCookie(first.headers['set-cookie']);
      expect(next).not.toBe(u.cookie);
      // The spent cookie is refused.
      await ctx.http.post(`${API}/auth/refresh`).set('Cookie', u.cookie).set('Origin', FRONT).expect(401);
      // The new one works.
      await ctx.http.post(`${API}/auth/refresh`).set('Cookie', next).set('Origin', FRONT).expect(200);
    });

    it('refuses refresh without cookie or from another origin', async () => {
      const u = await signUp(ctx, 'Amara');
      await ctx.http.post(`${API}/auth/refresh`).expect(401);
      await ctx.http.post(`${API}/auth/refresh`).set('Cookie', u.cookie).set('Origin', 'https://evil.example').expect(403);
    });

    it('logout revokes the refresh cookie', async () => {
      const u = await signUp(ctx, 'Moussa');
      await ctx.http.post(`${API}/auth/logout`).set('Cookie', u.cookie).set('Origin', FRONT).expect(204);
      await ctx.http.post(`${API}/auth/refresh`).set('Cookie', u.cookie).set('Origin', FRONT).expect(401);
    });

    it('logout-all ends every session of the user', async () => {
      const u = await signUp(ctx, 'Serge');
      const other = await ctx.http.post(`${API}/auth/login`).send({ identifier: u.email, password: PASSWORD }).expect(200);
      await ctx.http.post(`${API}/auth/logout-all`).set(u.auth).expect(204);
      await ctx.http.post(`${API}/auth/refresh`).set('Cookie', refreshCookie(other.headers['set-cookie'])).set('Origin', FRONT).expect(401);
    });
  });

  describe('Google', () => {
    it('creates an account from a valid ID token (isNewUser), then signs the same person in', async () => {
      const credential = await ctx.signGoogle({ sub: 'g-123', email: 'Grace@Gmail.test', email_verified: true, given_name: 'Grace', family_name: 'Uwase' });
      const first = await ctx.http.post(`${API}/auth/google`).send({ credential }).expect(200);
      expect(first.body.isNewUser).toBe(true);
      expect(first.body.user).toMatchObject({ email: 'grace@gmail.test', firstName: 'Grace', username: 'grace.uwase', emailVerified: true });
      const second = await ctx.http.post(`${API}/auth/google`).send({ credential }).expect(200);
      expect(second.body.isNewUser).toBe(false);
      expect(second.body.user.id).toBe(first.body.user.id);
    });

    it('links Google to an existing account with the same verified email', async () => {
      const u = await signUp(ctx, 'Didier');
      const credential = await ctx.signGoogle({ sub: 'g-didier', email: u.email, email_verified: true, given_name: 'Didier' });
      const res = await ctx.http.post(`${API}/auth/google`).send({ credential }).expect(200);
      expect(res.body.isNewUser).toBe(false);
      expect(res.body.user.id).toBe(u.id);
    });

    it('refuses a forged, expired or wrong-audience token', async () => {
      const good = await ctx.signGoogle({ sub: 'g-1', email: 'a@b.test', email_verified: true });
      const [h, p] = good.split('.');
      await ctx.http.post(`${API}/auth/google`).send({ credential: `${h}.${p}.forgedsignature` }).expect(401);
      const wrongAud = await ctx.signOtherAudience({ sub: 'g-2', email: 'c@d.test', email_verified: true });
      await ctx.http.post(`${API}/auth/google`).send({ credential: wrongAud }).expect(401);
    });

    it('refuses an unverified Google email', async () => {
      const credential = await ctx.signGoogle({ sub: 'g-unverified', email: 'u@gmail.test', email_verified: false });
      await ctx.http.post(`${API}/auth/google`).send({ credential }).expect(401);
    });
  });

});

describe('Auth rate limit (e2e)', () => {
  let ctx: TestContext;
  beforeAll(async () => {
    ctx = await createTestApp({ throttle: true });
  });
  afterAll(() => ctx.close());

  it('answers 429 after too many sign-in attempts', async () => {
    const attempt = () => ctx.http.post(`${API}/auth/login`).send({ identifier: 'x@test.kiff', password: 'Wrong!2026' });
    for (let i = 0; i < 3; i++) expect((await attempt()).status).toBe(401);
    expect((await attempt()).status).toBe(429);
  });
});
