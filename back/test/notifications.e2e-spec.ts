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

  it('marks one notification read or unread, deletes one, then deletes them all', async () => {
    const post = await ctx.http.post(`${API}/posts`).set(kofi.auth).send({ text: 'Salut' }).expect(201);
    await ctx.http.put(`${API}/posts/${post.body.id}/reaction`).set(awa.auth).send({ type: 'love' }).expect(200);
    await ctx.http.post(`${API}/posts/${post.body.id}/comments`).set(awa.auth).send({ text: 'Top' }).expect(201);
    const before = await list(kofi);
    const [comment, reaction] = before.items;
    expect(comment).toMatchObject({ type: 'post_comment', unread: true });
    const url = (id: string) => `${API}/notifications/${encodeURIComponent(id)}`;

    expect((await ctx.http.put(`${url(comment.id)}/read`).set(kofi.auth).send({}).expect(200)).body).toEqual({ id: comment.id, unread: false });
    expect((await list(kofi)).unread).toBe(before.unread - 1);
    // Back to unread, even after « tout marquer comme lu » for the other ones.
    await ctx.http.put(`${API}/notifications/seen`).set(kofi.auth).expect(200);
    await ctx.http.put(`${url(reaction.id)}/read`).set(kofi.auth).send({ read: false }).expect(200);
    expect((await list(kofi)).items.filter((n: { unread: boolean }) => n.unread).map((n: { id: string }) => n.id)).toEqual([reaction.id]);

    await ctx.http.delete(url(comment.id)).set(kofi.auth).expect(204);
    const after = await list(kofi);
    expect(after.items.some((n: { id: string }) => n.id === comment.id)).toBe(false);
    expect(after.items.some((n: { id: string }) => n.id === reaction.id)).toBe(true);

    await ctx.http.delete(url('not-an-id')).set(kofi.auth).expect(400);
    await ctx.http.delete(`${API}/notifications`).set(kofi.auth).expect(204);
    expect(await list(kofi)).toEqual({ items: [], unread: 0 });

    // New activity shows up again.
    await ctx.http.delete(`${API}/posts/${post.body.id}/reaction`).set(awa.auth).expect((r) => expect([200, 204]).toContain(r.status));
    await ctx.http.put(`${API}/posts/${post.body.id}/reaction`).set(awa.auth).send({ type: 'fire' }).expect(200);
    expect(await list(kofi)).toMatchObject({ unread: 1, items: [{ type: 'post_reaction', extra: 'fire', unread: true }] });
  });

  it('replies to a specific comment (post or loop): « en réponse à », and a notification for that person', async () => {
    const post = await ctx.http.post(`${API}/posts`).set(awa.auth).send({ text: 'Qui vient ?' }).expect(201);
    const first = await ctx.http.post(`${API}/posts/${post.body.id}/comments`).set(kofi.auth).send({ text: 'Moi !' }).expect(201);
    expect(first.body.replyTo).toBeNull();
    const reply = await ctx.http.post(`${API}/posts/${post.body.id}/comments`).set(awa.auth).send({ text: 'Super', replyToId: first.body.id }).expect(201);
    expect(reply.body).toMatchObject({ text: 'Super', replyTo: { id: first.body.id, author: { id: kofi.id } } });
    await ctx.http.post(`${API}/posts/${post.body.id}/comments`).set(awa.auth).send({ text: 'x', replyToId: post.body.id }).expect(404);

    expect((await list(kofi)).items[0]).toMatchObject({ type: 'comment_reply', actor: { id: awa.id }, targetId: post.body.id, extra: 'Super' });
    // Kofi answers Awa on her own post: one notification for her, not two.
    await ctx.http.post(`${API}/posts/${post.body.id}/comments`).set(kofi.auth).send({ text: 'À tout !', replyToId: reply.body.id }).expect(201);
    const awaItems = (await list(awa)).items.filter((n: { extra: string }) => n.extra === 'À tout !');
    expect(awaItems.map((n: { type: string }) => n.type)).toEqual(['comment_reply']);

    // The original is deleted: the reply still says who it answered.
    await ctx.http.delete(`${API}/posts/${post.body.id}/comments/${first.body.id}`).set(kofi.auth).expect(204);
    const thread = (await ctx.http.get(`${API}/posts/${post.body.id}/comments`).set(awa.auth).expect(200)).body;
    expect(thread.find((c: { id: string }) => c.id === reply.body.id).replyTo).toEqual({ id: null, author: expect.objectContaining({ id: kofi.id }) });
  });

  it('tags friends under a post (« avec … »), notifies them, lets them remove their tag', async () => {
    // Awa and Kofi are friends (first test); Ines is not Awa's friend.
    await ctx.http.post(`${API}/posts`).set(awa.auth).send({ text: 'Sortie', tags: [ines.id] }).expect(400);
    const post = (await ctx.http.post(`${API}/posts`).set(awa.auth).send({ text: 'Sortie au parc', tags: [kofi.id, kofi.id, awa.id] }).expect(201)).body;
    expect(post.tags.map((t: { id: string }) => t.id)).toEqual([kofi.id]);
    expect((await list(kofi)).items[0]).toMatchObject({ type: 'post_tag', actor: { id: awa.id }, targetId: post.id });

    const untagged = (await ctx.http.delete(`${API}/posts/${post.id}/tags/me`).set(kofi.auth).expect(200)).body;
    expect(untagged.tags).toEqual([]);
    expect((await list(kofi)).items.some((n: { type: string }) => n.type === 'post_tag')).toBe(false);

    const edited = (await ctx.http.patch(`${API}/posts/${post.id}`).set(awa.auth).send({ tags: [kofi.id] }).expect(200)).body;
    expect(edited.tags).toMatchObject([{ id: kofi.id }]);
  });
});
