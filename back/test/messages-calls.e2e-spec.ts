import { randomUUID } from 'node:crypto';
import type { RealtimeEvent } from '../src/realtime/realtime.service.js';
import { API, MP4, befriend, createTestApp, signUp, type TestContext, type TestUser, uploadImage } from './helpers.js';

describe('Messages and calls (e2e)', () => {
  let ctx: TestContext;
  let awa: TestUser;
  let kofi: TestUser;
  let stranger: TestUser;
  let realtime: import('../src/realtime/realtime.service.js').RealtimeService;

  /** Opens a realtime stream for the member, as the front does, and collects what it receives. */
  const listen = (user: TestUser) => {
    const events: RealtimeEvent[] = [];
    const subject = realtime.connect(user.id);
    subject.subscribe((e) => events.push(e));
    return { events, close: () => realtime.disconnect(user.id, subject) };
  };

  beforeAll(async () => {
    ctx = await createTestApp();
    const { RealtimeService } = await import('../src/realtime/realtime.service.js');
    realtime = ctx.app.get(RealtimeService);
    awa = await signUp(ctx, 'Awa');
    kofi = await signUp(ctx, 'Kofi');
    stranger = await signUp(ctx, 'Ines');
    await befriend(ctx, awa, kofi);
  });
  afterAll(() => ctx.close());

  describe('messages', () => {

    it('sends a message to a friend, pushes it live, and counts it as unread', async () => {
      const kofiStream = listen(kofi);
      const res = await ctx.http.post(`${API}/messages/${kofi.id}`).set(awa.auth).send({ text: '  Salut Kofi !  ' }).expect(201);
      expect(res.body).toMatchObject({ from: awa.id, to: kofi.id, kind: 'text', text: 'Salut Kofi !', photo: null, readAt: null });
      expect(kofiStream.events).toEqual([{ type: 'message', data: expect.objectContaining({ id: res.body.id, text: 'Salut Kofi !' }) }]);
      kofiStream.close();

      expect((await ctx.http.get(`${API}/messages/unread`).set(kofi.auth).expect(200)).body).toEqual({ count: 1, groups: 0 });
      const list = await ctx.http.get(`${API}/messages`).set(kofi.auth).expect(200);
      expect(list.body).toHaveLength(1);
      expect(list.body[0]).toMatchObject({ person: { id: awa.id }, unread: 1, online: false, last: { text: 'Salut Kofi !' } });
    });

    it('sends a photo, pages the thread newest first, and marks it read with a receipt', async () => {
      const photo = await uploadImage(ctx, kofi);
      await ctx.http.post(`${API}/messages/${awa.id}`).set(kofi.auth).send({ photo }).expect(201);
      const thread = await ctx.http.get(`${API}/messages/${awa.id}`).query({ limit: 1 }).set(kofi.auth).expect(200);
      expect(thread.body).toMatchObject({ person: { id: awa.id }, canMessage: true, items: [{ photo, from: kofi.id }] });
      expect(thread.body.nextCursor).toBeTruthy();
      const older = await ctx.http.get(`${API}/messages/${awa.id}`).query({ cursor: thread.body.nextCursor }).set(kofi.auth).expect(200);
      expect(older.body.items.map((m: { text: string }) => m.text)).toEqual(['Salut Kofi !']);

      const awaStream = listen(awa);
      expect((await ctx.http.put(`${API}/messages/${awa.id}/read`).set(kofi.auth).expect(200)).body).toEqual({ read: 1 });
      expect(awaStream.events).toEqual([{ type: 'read', data: expect.objectContaining({ by: kofi.id }) }]);
      awaStream.close();
      expect((await ctx.http.get(`${API}/messages/unread`).set(kofi.auth).expect(200)).body).toEqual({ count: 0, groups: 0 });
    });

    it('refuses empty messages, outside URLs, non-friends and anonymous calls', async () => {
      await ctx.http.post(`${API}/messages/${kofi.id}`).set(awa.auth).send({ text: '   ' }).expect(400);
      await ctx.http.post(`${API}/messages/${kofi.id}`).set(awa.auth).send({ photo: 'https://evil.example/x.png' }).expect(400);
      await ctx.http.post(`${API}/messages/${stranger.id}`).set(awa.auth).send({ text: 'Coucou' }).expect(403);
      await ctx.http.post(`${API}/messages/${awa.id}`).set(awa.auth).send({ text: 'Moi' }).expect(400);
      await ctx.http.get(`${API}/messages`).expect(401);
    });

    it('sends a sticker on its own (text ignored), refuses unknown ids and strangers', async () => {
      const sent = await ctx.http.post(`${API}/messages/${kofi.id}`).set(awa.auth).send({ sticker: 'love', text: 'ignoré' }).expect(201);
      expect(sent.body).toMatchObject({ from: awa.id, to: kofi.id, sticker: 'love', text: '', photo: null });
      await ctx.http.post(`${API}/messages/${kofi.id}`).set(awa.auth).send({ sticker: '<script>' }).expect(400);
      await ctx.http.post(`${API}/messages/${stranger.id}`).set(awa.auth).send({ sticker: 'love' }).expect(403);
    });

    it('makes custom stickers from own images, sends them, saves a received one, deletes one', async () => {
      const image = await uploadImage(ctx, awa);
      const created = await ctx.http.post(`${API}/stickers`).set(awa.auth).send({ image }).expect(201);
      expect(created.body).toMatchObject({ url: image });
      // Same image twice: the same sticker.
      expect((await ctx.http.post(`${API}/stickers`).set(awa.auth).send({ image }).expect(201)).body.id).toBe(created.body.id);
      // Someone else's upload is refused.
      await ctx.http.post(`${API}/stickers`).set(kofi.auth).send({ image }).expect(400);
      expect((await ctx.http.get(`${API}/stickers`).set(awa.auth).expect(200)).body).toHaveLength(1);

      const sent = await ctx.http.post(`${API}/messages/${kofi.id}`).set(awa.auth).send({ customStickerId: created.body.id }).expect(201);
      expect(sent.body).toMatchObject({ sticker: 'custom', stickerUrl: image });
      await ctx.http.post(`${API}/messages/${awa.id}`).set(kofi.auth).send({ customStickerId: created.body.id }).expect(404);

      // Kofi keeps the sticker he received.
      const kept = await ctx.http.post(`${API}/stickers`).set(kofi.auth).send({ fromMessageId: sent.body.id }).expect(201);
      expect(kept.body.url).toBe(image);
      await ctx.http.post(`${API}/stickers`).set(stranger.auth).send({ fromMessageId: sent.body.id }).expect(404);

      await ctx.http.delete(`${API}/stickers/${created.body.id}`).set(awa.auth).expect(204);
      expect((await ctx.http.get(`${API}/stickers`).set(awa.auth).expect(200)).body).toEqual([]);
      await ctx.http.delete(`${API}/stickers/${kept.body.id}`).set(awa.auth).expect(404);
    });

    it('makes video stickers from own short videos, sends them and keeps a received one as a video', async () => {
      const video = (await ctx.http.post(`${API}/media`).query({ kind: 'video' }).set(awa.auth).attach('file', MP4, { filename: 'a.mp4', contentType: 'video/mp4' }).expect(201)).body.url;
      const image = await uploadImage(ctx, awa);
      // An image is not a video, and only one source at a time.
      await ctx.http.post(`${API}/stickers`).set(awa.auth).send({ video: image }).expect(400);
      await ctx.http.post(`${API}/stickers`).set(awa.auth).send({ video, image }).expect(400);
      // Edits are for videos only, and the cut stays under 10 s once sped up or slowed down.
      await ctx.http.post(`${API}/stickers`).set(awa.auth).send({ image, edit: { square: true } }).expect(400);
      await ctx.http.post(`${API}/stickers`).set(awa.auth).send({ video, edit: { start: 0, end: 8, speed: 0.5 } }).expect(400);
      // Without Cloudinary (tests), the edits cannot be applied: the sticker keeps the original video.
      const edited = (await ctx.http.post(`${API}/stickers`).set(awa.auth).send({ video, edit: { end: 6, square: true, muted: true } }).expect(201)).body;
      expect(edited).toMatchObject({ url: video, kind: 'video' });
      const created = (await ctx.http.post(`${API}/stickers`).set(awa.auth).send({ video }).expect(201)).body;
      expect(created).toMatchObject({ url: video, kind: 'video' });

      const sent = (await ctx.http.post(`${API}/messages/${kofi.id}`).set(awa.auth).send({ customStickerId: created.id }).expect(201)).body;
      expect(sent).toMatchObject({ sticker: 'custom-video', stickerUrl: video });
      const kept = (await ctx.http.post(`${API}/stickers`).set(kofi.auth).send({ fromMessageId: sent.id }).expect(201)).body;
      expect(kept).toMatchObject({ url: video, kind: 'video' });
    });

    it('replies to a particular message, edits and deletes (for everyone or for me), live on both sides', async () => {
      const kofiStream = listen(kofi);
      const send = (from: TestUser, to: TestUser, body: object) => ctx.http.post(`${API}/messages/${to.id}`).set(from.auth).send(body);
      const first = (await send(kofi, awa, { text: 'On se voit samedi ?' }).expect(201)).body;
      const reply = (await send(awa, kofi, { text: 'Oui !', replyToId: first.id }).expect(201)).body;
      expect(reply.replyTo).toMatchObject({ id: first.id, from: kofi.id, text: 'On se voit samedi ?', deleted: false });
      // A message of another conversation cannot be replied to.
      await send(awa, kofi, { text: 'x', replyToId: randomUUID() }).expect(404);

      // Edit: own messages only, live for the friend.
      const edited = (await ctx.http.patch(`${API}/messages/item/${reply.id}`).set(awa.auth).send({ text: 'Oui, à 15 h !' }).expect(200)).body;
      expect(edited).toMatchObject({ text: 'Oui, à 15 h !', replyTo: { id: first.id } });
      expect(edited.editedAt).toBeTruthy();
      expect(kofiStream.events.at(-1)).toMatchObject({ type: 'message_update', data: { id: reply.id, text: 'Oui, à 15 h !' } });
      await ctx.http.patch(`${API}/messages/item/${first.id}`).set(awa.auth).send({ text: 'Pirate' }).expect(403);
      await ctx.http.patch(`${API}/messages/item/${reply.id}`).set(awa.auth).send({ text: '  ' }).expect(400);

      // Delete for everyone: « Message supprimé » stays, the reply preview says so.
      await ctx.http.delete(`${API}/messages/item/${first.id}`).query({ scope: 'all' }).set(awa.auth).expect(403);
      const gone = (await ctx.http.delete(`${API}/messages/item/${first.id}`).query({ scope: 'all' }).set(kofi.auth).expect(200)).body;
      expect(gone).toMatchObject({ id: first.id, deleted: true, text: '' });
      const thread = (await ctx.http.get(`${API}/messages/${kofi.id}`).set(awa.auth).expect(200)).body.items;
      expect(thread.find((m: { id: string }) => m.id === reply.id).replyTo).toMatchObject({ deleted: true, text: '' });
      await send(awa, kofi, { text: 'x', replyToId: first.id }).expect(400);

      // Delete for me: gone on my side only.
      await ctx.http.delete(`${API}/messages/item/${reply.id}`).set(kofi.auth).expect(200);
      const kofiThread = (await ctx.http.get(`${API}/messages/${awa.id}`).set(kofi.auth).expect(200)).body.items;
      expect(kofiThread.some((m: { id: string }) => m.id === reply.id)).toBe(false);
      const awaThread = (await ctx.http.get(`${API}/messages/${kofi.id}`).set(awa.auth).expect(200)).body.items;
      expect(awaThread.some((m: { id: string }) => m.id === reply.id)).toBe(true);
      await ctx.http.delete(`${API}/messages/item/${reply.id}`).set(stranger.auth).expect(404);
      kofiStream.close();
    });

    it('hides the conversation once a member is blocked', async () => {
      const victor = await signUp(ctx, 'Victor');
      await befriend(ctx, awa, victor);
      await ctx.http.post(`${API}/messages/${victor.id}`).set(awa.auth).send({ text: 'Hello' }).expect(201);
      await ctx.http.post(`${API}/users/${awa.username}/block`).set(victor.auth).expect((r) => expect([200, 201, 204]).toContain(r.status));
      const list = await ctx.http.get(`${API}/messages`).set(awa.auth).expect(200);
      expect(list.body.map((c: { person: { id: string } }) => c.person.id)).not.toContain(victor.id);
      await ctx.http.get(`${API}/messages/${victor.id}`).set(awa.auth).expect(404);
    });
  });

  describe('realtime stream (GET /realtime)', () => {
    it('streams a new message over Server-Sent Events, and refuses anonymous clients', async () => {
      await ctx.http.get(`${API}/realtime`).expect(401);
      const server = ctx.app.getHttpServer();
      await new Promise<void>((resolve) => server.listen(0, resolve));
      const { port } = server.address() as { port: number };
      const abort = new AbortController();
      try {
        const res = await fetch(`http://127.0.0.1:${port}${API}/realtime`, { headers: { Authorization: kofi.auth.Authorization }, signal: abort.signal });
        expect(res.status).toBe(200);
        expect(res.headers.get('content-type')).toContain('text/event-stream');
        const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
        await new Promise((r) => setTimeout(r, 50));
        await ctx.http.post(`${API}/messages/${kofi.id}`).set(awa.auth).send({ text: 'En direct' }).expect(201);
        let received = '';
        while (!received.includes('En direct')) {
          const { value, done } = await reader.read();
          if (done) break;
          received += value;
        }
        expect(received).toMatch(/event: message\n(id: \d+\n)?data: \{.*"text":"En direct"/);
      } finally {
        abort.abort();
        await new Promise((r) => server.close(r));
      }
    });
  });

  describe('calls', () => {
    const signal = (from: TestUser, body: Record<string, unknown>) => ctx.http.post(`${API}/calls/signal`).set(from.auth).send(body);

    it('gives STUN servers', async () => {
      const res = await ctx.http.get(`${API}/calls/ice-servers`).set(awa.auth).expect(200);
      expect(res.body.iceServers[0].urls[0]).toMatch(/^stun:/);
    });

    it('logs a missed call when the friend is offline', async () => {
      const res = await signal(awa, { to: kofi.id, callId: randomUUID(), type: 'invite', media: 'audio' }).expect(200);
      expect(res.body).toEqual({ status: 'offline' });
      const thread = await ctx.http.get(`${API}/messages/${kofi.id}`).set(awa.auth).expect(200);
      expect(thread.body.items[0]).toMatchObject({ kind: 'call', from: awa.id, call: { media: 'audio', status: 'missed', seconds: 0 } });
    });

    it('rings, relays offer, answer and ICE between the two members, then logs the ended call', async () => {
      const kofiStream = listen(kofi);
      const awaStream = listen(awa);
      const callId = randomUUID();

      expect((await signal(awa, { to: kofi.id, callId, type: 'invite', media: 'video' }).expect(200)).body).toEqual({ status: 'ringing' });
      expect(kofiStream.events.at(-1)).toMatchObject({ type: 'call', data: { type: 'invite', callId, from: awa.id, media: 'video', caller: { id: awa.id } } });

      // Busy: someone else calling Kofi during the call.
      const nadia = await signUp(ctx, 'Nadia');
      await befriend(ctx, nadia, kofi);
      expect((await signal(nadia, { to: kofi.id, callId: randomUUID(), type: 'invite', media: 'audio' }).expect(200)).body).toEqual({ status: 'busy' });

      await signal(kofi, { to: awa.id, callId, type: 'accept' }).expect(200);
      expect(awaStream.events.at(-1)).toMatchObject({ data: { type: 'accept', callId, from: kofi.id } });
      await signal(awa, { to: kofi.id, callId, type: 'offer', data: { type: 'offer', sdp: 'v=0' } }).expect(200);
      expect(kofiStream.events.at(-1)).toMatchObject({ data: { type: 'offer', data: { sdp: 'v=0' } } });
      await signal(kofi, { to: awa.id, callId, type: 'answer', data: { type: 'answer', sdp: 'v=0' } }).expect(200);
      await signal(kofi, { to: awa.id, callId, type: 'ice', data: { candidate: 'candidate:1' } }).expect(200);
      expect(awaStream.events.at(-1)).toMatchObject({ data: { type: 'ice', data: { candidate: 'candidate:1' } } });

      await signal(kofi, { to: awa.id, callId, type: 'end' }).expect(200);
      expect(awaStream.events.at(-1)).toMatchObject({ type: 'message', data: { kind: 'call', call: { media: 'video', status: 'ended' } } });
      // A late candidate after the hang-up is ignored.
      expect((await signal(awa, { to: kofi.id, callId, type: 'ice', data: {} }).expect(200)).body).toEqual({ status: 'ended' });
      kofiStream.close();
      awaStream.close();
    });

    it('logs a declined call, and refuses strangers and members outside the call', async () => {
      const kofiStream = listen(kofi);
      const callId = randomUUID();
      await signal(awa, { to: kofi.id, callId, type: 'invite', media: 'audio' }).expect(200);
      await signal(stranger, { to: awa.id, callId, type: 'accept' }).expect(404);
      await signal(kofi, { to: awa.id, callId, type: 'decline' }).expect(200);
      const thread = await ctx.http.get(`${API}/messages/${kofi.id}`).set(awa.auth).expect(200);
      expect(thread.body.items[0]).toMatchObject({ kind: 'call', call: { status: 'declined' } });
      kofiStream.close();

      const strangerStream = listen(stranger);
      await signal(awa, { to: stranger.id, callId: randomUUID(), type: 'invite', media: 'audio' }).expect(403);
      expect(strangerStream.events).toEqual([]);
      strangerStream.close();
    });
  });

  describe('voice notes', () => {
    let lea: TestUser;
    let sam: TestUser;
    beforeAll(async () => {
      lea = await signUp(ctx, 'Lea');
      sam = await signUp(ctx, 'Sam');
      await befriend(ctx, lea, sam);
    });

    it('sends a voice note: audio upload (WebM or MP4 from the recorder) with its length', async () => {
      const webm = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(64, 2)]);
      const up = await ctx.http
        .post(`${API}/media`)
        .query({ kind: 'audio' })
        .set(lea.auth)
        .attach('file', webm, { filename: 'note.webm', contentType: 'audio/webm' })
        .expect(201);
      expect(up.body).toMatchObject({ kind: 'audio', mime: 'audio/webm' });
      expect(up.body.url).toContain('/audios/');

      const m4a = await ctx.http.post(`${API}/media`).query({ kind: 'audio' }).set(lea.auth).attach('file', MP4, { filename: 'note.m4a' }).expect(201);
      expect(m4a.body).toMatchObject({ kind: 'audio', mime: 'audio/mp4' });

      const res = await ctx.http.post(`${API}/messages/${sam.id}`).set(lea.auth).send({ audio: up.body.url, audioSeconds: 7 }).expect(201);
      expect(res.body).toMatchObject({ audio: up.body.url, audioSeconds: 7, text: '' });
      await ctx.http.post(`${API}/messages/${sam.id}`).set(lea.auth).send({ audio: up.body.url, audioSeconds: 999 }).expect(400);
      // Audio files are only accepted as voice notes, not as photos or loops.
      const mp3 = Buffer.concat([Buffer.from('ID3'), Buffer.alloc(64, 3)]);
      await ctx.http.post(`${API}/media`).set(lea.auth).attach('file', mp3, { filename: 'x.mp3' }).expect(400);
    });
  });

  describe('story replies', () => {
    it('replies or reacts to a friend story: it arrives as a message with the story photo', async () => {
      const photo = await uploadImage(ctx, kofi);
      const story = await ctx.http.post(`${API}/stories`).set(kofi.auth).send({ photo }).expect(201);
      const kofiStream = listen(kofi);

      const reply = await ctx.http.post(`${API}/stories/${story.body.id}/reply`).set(awa.auth).send({ text: '  Trop belle !  ' }).expect(201);
      expect(reply.body).toMatchObject({ from: awa.id, to: kofi.id, text: 'Trop belle !', story: { id: story.body.id, photo, reaction: false } });
      const react = await ctx.http.post(`${API}/stories/${story.body.id}/reply`).set(awa.auth).send({ reaction: '🔥' }).expect(201);
      expect(react.body).toMatchObject({ text: '🔥', story: { id: story.body.id, reaction: true } });
      expect(kofiStream.events.filter((e) => e.type === 'message')).toHaveLength(2);
      kofiStream.close();

      const thread = await ctx.http.get(`${API}/messages/${awa.id}`).set(kofi.auth).expect(200);
      expect(thread.body.items[0]).toMatchObject({ text: '🔥', story: { photo } });

      // Not twice, not empty, not an unknown emoji, not one's own story, not a stranger.
      await ctx.http.post(`${API}/stories/${story.body.id}/reply`).set(awa.auth).send({ text: 'a', reaction: '🔥' }).expect(400);
      await ctx.http.post(`${API}/stories/${story.body.id}/reply`).set(awa.auth).send({ text: '   ' }).expect(400);
      await ctx.http.post(`${API}/stories/${story.body.id}/reply`).set(awa.auth).send({ reaction: '💩' }).expect(400);
      await ctx.http.post(`${API}/stories/${story.body.id}/reply`).set(kofi.auth).send({ text: 'moi' }).expect(400);
      await ctx.http.post(`${API}/stories/${story.body.id}/reply`).set(stranger.auth).send({ text: 'salut' }).expect(403);
      await ctx.http.post(`${API}/stories/${randomUUID()}/reply`).set(awa.auth).send({ text: 'salut' }).expect(404);
    });
  });
});
