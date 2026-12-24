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

  it('republishes a post with the member’s own words, keeping the original’s text and photos', async () => {
    await setAllow(awa, false);
    const photo = await uploadImage(ctx, awa);
    const post = (await ctx.http.post(`${API}/posts`).set(awa.auth).send({ text: 'Mon voyage', photos: [photo] }).expect(201)).body;
    expect(post).toMatchObject({ repostOf: null, canRepost: false, canShare: true });
    await ctx.http.post(`${API}/posts/${post.id}/repost`).set(kofi.auth).send({}).expect(403);

    await setAllow(awa, true);
    expect((await ctx.http.get(`${API}/posts/${post.id}`).set(kofi.auth).expect(200)).body).toMatchObject({ canRepost: true, canShare: true });
    await ctx.http.post(`${API}/posts/${post.id}/repost`).set(awa.auth).send({}).expect(400);
    const repost = (await ctx.http.post(`${API}/posts/${post.id}/repost`).set(kofi.auth).send({ text: 'À voir' }).expect(201)).body;
    expect(repost).toMatchObject({ author: { id: kofi.id }, text: 'À voir', photos: [photo], repostOf: { id: post.id, author: { id: awa.id }, text: 'Mon voyage' } });
    await ctx.http.post(`${API}/posts/${post.id}/repost`).set(kofi.auth).send({}).expect(409);

    // Only the words of a repost can change.
    const edited = (await ctx.http.patch(`${API}/posts/${repost.id}`).set(kofi.auth).send({ text: 'Superbe', photos: [] }).expect(200)).body;
    expect(edited).toMatchObject({ text: 'Superbe', photos: [photo] });

    await ctx.http.delete(`${API}/posts/${post.id}`).set(awa.auth).expect(204);
    await ctx.http.get(`${API}/posts/${repost.id}`).set(kofi.auth).expect(404);
  });

  it('shares a post, loop or story with a friend in Messages when its author allows it', async () => {
    await setAllow(ines, false);
    const photo = await uploadImage(ctx, ines);
    const post = (await ctx.http.post(`${API}/posts`).set(ines.auth).send({ text: 'Recette du jour', photos: [photo] }).expect(201)).body;
    const share = (by: TestUser, to: TestUser, body: object) => ctx.http.post(`${API}/messages/${to.id}/share`).set(by.auth).send(body);

    // Kofi (friend of Ines and Awa) may not share Ines's post until she allows it; she may share her own.
    expect((await ctx.http.get(`${API}/posts/${post.id}`).set(kofi.auth).expect(200)).body.canShare).toBe(false);
    await share(kofi, awa, { kind: 'post', id: post.id }).expect(403);
    await share(ines, kofi, { kind: 'post', id: post.id }).expect(201);

    await setAllow(ines, true);
    const message = (await share(kofi, awa, { kind: 'post', id: post.id, text: 'Regarde' }).expect(201)).body;
    expect(message).toMatchObject({
      from: kofi.id,
      to: awa.id,
      text: 'Regarde',
      shared: { kind: 'post', id: post.id, author: { id: ines.id }, text: 'Recette du jour', image: photo, video: null },
    });
    const thread = (await ctx.http.get(`${API}/messages/${kofi.id}`).set(awa.auth).expect(200)).body.items;
    expect(thread[0].shared).toMatchObject({ kind: 'post', id: post.id });

    // Only to friends.
    const stranger = await signUp(ctx, 'Lea');
    await share(kofi, stranger, { kind: 'post', id: post.id }).expect(403);
    await share(kofi, awa, { kind: 'post', id: '00000000-0000-4000-8000-000000000000' }).expect(404);

    const loopSrc = await uploadImage(ctx, ines);
    const loop = (await ctx.http.post(`${API}/loops`).set(ines.auth).send({ kind: 'image', src: loopSrc, caption: 'Danse' }).expect(201)).body;
    expect(loop.canShare).toBe(true);
    expect((await share(kofi, awa, { kind: 'loop', id: loop.id }).expect(201)).body.shared).toMatchObject({ kind: 'loop', text: 'Danse', image: loopSrc });

    // A story is shared only with a friend of its author: Awa is not Ines's friend.
    const story = (await ctx.http.post(`${API}/stories`).set(ines.auth).send({ photo: await uploadImage(ctx, ines) }).expect(201)).body;
    await share(kofi, awa, { kind: 'story', id: story.id }).expect(403);
    await befriend(ctx, awa, ines);
    expect((await share(kofi, awa, { kind: 'story', id: story.id }).expect(201)).body.shared).toMatchObject({ kind: 'story', author: { id: ines.id } });
  });
});
