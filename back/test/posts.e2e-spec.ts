import { API, befriend, createTestApp, signUp, type TestContext, type TestUser, uploadImage } from './helpers.js';

describe('Posts, reactions, saves and comments (e2e)', () => {
  let ctx: TestContext;
  let author: TestUser;
  let reader: TestUser;
  let postId: string;
  let photo: string;

  beforeAll(async () => {
    ctx = await createTestApp();
    author = await signUp(ctx, 'Yohannes');
    reader = await signUp(ctx, 'Aminata');
    await befriend(ctx, author, reader);
  });
  afterAll(() => ctx.close());

  describe('CRUD', () => {
    it('creates a post with text and an uploaded photo', async () => {
      photo = await uploadImage(ctx, author);
      const res = await ctx.http.post(`${API}/posts`).set(author.auth).send({ text: '  Road trip 🌍  ', photos: [photo] }).expect(201);
      expect(res.body).toMatchObject({ text: 'Road trip 🌍', photos: [photo], reactions: {}, myReaction: null, saved: false, comments: [], editedAt: null });
      expect(res.body.author).toMatchObject({ id: author.id, handle: author.username, first: 'Yohannes' });
      postId = res.body.id;
    });

    it('adds music: a catalog preview or an uploaded song, changes it and takes it off', async () => {
      const song = {
        source: 'catalog',
        title: 'Tchiki',
        artist: 'Aya Nakamura',
        url: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/a2/36/mzaf_1.plus.aac.p.m4a',
        cover: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/8b/55/1200214235055.jpg/100x100bb.jpg',
      };
      const created = await ctx.http.post(`${API}/posts`).set(author.auth).send({ music: song }).expect(201);
      expect(created.body.music).toEqual(song);

      // Only Apple's preview servers for the catalog, only our own files for an upload.
      await ctx.http.post(`${API}/posts`).set(author.auth).send({ music: { ...song, url: 'https://evil.example/a.m4a' } }).expect(400);
      await ctx.http.post(`${API}/posts`).set(author.auth).send({ music: { ...song, cover: 'https://evil.example/c.jpg' } }).expect(400);
      await ctx.http.post(`${API}/posts`).set(author.auth).send({ music: { ...song, source: 'upload' } }).expect(400);

      const mp3 = Buffer.concat([Buffer.from('ID3'), Buffer.alloc(256)]);
      const upload = await ctx.http.post(`${API}/media?kind=audio`).set(author.auth).attach('file', mp3, { filename: 'son.mp3', contentType: 'audio/mpeg' }).expect(201);
      const mine = { source: 'upload', title: 'Ma chanson', artist: '', url: upload.body.url, cover: null };
      const edited = await ctx.http.patch(`${API}/posts/${created.body.id}`).set(author.auth).send({ text: 'Écoutez', music: mine }).expect(200);
      expect(edited.body.music).toEqual(mine);

      // Taking the song off a post that only had music needs another content.
      await ctx.http.patch(`${API}/posts/${created.body.id}`).set(author.auth).send({ text: '', music: null }).expect(400);
      const off = await ctx.http.patch(`${API}/posts/${created.body.id}`).set(author.auth).send({ music: null }).expect(200);
      expect(off.body.music).toBeNull();
      await ctx.http.delete(`${API}/posts/${created.body.id}`).set(author.auth).expect(204);
    });

    it('refuses an empty post, too many photos, an external URL, too long a text', async () => {
      await ctx.http.post(`${API}/posts`).set(author.auth).send({ text: '   ' }).expect(400);
      await ctx.http.post(`${API}/posts`).set(author.auth).send({ text: 'x', photos: [photo, photo, photo, photo, photo] }).expect(400);
      await ctx.http.post(`${API}/posts`).set(author.auth).send({ photos: ['https://evil.example/a.png'] }).expect(400);
      await ctx.http.post(`${API}/posts`).set(author.auth).send({ text: 'a'.repeat(2001) }).expect(400);
    });

    it('lists the feed, newest first, for everyone', async () => {
      await ctx.http.post(`${API}/posts`).set(reader.auth).send({ text: 'Deuxième' }).expect(201);
      const res = await ctx.http.get(`${API}/posts`).set(reader.auth).expect(200);
      expect(res.body.items.map((p: { text: string }) => p.text)).toEqual(['Deuxième', 'Road trip 🌍']);
      expect(res.body.nextCursor).toBeNull();
    });

    it('pages with a cursor', async () => {
      const first = await ctx.http.get(`${API}/posts`).query({ limit: 1 }).set(reader.auth).expect(200);
      expect(first.body.items).toHaveLength(1);
      expect(first.body.nextCursor).toBeTruthy();
      const second = await ctx.http.get(`${API}/posts`).query({ limit: 1, cursor: first.body.nextCursor }).set(reader.auth).expect(200);
      expect(second.body.items[0].id).toBe(postId);
    });

    it('filters: mine, by user', async () => {
      const mine = await ctx.http.get(`${API}/posts`).query({ view: 'mine' }).set(author.auth).expect(200);
      expect(mine.body.items.map((p: { id: string }) => p.id)).toEqual([postId]);
      const byUser = await ctx.http.get(`${API}/posts`).query({ view: 'user', userId: reader.id }).set(author.auth).expect(200);
      expect(byUser.body.items.map((p: { text: string }) => p.text)).toEqual(['Deuxième']);
    });

    it('reads one post; 404 for an unknown id, 400 for a malformed one', async () => {
      await ctx.http.get(`${API}/posts/${postId}`).set(reader.auth).expect(200);
      await ctx.http.get(`${API}/posts/00000000-0000-4000-8000-000000000000`).set(reader.auth).expect(404);
      await ctx.http.get(`${API}/posts/abc`).set(reader.auth).expect(400);
    });

    it('edits my post; removed photos are deleted from storage; others get 403', async () => {
      await ctx.http.patch(`${API}/posts/${postId}`).set(reader.auth).send({ text: 'hack' }).expect(403);
      const res = await ctx.http.patch(`${API}/posts/${postId}`).set(author.auth).send({ text: 'Road trip, modifié', photos: [] }).expect(200);
      expect(res.body).toMatchObject({ text: 'Road trip, modifié', photos: [] });
      expect(res.body.editedAt).toBeTruthy();
      expect((await ctx.http.get(new URL(photo).pathname)).status).toBe(404);
      await ctx.http.patch(`${API}/posts/${postId}`).set(author.auth).send({ text: '' }).expect(400);
    });
  });

  describe('reactions and saves', () => {
    it('sets, changes and removes a reaction, with counts', async () => {
      let res = await ctx.http.put(`${API}/posts/${postId}/reaction`).set(reader.auth).send({ type: 'love' }).expect(200);
      expect(res.body).toEqual({ reactions: { love: 1 }, myReaction: 'love' });
      await ctx.http.put(`${API}/posts/${postId}/reaction`).set(author.auth).send({ type: 'love' }).expect(200);
      res = await ctx.http.put(`${API}/posts/${postId}/reaction`).set(reader.auth).send({ type: 'fire' }).expect(200);
      expect(res.body).toEqual({ reactions: { love: 1, fire: 1 }, myReaction: 'fire' });
      // Who reacted: most recent first, with each person's reaction.
      const who = await ctx.http.get(`${API}/posts/${postId}/reactions`).set(author.auth).expect(200);
      expect(who.body.map((r: { person: { id: string }; type: string }) => [r.person.id, r.type])).toEqual([
        [reader.id, 'fire'],
        [author.id, 'love'],
      ]);
      res = await ctx.http.delete(`${API}/posts/${postId}/reaction`).set(reader.auth).expect(200);
      expect(res.body).toEqual({ reactions: { love: 1 }, myReaction: null });
      await ctx.http.put(`${API}/posts/${postId}/reaction`).set(reader.auth).send({ type: 'angry' }).expect(400);
    });

    it('saves and unsaves; the "saved" view lists it', async () => {
      await ctx.http.put(`${API}/posts/${postId}/save`).set(reader.auth).expect(204);
      await ctx.http.put(`${API}/posts/${postId}/save`).set(reader.auth).expect(204);
      const saved = await ctx.http.get(`${API}/posts`).query({ view: 'saved' }).set(reader.auth).expect(200);
      expect(saved.body.items.map((p: { id: string; saved: boolean }) => [p.id, p.saved])).toEqual([[postId, true]]);
      await ctx.http.delete(`${API}/posts/${postId}/save`).set(reader.auth).expect(204);
      const after = await ctx.http.get(`${API}/posts`).query({ view: 'saved' }).set(reader.auth).expect(200);
      expect(after.body.items).toEqual([]);
    });
  });

  describe('comments', () => {
    let commentId: string;

    it('adds a comment, visible inside the post', async () => {
      const res = await ctx.http.post(`${API}/posts/${postId}/comments`).set(reader.auth).send({ text: 'Magnifique 😍' }).expect(201);
      expect(res.body).toMatchObject({ text: 'Magnifique 😍', postId, editedAt: null });
      expect(res.body.author.id).toBe(reader.id);
      commentId = res.body.id;
      const post = await ctx.http.get(`${API}/posts/${postId}`).set(author.auth).expect(200);
      expect(post.body.comments.map((c: { id: string }) => c.id)).toEqual([commentId]);
      const list = await ctx.http.get(`${API}/posts/${postId}/comments`).set(author.auth).expect(200);
      expect(list.body).toHaveLength(1);
    });

    it('refuses an empty or too long comment', async () => {
      await ctx.http.post(`${API}/posts/${postId}/comments`).set(reader.auth).send({ text: '  ' }).expect(400);
      await ctx.http.post(`${API}/posts/${postId}/comments`).set(reader.auth).send({ text: 'a'.repeat(501) }).expect(400);
    });

    it('only the comment author edits it', async () => {
      await ctx.http.patch(`${API}/posts/${postId}/comments/${commentId}`).set(author.auth).send({ text: 'x' }).expect(403);
      const res = await ctx.http.patch(`${API}/posts/${postId}/comments/${commentId}`).set(reader.auth).send({ text: 'Vraiment magnifique' }).expect(200);
      expect(res.body.text).toBe('Vraiment magnifique');
      expect(res.body.editedAt).toBeTruthy();
    });

    it('the post author may delete any comment on their post; a stranger may not', async () => {
      const stranger = await signUp(ctx, 'Stranger');
      const c = await ctx.http.post(`${API}/posts/${postId}/comments`).set(stranger.auth).send({ text: 'spam' }).expect(201);
      await ctx.http.delete(`${API}/posts/${postId}/comments/${commentId}`).set(stranger.auth).expect(403);
      await ctx.http.delete(`${API}/posts/${postId}/comments/${c.body.id}`).set(author.auth).expect(204);
      await ctx.http.delete(`${API}/posts/${postId}/comments/${commentId}`).set(reader.auth).expect(204);
      await ctx.http.delete(`${API}/posts/${postId}/comments/${commentId}`).set(reader.auth).expect(404);
    });
  });

  describe('blocking and deletion', () => {
    it('posts of a blocked member disappear from the feed', async () => {
      const troll = await signUp(ctx, 'Troll');
      const p = await ctx.http.post(`${API}/posts`).set(troll.auth).send({ text: 'troll' }).expect(201);
      await ctx.http.post(`${API}/users/${troll.id}/block`).set(reader.auth).expect(204);
      const feed = await ctx.http.get(`${API}/posts`).set(reader.auth).expect(200);
      expect(feed.body.items.map((x: { id: string }) => x.id)).not.toContain(p.body.id);
      await ctx.http.get(`${API}/posts/${p.body.id}`).set(reader.auth).expect(404);
      await ctx.http.post(`${API}/posts/${p.body.id}/comments`).set(reader.auth).send({ text: 'x' }).expect(404);
    });

    it('only the author deletes a post; its comments and reactions go with it', async () => {
      await ctx.http.delete(`${API}/posts/${postId}`).set(reader.auth).expect(403);
      await ctx.http.delete(`${API}/posts/${postId}`).set(author.auth).expect(204);
      await ctx.http.get(`${API}/posts/${postId}`).set(author.auth).expect(404);
      await ctx.http.delete(`${API}/posts/${postId}`).set(author.auth).expect(404);
    });
  });
});
