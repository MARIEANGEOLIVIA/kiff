import type { RealtimeEvent } from '../src/realtime/realtime.service.js';
import { API, befriend, createTestApp, signUp, type TestContext, type TestUser } from './helpers.js';

describe('Kiff Live (e2e)', () => {
  let ctx: TestContext;
  let awa: TestUser;
  let kofi: TestUser;
  let stranger: TestUser;
  let realtime: import('../src/realtime/realtime.service.js').RealtimeService;

  const listen = (user: TestUser) => {
    const events: RealtimeEvent[] = [];
    const subject = realtime.connect(user.id);
    subject.subscribe((e) => events.push(e));
    return { events, close: () => realtime.disconnect(user.id, subject) };
  };
  const live = (events: RealtimeEvent[], type: string) => events.filter((e) => e.type === 'live' && (e.data as { type: string }).type === type);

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

  it('starts a live, lets a friend watch, relays signals, comments and reactions, then ends it', async () => {
    const awaStream = listen(awa);
    const kofiStream = listen(kofi);

    const started = await ctx.http.post(`${API}/lives`).set(awa.auth).send({ title: ' Soirée kiff ' }).expect(201);
    expect(started.body).toMatchObject({ host: { id: awa.id }, title: 'Soirée kiff', viewers: 0 });
    const id = started.body.id;
    expect(live(kofiStream.events, 'started')).toHaveLength(1);
    expect((await ctx.http.get(`${API}/lives`).set(kofi.auth).expect(200)).body).toEqual([expect.objectContaining({ id })]);
    expect((await ctx.http.get(`${API}/lives`).set(stranger.auth).expect(200)).body).toEqual([]);

    await ctx.http.post(`${API}/lives/${id}/join`).set(stranger.auth).expect(404);
    const joined = await ctx.http.post(`${API}/lives/${id}/join`).set(kofi.auth).expect(200);
    expect(joined.body).toMatchObject({ id, viewers: 1, comments: [] });
    expect(live(awaStream.events, 'viewer_joined')).toEqual([{ type: 'live', data: expect.objectContaining({ viewer: expect.objectContaining({ id: kofi.id }) }) }]);

    await ctx.http.post(`${API}/lives/${id}/signal`).set(awa.auth).send({ to: kofi.id, type: 'offer', data: { type: 'offer', sdp: 'x' } }).expect(200);
    expect(live(kofiStream.events, 'signal')).toEqual([{ type: 'live', data: { type: 'signal', liveId: id, from: awa.id, kind: 'offer', data: { type: 'offer', sdp: 'x' } } }]);
    await ctx.http.post(`${API}/lives/${id}/signal`).set(stranger.auth).send({ to: awa.id, type: 'ice', data: [] }).expect(404);

    await ctx.http.post(`${API}/lives/${id}/comments`).set(kofi.auth).send({ text: 'Trop bien !' }).expect(201);
    await ctx.http.post(`${API}/lives/${id}/comments`).set(stranger.auth).send({ text: 'Spam' }).expect(403);
    expect(live(awaStream.events, 'comment')).toHaveLength(1);
    expect((await ctx.http.post(`${API}/lives/${id}/reactions`).set(kofi.auth).send({ emoji: '🔥' }).expect(200)).body).toEqual({ likes: 1 });

    await ctx.http.delete(`${API}/lives/${id}`).set(kofi.auth).expect(403);
    expect((await ctx.http.delete(`${API}/lives/${id}`).set(awa.auth).expect(200)).body).toMatchObject({ status: 'ended', likes: 1 });
    expect(live(kofiStream.events, 'ended')).toHaveLength(1);
    expect((await ctx.http.get(`${API}/lives`).set(kofi.auth).expect(200)).body).toEqual([]);
    await ctx.http.post(`${API}/lives/${id}/join`).set(kofi.auth).expect(404);

    awaStream.close();
    kofiStream.close();
  });
});
