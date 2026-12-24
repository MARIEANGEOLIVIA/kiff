import { API, befriend, createTestApp, MP4, PNG, signUp, type TestContext, type TestUser, uploadImage } from './helpers.js';

describe('Media, stories, loops, events, album, reports (e2e)', () => {
  let ctx: TestContext;
  let me: TestUser;
  let friend: TestUser;
  let stranger: TestUser;

  beforeAll(async () => {
    ctx = await createTestApp();
    me = await signUp(ctx, 'Grace');
    friend = await signUp(ctx, 'Serge');
    stranger = await signUp(ctx, 'Awa');
    await befriend(ctx, me, friend);
  });
  afterAll(() => ctx.close());

  describe('media upload (local storage driver in tests, same code path as the S3 bucket)', () => {
    it('stores an image and serves it back', async () => {
      const res = await ctx.http.post(`${API}/media`).set(me.auth).attach('file', PNG, { filename: 'a.png', contentType: 'image/png' }).expect(201);
      expect(res.body).toMatchObject({ kind: 'image', mime: 'image/png', size: PNG.length });
      expect(res.body.url).toMatch(new RegExp(`/uploads/images/${me.id}/[0-9a-f-]+\\.png$`));
      const file = await ctx.http.get(new URL(res.body.url).pathname).expect(200);
      expect(file.headers['x-content-type-options']).toBe('nosniff');
    });

    it('stores a video', async () => {
      const res = await ctx.http.post(`${API}/media`).query({ kind: 'video' }).set(me.auth).attach('file', MP4, { filename: 'a.mp4', contentType: 'video/mp4' }).expect(201);
      expect(res.body).toMatchObject({ kind: 'video', mime: 'video/mp4' });
    });

    it('detects the real type: a script renamed .png is refused; the kind filter is enforced', async () => {
      await ctx.http
        .post(`${API}/media`)
        .set(me.auth)
        .attach('file', Buffer.from('<script>alert(1)</script>'), { filename: 'x.png', contentType: 'image/png' })
        .expect(400);
      await ctx.http.post(`${API}/media`).query({ kind: 'image' }).set(me.auth).attach('file', MP4, { filename: 'a.mp4', contentType: 'video/mp4' }).expect(400);
    });

    it('refuses a missing file, a too large image (10 MB) and anonymous uploads', async () => {
      await ctx.http.post(`${API}/media`).set(me.auth).expect(400);
      const big = Buffer.concat([PNG, Buffer.alloc(10 * 1024 * 1024 + 1)]);
      await ctx.http.post(`${API}/media`).set(me.auth).attach('file', big, { filename: 'big.png', contentType: 'image/png' }).expect(413);
      await ctx.http.post(`${API}/media`).attach('file', PNG, { filename: 'a.png', contentType: 'image/png' }).expect(401);
    });
  });

  describe('stories', () => {
    let storyId: string;

    it('publishes a story, visible to me and my friends only', async () => {
      const photo = await uploadImage(ctx, me);
      const res = await ctx.http.post(`${API}/stories`).set(me.auth).send({ photo }).expect(201);
      expect(res.body).toMatchObject({ photo, seen: false });
      storyId = res.body.id;
      const mine = await ctx.http.get(`${API}/stories`).set(me.auth).expect(200);
      expect(mine.body.map((s: { id: string }) => s.id)).toEqual([storyId]);
      const friends = await ctx.http.get(`${API}/stories`).set(friend.auth).expect(200);
      expect(friends.body.map((s: { id: string }) => s.id)).toEqual([storyId]);
      const others = await ctx.http.get(`${API}/stories`).set(stranger.auth).expect(200);
      expect(others.body).toEqual([]);
    });

    it('marks a story as seen (friends only)', async () => {
      await ctx.http.put(`${API}/stories/${storyId}/view`).set(friend.auth).expect(204);
      const res = await ctx.http.get(`${API}/stories`).set(friend.auth).expect(200);
      expect(res.body[0].seen).toBe(true);
      await ctx.http.put(`${API}/stories/${storyId}/view`).set(stranger.auth).expect(404);
    });

    it('only the author deletes it', async () => {
      await ctx.http.delete(`${API}/stories/${storyId}`).set(friend.auth).expect(403);
      await ctx.http.delete(`${API}/stories/${storyId}`).set(me.auth).expect(204);
      await ctx.http.delete(`${API}/stories/${storyId}`).set(me.auth).expect(404);
    });
  });

  describe('loops', () => {
    let loopId: string;
    let videoUrl: string;

    it('publishes a video loop', async () => {
      const up = await ctx.http.post(`${API}/media`).set(me.auth).attach('file', MP4, { filename: 'a.mp4', contentType: 'video/mp4' }).expect(201);
      videoUrl = up.body.url;
      const res = await ctx.http.post(`${API}/loops`).set(me.auth).send({ kind: 'video', src: videoUrl, caption: 'Quelle soirée 🔥' }).expect(201);
      expect(res.body).toMatchObject({ kind: 'video', src: videoUrl, caption: 'Quelle soirée 🔥', sound: 'Son original · Grace', likes: 0, liked: false, saved: false, views: 0 });
      loopId = res.body.id;
    });

    it('refuses a video loop whose file is an image, or someone else’s upload', async () => {
      const img = await uploadImage(ctx, me);
      await ctx.http.post(`${API}/loops`).set(me.auth).send({ kind: 'video', src: img }).expect(400);
      await ctx.http.post(`${API}/loops`).set(friend.auth).send({ kind: 'video', src: videoUrl }).expect(400);
      const ok = await ctx.http.post(`${API}/loops`).set(me.auth).send({ kind: 'image', src: img }).expect(201);
      await ctx.http.delete(`${API}/loops/${ok.body.id}`).set(me.auth).expect(204);
    });

    it('publishes a loop with music, named under the loop, and refuses an unknown song or someone else’s stickers', async () => {
      const img = await uploadImage(ctx, me);
      const song = {
        source: 'catalog',
        title: 'Tchiki',
        artist: 'Aya Nakamura',
        url: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/a2/36/mzaf_1.plus.aac.p.m4a',
        cover: null,
      };
      const res = await ctx.http.post(`${API}/loops`).set(me.auth).send({ kind: 'image', src: img, music: song }).expect(201);
      expect(res.body).toMatchObject({ music: song, sound: 'Tchiki · Aya Nakamura' });
      await ctx.http.post(`${API}/loops`).set(me.auth).send({ kind: 'image', src: img, music: { ...song, url: 'https://evil.example/a.m4a' } }).expect(400);
      await ctx.http.delete(`${API}/loops/${res.body.id}`).set(me.auth).expect(204);

      const theirs = await uploadImage(ctx, friend);
      await ctx.http.post(`${API}/loops`).set(me.auth).send({ kind: 'video', src: videoUrl, edit: { overlay: theirs } }).expect(400);
    });

    it('lists, likes, unlikes, saves and counts views', async () => {
      const list = await ctx.http.get(`${API}/loops`).set(friend.auth).expect(200);
      expect(list.body.items.map((l: { id: string }) => l.id)).toEqual([loopId]);
      expect((await ctx.http.put(`${API}/loops/${loopId}/like`).set(friend.auth).expect(200)).body).toEqual({ likes: 1, liked: true });
      expect((await ctx.http.put(`${API}/loops/${loopId}/like`).set(friend.auth).expect(200)).body).toEqual({ likes: 1, liked: true });
      expect((await ctx.http.delete(`${API}/loops/${loopId}/like`).set(friend.auth).expect(200)).body).toEqual({ likes: 0, liked: false });
      await ctx.http.put(`${API}/loops/${loopId}/save`).set(friend.auth).expect(204);
      await ctx.http.post(`${API}/loops/${loopId}/view`).set(friend.auth).expect(204);
      const saved = await ctx.http.get(`${API}/loops`).query({ view: 'saved' }).set(friend.auth).expect(200);
      expect(saved.body.items[0]).toMatchObject({ id: loopId, saved: true, views: 1 });
      await ctx.http.delete(`${API}/loops/${loopId}/save`).set(friend.auth).expect(204);
    });

    it('comments: anyone posts, author of the comment or of the loop deletes', async () => {
      const c1 = await ctx.http.post(`${API}/loops/${loopId}/comments`).set(friend.auth).send({ text: ' Trop bien ! ' }).expect(201);
      expect(c1.body).toMatchObject({ text: 'Trop bien !', author: { id: friend.id } });
      const c2 = await ctx.http.post(`${API}/loops/${loopId}/comments`).set(stranger.auth).send({ text: 'Bravo' }).expect(201);
      await ctx.http.post(`${API}/loops/${loopId}/comments`).set(friend.auth).send({ text: '  ' }).expect(400);
      const list = await ctx.http.get(`${API}/loops/${loopId}/comments`).set(me.auth).expect(200);
      expect(list.body.map((c: { id: string }) => c.id)).toEqual([c1.body.id, c2.body.id]);
      const loops = await ctx.http.get(`${API}/loops`).set(me.auth).expect(200);
      expect(loops.body.items[0]).toMatchObject({ id: loopId, comments: 2 });
      await ctx.http.delete(`${API}/loops/${loopId}/comments/${c1.body.id}`).set(stranger.auth).expect(403);
      await ctx.http.delete(`${API}/loops/${loopId}/comments/${c1.body.id}`).set(friend.auth).expect(204);
      await ctx.http.delete(`${API}/loops/${loopId}/comments/${c2.body.id}`).set(me.auth).expect(204);
      expect((await ctx.http.get(`${API}/loops/${loopId}/comments`).set(me.auth).expect(200)).body).toEqual([]);
    });

    it('lists the loops of one member', async () => {
      const res = await ctx.http.get(`${API}/loops`).query({ view: 'user', userId: me.id }).set(stranger.auth).expect(200);
      expect(res.body.items.map((l: { id: string }) => l.id)).toEqual([loopId]);
      const none = await ctx.http.get(`${API}/loops`).query({ view: 'user', userId: friend.id }).set(stranger.auth).expect(200);
      expect(none.body.items).toEqual([]);
    });

    it('edits the caption (author only)', async () => {
      await ctx.http.patch(`${API}/loops/${loopId}`).set(friend.auth).send({ caption: 'x' }).expect(403);
      const res = await ctx.http.patch(`${API}/loops/${loopId}`).set(me.auth).send({ caption: 'Nouvelle légende' }).expect(200);
      expect(res.body.caption).toBe('Nouvelle légende');
      await ctx.http.patch(`${API}/loops/${loopId}`).set(me.auth).send({ caption: 'a'.repeat(301) }).expect(400);
    });

    it('deletes the loop and its video file', async () => {
      await ctx.http.delete(`${API}/loops/${loopId}`).set(friend.auth).expect(403);
      await ctx.http.delete(`${API}/loops/${loopId}`).set(me.auth).expect(204);
      expect((await ctx.http.get(new URL(videoUrl).pathname)).status).toBe(404);
    });
  });

  describe('events', () => {
    let eventId: string;
    const inTwoDays = () => new Date(Date.now() + 2 * 24 * 3600 * 1000).toISOString();

    it('creates an event; the organizer is going', async () => {
      const cover = await uploadImage(ctx, me);
      const res = await ctx.http.post(`${API}/events`).set(me.auth).send({ title: 'Pique-nique', startsAt: inTwoDays(), place: 'Kigali', description: 'Venez !', cover }).expect(201);
      expect(res.body).toMatchObject({ title: 'Pique-nique', place: 'Kigali', cover, going: 1, interested: 0, myRsvp: 'going' });
      eventId = res.body.id;
    });

    it('accepts a timestamp in ms; refuses a past date, a short title, a missing place', async () => {
      const ok = await ctx.http.post(`${API}/events`).set(me.auth).send({ title: 'Concert', startsAt: Date.now() + 3600_000, place: 'Accra' }).expect(201);
      await ctx.http.delete(`${API}/events/${ok.body.id}`).set(me.auth).expect(204);
      await ctx.http.post(`${API}/events`).set(me.auth).send({ title: 'Passé', startsAt: Date.now() - 3600_000, place: 'Accra' }).expect(400);
      await ctx.http.post(`${API}/events`).set(me.auth).send({ title: 'ab', startsAt: inTwoDays(), place: 'Accra' }).expect(400);
      await ctx.http.post(`${API}/events`).set(me.auth).send({ title: 'Sans lieu', startsAt: inTwoDays() }).expect(400);
    });

    it('RSVPs: going, interested, cancel', async () => {
      let res = await ctx.http.put(`${API}/events/${eventId}/rsvp`).set(friend.auth).send({ status: 'interested' }).expect(200);
      expect(res.body).toMatchObject({ going: 1, interested: 1, myRsvp: 'interested' });
      res = await ctx.http.put(`${API}/events/${eventId}/rsvp`).set(friend.auth).send({ status: 'going' }).expect(200);
      expect(res.body).toMatchObject({ going: 2, interested: 0, myRsvp: 'going' });
      res = await ctx.http.delete(`${API}/events/${eventId}/rsvp`).set(friend.auth).expect(200);
      expect(res.body).toMatchObject({ going: 1, myRsvp: null });
      await ctx.http.put(`${API}/events/${eventId}/rsvp`).set(friend.auth).send({ status: 'maybe' }).expect(400);
    });

    it('lists events (all / upcoming / past)', async () => {
      const all = await ctx.http.get(`${API}/events`).set(friend.auth).expect(200);
      expect(all.body.map((e: { id: string }) => e.id)).toContain(eventId);
      const past = await ctx.http.get(`${API}/events`).query({ scope: 'past' }).set(friend.auth).expect(200);
      expect(past.body).toEqual([]);
    });

    it('edits (organizer only)', async () => {
      await ctx.http.patch(`${API}/events/${eventId}`).set(friend.auth).send({ title: 'Hack' }).expect(403);
      const res = await ctx.http.patch(`${API}/events/${eventId}`).set(me.auth).send({ title: 'Grand pique-nique', cover: null }).expect(200);
      expect(res.body).toMatchObject({ title: 'Grand pique-nique', cover: null });
    });

    it('deletes (organizer only)', async () => {
      await ctx.http.delete(`${API}/events/${eventId}`).set(friend.auth).expect(403);
      await ctx.http.delete(`${API}/events/${eventId}`).set(me.auth).expect(204);
      await ctx.http.get(`${API}/events/${eventId}`).set(me.auth).expect(404);
    });
  });

  describe('album', () => {
    let ids: string[];

    it('adds photos to my album', async () => {
      const srcs = [await uploadImage(ctx, me), await uploadImage(ctx, me)];
      const res = await ctx.http.post(`${API}/album`).set(me.auth).send({ srcs }).expect(201);
      expect(res.body.map((p: { src: string }) => p.src)).toEqual(srcs);
      ids = res.body.map((p: { id: string }) => p.id);
    });

    it('lists my album; friends may see it, strangers may not', async () => {
      const mine = await ctx.http.get(`${API}/album`).set(me.auth).expect(200);
      expect(mine.body).toHaveLength(2);
      await ctx.http.get(`${API}/album`).query({ userId: me.id }).set(friend.auth).expect(200);
      await ctx.http.get(`${API}/album`).query({ userId: me.id }).set(stranger.auth).expect(403);
    });

    it('refuses empty lists and external URLs', async () => {
      await ctx.http.post(`${API}/album`).set(me.auth).send({ srcs: [] }).expect(400);
      await ctx.http.post(`${API}/album`).set(me.auth).send({ srcs: ['https://evil.example/x.jpg'] }).expect(400);
    });

    it('deletes a photo (owner only) and its file', async () => {
      const list = await ctx.http.get(`${API}/album`).set(me.auth).expect(200);
      const target = list.body.find((p: { id: string }) => p.id === ids[0]);
      await ctx.http.delete(`${API}/album/${ids[0]}`).set(friend.auth).expect(403);
      await ctx.http.delete(`${API}/album/${ids[0]}`).set(me.auth).expect(204);
      expect((await ctx.http.get(new URL(target.src).pathname)).status).toBe(404);
      const after = await ctx.http.get(`${API}/album`).set(me.auth).expect(200);
      expect(after.body.map((p: { id: string }) => p.id)).toEqual([ids[1]]);
    });
  });

  describe('reports', () => {
    it('reports a post, a member, and a technical problem', async () => {
      const r1 = await ctx.http.post(`${API}/reports`).set(friend.auth).send({ targetType: 'POST', targetId: 'some-post-id', reason: 'SPAM', details: 'pub' }).expect(201);
      expect(r1.body).toMatchObject({ status: 'received' });
      await ctx.http.post(`${API}/reports`).set(friend.auth).send({ targetType: 'USER', targetId: me.username, reason: 'IMPERSONATION' }).expect(201);
      await ctx.http
        .post(`${API}/reports`)
        .set(friend.auth)
        .send({ targetType: 'PROBLEM', reason: 'BUG', details: 'Le bouton ne marche pas', context: { url: '/home', viewport: '390×844' } })
        .expect(201);
    });

    it('validates reports', async () => {
      await ctx.http.post(`${API}/reports`).set(friend.auth).send({ targetType: 'POST', reason: 'SPAM' }).expect(400);
      await ctx.http.post(`${API}/reports`).set(friend.auth).send({ targetType: 'PROBLEM', reason: 'BUG' }).expect(400);
      await ctx.http.post(`${API}/reports`).set(friend.auth).send({ targetType: 'NOPE', targetId: 'x', reason: 'SPAM' }).expect(400);
      await ctx.http.post(`${API}/reports`).send({ targetType: 'POST', targetId: 'x', reason: 'SPAM' }).expect(401);
    });
  });
});
