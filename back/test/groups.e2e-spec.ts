import type { RealtimeEvent } from '../src/realtime/realtime.service.js';
import { API, befriend, createTestApp, signUp, type TestContext, type TestUser, uploadImage } from './helpers.js';

describe('Groups (e2e)', () => {
  let ctx: TestContext;
  let awa: TestUser;
  let kofi: TestUser;
  let ines: TestUser;
  let stranger: TestUser;
  let realtime: import('../src/realtime/realtime.service.js').RealtimeService;

  beforeAll(async () => {
    ctx = await createTestApp();
    const { RealtimeService } = await import('../src/realtime/realtime.service.js');
    realtime = ctx.app.get(RealtimeService);
    awa = await signUp(ctx, 'Awa');
    kofi = await signUp(ctx, 'Kofi');
    ines = await signUp(ctx, 'Ines');
    stranger = await signUp(ctx, 'Nadia');
    await befriend(ctx, awa, kofi);
    await befriend(ctx, awa, ines);
  });
  afterAll(() => ctx.close());

  const listen = (user: TestUser) => {
    const events: RealtimeEvent[] = [];
    const subject = realtime.connect(user.id);
    subject.subscribe((e) => events.push(e));
    return { events, close: () => realtime.disconnect(user.id, subject) };
  };

  it('creates a group with friends only, chats in it, counts unread, edits and deletes messages', async () => {
    await ctx.http.post(`${API}/groups`).set(awa.auth).send({ name: 'Sortie', memberIds: [stranger.id] }).expect(400);
    await ctx.http.post(`${API}/groups`).set(awa.auth).send({ name: ' ', memberIds: [kofi.id] }).expect(400);

    const photo = await uploadImage(ctx, awa);
    const group = (await ctx.http.post(`${API}/groups`).set(awa.auth).send({ name: 'Sortie samedi', photo, memberIds: [kofi.id] }).expect(201)).body;
    expect(group).toMatchObject({ name: 'Sortie samedi', photo, role: 'admin' });
    expect(group.members.map((m: { person: { id: string }; role: string }) => [m.person.id, m.role])).toEqual([
      [awa.id, 'admin'],
      [kofi.id, 'member'],
    ]);

    const kofiStream = listen(kofi);
    const sent = (await ctx.http.post(`${API}/groups/${group.id}/messages`).set(awa.auth).send({ text: 'On part à 10 h' }).expect(201)).body;
    expect(kofiStream.events.at(-1)).toMatchObject({ type: 'group_message', data: { id: sent.id, groupId: group.id, from: awa.id } });
    expect((await ctx.http.get(`${API}/messages/unread`).set(kofi.auth).expect(200)).body).toMatchObject({ count: 1, groups: 1 });

    const list = (await ctx.http.get(`${API}/groups`).set(kofi.auth).expect(200)).body;
    expect(list[0]).toMatchObject({ id: group.id, members: 2, unread: 1, last: { text: 'On part à 10 h', author: { id: awa.id } } });
    await ctx.http.put(`${API}/groups/${group.id}/read`).set(kofi.auth).expect(200);
    expect((await ctx.http.get(`${API}/messages/unread`).set(kofi.auth).expect(200)).body.groups).toBe(0);

    const reply = (await ctx.http.post(`${API}/groups/${group.id}/messages`).set(kofi.auth).send({ text: 'OK !', replyToId: sent.id }).expect(201)).body;
    expect(reply.replyTo).toMatchObject({ id: sent.id, from: awa.id, text: 'On part à 10 h' });
    await ctx.http.patch(`${API}/groups/${group.id}/messages/${sent.id}`).set(kofi.auth).send({ text: 'x' }).expect(403);
    const edited = (await ctx.http.patch(`${API}/groups/${group.id}/messages/${sent.id}`).set(awa.auth).send({ text: 'On part à 11 h' }).expect(200)).body;
    expect(edited).toMatchObject({ text: 'On part à 11 h' });
    // The admin may delete anyone's message.
    expect((await ctx.http.delete(`${API}/groups/${group.id}/messages/${reply.id}`).set(awa.auth).expect(200)).body).toMatchObject({ deleted: true, text: '' });

    // Strangers see nothing.
    await ctx.http.get(`${API}/groups/${group.id}/messages`).set(stranger.auth).expect(404);
    await ctx.http.post(`${API}/groups/${group.id}/messages`).set(stranger.auth).send({ text: 'Coucou' }).expect(404);
    const page = (await ctx.http.get(`${API}/groups/${group.id}/messages`).set(kofi.auth).expect(200)).body.items;
    expect(page.at(-1)).toMatchObject({ kind: 'system', text: 'Awa a créé le groupe « Sortie samedi »' });
    kofiStream.close();
  });

  it('lets admins rename, add and remove members; members leave; the last admin hands over', async () => {
    const group = (await ctx.http.post(`${API}/groups`).set(awa.auth).send({ name: 'Famille', memberIds: [kofi.id] }).expect(201)).body;
    await ctx.http.patch(`${API}/groups/${group.id}`).set(kofi.auth).send({ name: 'Pirates' }).expect(403);
    expect((await ctx.http.patch(`${API}/groups/${group.id}`).set(awa.auth).send({ name: 'La famille' }).expect(200)).body.name).toBe('La famille');

    await ctx.http.post(`${API}/groups/${group.id}/members`).set(awa.auth).send({ userIds: [stranger.id] }).expect(400);
    const added = (await ctx.http.post(`${API}/groups/${group.id}/members`).set(awa.auth).send({ userIds: [ines.id] }).expect(201)).body;
    expect(added.members).toHaveLength(3);

    await ctx.http.delete(`${API}/groups/${group.id}/members/${ines.id}`).set(kofi.auth).expect(403);
    expect((await ctx.http.delete(`${API}/groups/${group.id}/members/${ines.id}`).set(awa.auth).expect(200)).body.members).toHaveLength(2);
    await ctx.http.get(`${API}/groups/${group.id}`).set(ines.auth).expect(404);

    // Awa leaves: Kofi becomes admin; then Kofi leaves and the group is gone.
    expect((await ctx.http.delete(`${API}/groups/${group.id}/members/${awa.id}`).set(awa.auth).expect(200)).body).toEqual({ left: true, deleted: false });
    expect((await ctx.http.get(`${API}/groups/${group.id}`).set(kofi.auth).expect(200)).body.role).toBe('admin');
    expect((await ctx.http.delete(`${API}/groups/${group.id}/members/${kofi.id}`).set(kofi.auth).expect(200)).body).toEqual({ left: true, deleted: true });
    expect((await ctx.http.get(`${API}/groups`).set(kofi.auth).expect(200)).body.some((g: { id: string }) => g.id === group.id)).toBe(false);
  });
});
