import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { API, befriend, createTestApp, signUp, type TestContext, type TestUser, uploadImage } from './helpers.js';

describe('Reposts (e2e)', () => {
  let ctx: TestContext;
  let awa: TestUser;
  let kofi: TestUser;
  let ines: TestUser;

  beforeAll(async () => {
    ctx = await createTestApp();
    awa = await signUp(ctx, 'Awa');
    kofi = await signUp(ctx, 'Kofi');
    ines = await signUp(ctx, 'Ines');
    await befriend(ctx, awa, kofi);
    await befriend(ctx, kofi, ines);
  });
  afterAll(() => ctx.close());

  const setAllow = (user: TestUser, allowReposts: boolean) => ctx.http.patch(`${API}/users/me`).set(user.auth).send({ allowReposts }).expect(200);

  it('republishes a loop only when its author allows it, once, credited to the author', async () => {
    expect((await ctx.http.get(`${API}/users/me`).set(awa.auth).expect(200)).body.allowReposts).toBe(false);
    const src = await uploadImage(ctx, awa);
    const loop = (await ctx.http.post(`${API}/loops`).set(awa.auth).send({ kind: 'image', src, caption: 'Coucher de soleil' }).expect(201)).body;
    expect(loop).toMatchObject({ repostOf: null, canRepost: false });

    const seen = (await ctx.http.get(`${API}/loops`).set(kofi.auth).expect(200)).body.items.find((l: { id: string }) => l.id === loop.id);
    expect(seen.canRepost).toBe(false);
    await ctx.http.post(`${API}/loops/${loop.id}/repost`).set(kofi.auth).send({}).expect(403);

    await setAllow(awa, true);
    expect((await ctx.http.get(`${API}/loops`).set(kofi.auth).expect(200)).body.items.find((l: { id: string }) => l.id === loop.id).canRepost).toBe(true);
    await ctx.http.post(`${API}/loops/${loop.id}/repost`).set(awa.auth).send({}).expect(400);
    const repost = (await ctx.http.post(`${API}/loops/${loop.id}/repost`).set(kofi.auth).send({ caption: 'Trop beau' }).expect(201)).body;
    expect(repost).toMatchObject({ author: { id: kofi.id }, src, caption: 'Trop beau', repostOf: { id: loop.id, author: { id: awa.id } }, canRepost: true });
    await ctx.http.post(`${API}/loops/${loop.id}/repost`).set(kofi.auth).send({}).expect(409);

    // Reposting a repost republishes the original.
    const again = (await ctx.http.post(`${API}/loops/${repost.id}/repost`).set(ines.auth).send({}).expect(201)).body;
    expect(again.repostOf).toMatchObject({ id: loop.id, author: { id: awa.id } });

    // Deleting a repost keeps the author's file; deleting the original removes the reposts.
    expect(src).toContain('/uploads/');
    const file = join(ctx.uploadsDir, src.split('/uploads/')[1]!);
    await ctx.http.delete(`${API}/loops/${repost.id}`).set(kofi.auth).expect(204);
    expect(existsSync(file)).toBe(true);
    await ctx.http.delete(`${API}/loops/${loop.id}`).set(awa.auth).expect(204);
    const left = (await ctx.http.get(`${API}/loops?view=mine`).set(ines.auth).expect(200)).body.items;
    expect(left).toEqual([]);
  });

  it('republishes a friend’s story when allowed', async () => {
    await setAllow(kofi, false);
    const photo = await uploadImage(ctx, kofi);
    const story = (await ctx.http.post(`${API}/stories`).set(kofi.auth).send({ photo }).expect(201)).body;
    await ctx.http.post(`${API}/stories/${story.id}/repost`).set(awa.auth).expect(403);

    await setAllow(kofi, true);
    const listed = (await ctx.http.get(`${API}/stories`).set(awa.auth).expect(200)).body.find((s: { id: string }) => s.id === story.id);
    expect(listed).toMatchObject({ canRepost: true, repostOf: null });
    // Not friends with Kofi? Then the story is not visible to repost.
    const stranger = await signUp(ctx, 'Nadia');
    await ctx.http.post(`${API}/stories/${story.id}/repost`).set(stranger.auth).expect(404);

    const repost = (await ctx.http.post(`${API}/stories/${story.id}/repost`).set(awa.auth).expect(201)).body;
    expect(repost).toMatchObject({ author: { id: awa.id }, photo, repostOf: { id: story.id, author: { id: kofi.id } } });
    await ctx.http.post(`${API}/stories/${story.id}/repost`).set(awa.auth).expect(409);
    await ctx.http.delete(`${API}/stories/${story.id}`).set(kofi.auth).expect(204);
    expect((await ctx.http.get(`${API}/stories`).set(awa.auth).expect(200)).body.some((s: { id: string }) => s.id === repost.id)).toBe(false);
  });
});
