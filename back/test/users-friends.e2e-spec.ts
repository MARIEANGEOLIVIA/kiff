import { API, befriend, createTestApp, signUp, type TestContext, type TestUser, uploadImage } from './helpers.js';

describe('Users and friends (e2e)', () => {
  let ctx: TestContext;
  let zawadi: TestUser;
  let kwame: TestUser;
  let amara: TestUser;

  beforeAll(async () => {
    ctx = await createTestApp();
    zawadi = await signUp(ctx, 'Zawadi');
    kwame = await signUp(ctx, 'Kwame');
    amara = await signUp(ctx, 'Amara');
  });
  afterAll(() => ctx.close());

  describe('profile (GET/PATCH/DELETE /users/me)', () => {
    it('reads my profile with every editable field and default visibility', async () => {
      const res = await ctx.http.get(`${API}/users/me`).set(zawadi.auth).expect(200);
      expect(res.body).toMatchObject({ id: zawadi.id, handle: zawadi.username, bio: '', languages: [], interests: [], birthDate: '2000-05-10' });
      expect(res.body.visibility).toEqual({ birthDate: 'friends', gender: 'friends', relationship: 'friends', hometown: 'public' });
      expect(res.body.passwordHash).toBeUndefined();
    });

    it('updates fields, merges visibility, accepts an uploaded photo', async () => {
      const photo = await uploadImage(ctx, zawadi);
      const res = await ctx.http
        .patch(`${API}/users/me`)
        .set(zawadi.auth)
        .send({ bio: 'Photographe à Nairobi', city: 'Nairobi', interests: ['Photo', 'Voyage'], photo, visibility: { gender: 'me' }, website: 'https://zawadi.example' })
        .expect(200);
      expect(res.body).toMatchObject({ bio: 'Photographe à Nairobi', city: 'Nairobi', interests: ['Photo', 'Voyage'], photo, website: 'https://zawadi.example' });
      expect(res.body.visibility).toEqual({ birthDate: 'friends', gender: 'me', relationship: 'friends', hometown: 'public' });
    });

    it('replacing the photo deletes the old file from storage', async () => {
      const before = await ctx.http.get(`${API}/users/me`).set(zawadi.auth).expect(200);
      const old = before.body.photo as string;
      expect((await ctx.http.get(new URL(old).pathname)).status).toBe(200);
      const next = await uploadImage(ctx, zawadi);
      await ctx.http.patch(`${API}/users/me`).set(zawadi.auth).send({ photo: next }).expect(200);
      expect((await ctx.http.get(new URL(old).pathname)).status).toBe(404);
    });

    it('refuses a taken handle (409), a bad handle, an external photo URL and null names (400)', async () => {
      await ctx.http.patch(`${API}/users/me`).set(zawadi.auth).send({ handle: kwame.username }).expect(409);
      await ctx.http.patch(`${API}/users/me`).set(zawadi.auth).send({ handle: 'A B' }).expect(400);
      await ctx.http.patch(`${API}/users/me`).set(zawadi.auth).send({ photo: 'https://evil.example/x.png' }).expect(400);
      await ctx.http.patch(`${API}/users/me`).set(zawadi.auth).send({ firstName: null }).expect(400);
    });

    it('changes my handle', async () => {
      const res = await ctx.http.patch(`${API}/users/me`).set(zawadi.auth).send({ handle: 'zawadi.new' }).expect(200);
      expect(res.body.handle).toBe('zawadi.new');
      zawadi.username = 'zawadi.new';
    });

    it('searches members by name or handle', async () => {
      const res = await ctx.http.get(`${API}/users/search`).query({ q: 'kwame' }).set(zawadi.auth).expect(200);
      expect(res.body.map((p: { id: string }) => p.id)).toContain(kwame.id);
    });
  });

  describe('friends', () => {
    it('suggests members with no link', async () => {
      const res = await ctx.http.get(`${API}/friends/suggestions`).set(zawadi.auth).expect(200);
      const ids = res.body.map((p: { id: string }) => p.id);
      expect(ids).toEqual(expect.arrayContaining([kwame.id, amara.id]));
      expect(ids).not.toContain(zawadi.id);
    });

    it('sends a request, shows it on both sides, then cancels it', async () => {
      await ctx.http.post(`${API}/friends/requests`).set(zawadi.auth).send({ userId: kwame.id }).expect(201, { status: 'pending' });
      const mine = await ctx.http.get(`${API}/friends`).set(zawadi.auth).expect(200);
      expect(mine.body.sent.map((s: { to: { id: string } }) => s.to.id)).toEqual([kwame.id]);
      const his = await ctx.http.get(`${API}/friends`).set(kwame.auth).expect(200);
      expect(his.body.requests.map((r: { from: { id: string } }) => r.from.id)).toEqual([zawadi.id]);
      await ctx.http.delete(`${API}/friends/requests/${kwame.id}`).set(zawadi.auth).expect(204);
      await ctx.http.delete(`${API}/friends/requests/${kwame.id}`).set(zawadi.auth).expect(404);
    });

    it('accepts a request: both become friends', async () => {
      await befriend(ctx, zawadi, kwame);
      const a = await ctx.http.get(`${API}/friends`).set(zawadi.auth).expect(200);
      const b = await ctx.http.get(`${API}/friends`).set(kwame.auth).expect(200);
      expect(a.body.friends.map((f: { id: string }) => f.id)).toEqual([kwame.id]);
      expect(b.body.friends.map((f: { id: string }) => f.id)).toEqual([zawadi.id]);
      await ctx.http.post(`${API}/friends/requests`).set(zawadi.auth).send({ userId: kwame.id }).expect(409);
    });

    it('a crossed request is accepted automatically', async () => {
      await ctx.http.post(`${API}/friends/requests`).set(amara.auth).send({ userId: zawadi.id }).expect(201, { status: 'pending' });
      await ctx.http.post(`${API}/friends/requests`).set(zawadi.auth).send({ userId: amara.id }).expect(201, { status: 'accepted' });
      await ctx.http.delete(`${API}/friends/${amara.id}`).set(zawadi.auth).expect(204);
    });

    it('declines a request', async () => {
      await ctx.http.post(`${API}/friends/requests`).set(amara.auth).send({ userId: kwame.id }).expect(201);
      await ctx.http.post(`${API}/friends/requests/${amara.id}/decline`).set(kwame.auth).expect(204);
      const res = await ctx.http.get(`${API}/friends`).set(kwame.auth).expect(200);
      expect(res.body.requests).toEqual([]);
    });

    it('refuses self-requests and unknown members', async () => {
      await ctx.http.post(`${API}/friends/requests`).set(zawadi.auth).send({ userId: zawadi.id }).expect(400);
      await ctx.http.post(`${API}/friends/requests`).set(zawadi.auth).send({ userId: '00000000-0000-4000-8000-000000000000' }).expect(404);
      await ctx.http.post(`${API}/friends/requests`).set(zawadi.auth).send({ userId: 'not-a-uuid' }).expect(400);
    });

    it('a public profile respects visibility (gender hidden, birth date visible to friends only)', async () => {
      const byFriend = await ctx.http.get(`${API}/users/${zawadi.username}`).set(kwame.auth).expect(200);
      expect(byFriend.body).toMatchObject({ id: zawadi.id, relation: 'friend', birthDate: '2000-05-10' });
      expect(byFriend.body.gender).toBeUndefined();
      const byStranger = await ctx.http.get(`${API}/users/${zawadi.id}`).set(amara.auth).expect(200);
      expect(byStranger.body.relation).toBe('none');
      expect(byStranger.body.birthDate).toBeUndefined();
      expect(byStranger.body.hometown).toBe('');
      expect(byStranger.body.email).toBeUndefined();
    });

    it('removes a friend', async () => {
      await ctx.http.delete(`${API}/friends/${kwame.id}`).set(zawadi.auth).expect(204);
      await ctx.http.delete(`${API}/friends/${kwame.id}`).set(zawadi.auth).expect(404);
    });
  });

  describe('blocking', () => {
    it('blocking hides the member, ends the friendship, and can be undone', async () => {
      await befriend(ctx, zawadi, amara);
      await ctx.http.post(`${API}/users/${amara.username}/block`).set(zawadi.auth).expect(204);
      const friends = await ctx.http.get(`${API}/friends`).set(zawadi.auth).expect(200);
      expect(friends.body.friends).toEqual([]);
      await ctx.http.get(`${API}/users/${zawadi.id}`).set(amara.auth).expect(404);
      await ctx.http.post(`${API}/friends/requests`).set(amara.auth).send({ userId: zawadi.id }).expect(404);
      const blocked = await ctx.http.get(`${API}/users/me/blocked`).set(zawadi.auth).expect(200);
      expect(blocked.body.map((p: { id: string }) => p.id)).toEqual([amara.id]);
      await ctx.http.delete(`${API}/users/${amara.id}/block`).set(zawadi.auth).expect(204);
      await ctx.http.get(`${API}/users/${zawadi.id}`).set(amara.auth).expect(200);
    });
  });

  describe('account deletion', () => {
    it('deletes the account, its files, and the token stops working', async () => {
      const temp = await signUp(ctx, 'Temp');
      const photo = await uploadImage(ctx, temp);
      await ctx.http.post(`${API}/posts`).set(temp.auth).send({ text: 'bye', photos: [photo] }).expect(201);
      await ctx.http.delete(`${API}/users/me`).set(temp.auth).expect(204);
      await ctx.http.get(`${API}/users/me`).set(temp.auth).expect(401);
      expect((await ctx.http.get(new URL(photo).pathname)).status).toBe(404);
    });
  });
});
