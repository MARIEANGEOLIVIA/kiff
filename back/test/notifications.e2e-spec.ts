import { API, createTestApp, signUp, type TestContext, type TestUser } from './helpers.js';

describe('Notifications (e2e)', () => {
  let ctx: TestContext;
  let awa: TestUser;
  let kofi: TestUser;
  let ines: TestUser;

  beforeAll(async () => {
    ctx = await createTestApp();
    awa = await signUp(ctx, 'Awa');
    kofi = await signUp(ctx, 'Kofi');
    ines = await signUp(ctx, 'Ines');
  });
  afterAll(() => ctx.close());

  const list = async (user: TestUser) => (await ctx.http.get(`${API}/notifications`).set(user.auth).expect(200)).body;

  it('requires a session', async () => {
    await ctx.http.get(`${API}/notifications`).expect(401);
  });

  it('lists requests, acceptances, reactions and comments, newest first, with what they point to', async () => {
    await ctx.http.post(`${API}/friends/requests`).set(kofi.auth).send({ userId: awa.id }).expect(201);
    expect(await list(awa)).toMatchObject({ unread: 1, items: [{ type: 'friend_request', actor: { id: kofi.id }, unread: true }] });

    await ctx.http.post(`${API}/friends/requests/${kofi.id}/accept`).set(awa.auth).expect(200);
    expect((await list(kofi)).items).toMatchObject([{ type: 'friend_accept', actor: { id: awa.id } }]);
    // The request was answered: it is no longer a notification for Awa.
    expect((await list(awa)).items).toEqual([]);

    const post = await ctx.http.post(`${API}/posts`).set(awa.auth).send({ text: 'Bonjour' }).expect(201);
    await ctx.http.put(`${API}/posts/${post.body.id}/reaction`).set(kofi.auth).send({ type: 'fire' }).expect(200);
    await ctx.http.post(`${API}/posts/${post.body.id}/comments`).set(kofi.auth).send({ text: 'Trop bien !' }).expect(201);
    // Her own comment does not notify her.
    await ctx.http.post(`${API}/posts/${post.body.id}/comments`).set(awa.auth).send({ text: 'Merci' }).expect(201);

    const mine = await list(awa);
    expect(mine.unread).toBe(2);
    expect(mine.items).toMatchObject([
      { type: 'post_comment', actor: { id: kofi.id }, targetId: post.body.id, extra: 'Trop bien !' },
      { type: 'post_reaction', actor: { id: kofi.id }, targetId: post.body.id, extra: 'fire' },
    ]);
  });

  it('marks everything seen, and hides members who are blocked', async () => {
    await ctx.http.put(`${API}/notifications/seen`).set(awa.auth).expect(200);
    const seen = await list(awa);
    expect(seen.unread).toBe(0);
    expect(seen.items.every((n: { unread: boolean }) => !n.unread)).toBe(true);

    await ctx.http.post(`${API}/friends/requests`).set(ines.auth).send({ userId: awa.id }).expect(201);
    expect((await list(awa)).unread).toBe(1);
    await ctx.http.post(`${API}/users/${ines.id}/block`).set(awa.auth).expect((res) => expect([200, 201, 204]).toContain(res.status));
    expect((await list(awa)).items.some((n: { actor: { id: string } }) => n.actor.id === ines.id)).toBe(false);
  });
});
