import type { RealtimeEvent } from '../src/realtime/realtime.service.js';
import { API, createTestApp, signUp, type TestContext, type TestUser, uploadImage } from './helpers.js';

describe('Businesses (e2e)', () => {
  let ctx: TestContext;
  let owner: TestUser;
  let awa: TestUser;
  let kofi: TestUser;
  let realtime: import('../src/realtime/realtime.service.js').RealtimeService;

  beforeAll(async () => {
    ctx = await createTestApp();
    const { RealtimeService } = await import('../src/realtime/realtime.service.js');
    realtime = ctx.app.get(RealtimeService);
    owner = await signUp(ctx, 'Moussa');
    awa = await signUp(ctx, 'Awa');
    kofi = await signUp(ctx, 'Kofi');
  });
  afterAll(() => ctx.close());

  const listen = (user: TestUser) => {
    const events: RealtimeEvent[] = [];
    const subject = realtime.connect(user.id);
    subject.subscribe((e) => events.push(e));
    return { events, close: () => realtime.disconnect(user.id, subject) };
  };

  it('creates pages, suggests them from wishes and interests, follows them and keeps offers', async () => {
    await ctx.http.post(`${API}/businesses`).set(owner.auth).send({ name: 'Chez Fatou', category: 'nope' }).expect(400);
    await ctx.http.post(`${API}/businesses`).set(owner.auth).send({ name: 'Chez Fatou', category: 'restaurant', lat: 5.3 }).expect(400);
    await ctx.http.post(`${API}/businesses`).send({ name: 'Chez Fatou', category: 'restaurant' }).expect(401);

    const photo = await uploadImage(ctx, owner);
    const resto = (
      await ctx.http
        .post(`${API}/businesses`)
        .set(owner.auth)
        .send({ name: 'Chez Fatou', category: 'restaurant', photo, lat: 5.36, lng: -4.0083, city: 'Abidjan', tags: ['Cuisine'] })
        .expect(201)
    ).body;
    expect(resto).toMatchObject({ name: 'Chez Fatou', isOwner: true, followers: 0, currency: 'XOF', offers: [] });
    const glacier = (await ctx.http.post(`${API}/businesses`).set(owner.auth).send({ name: 'Givre', category: 'glacier', lat: 5.4, lng: -4.0 }).expect(201)).body;
    await ctx.http.post(`${API}/businesses`).set(owner.auth).send({ name: 'Musée', category: 'culture', tags: ['Art'] }).expect(201);

    // Awa wants ice cream and loves cooking: the glacier first (wish), then the restaurant (interest), nearest first.
    await ctx.http.patch(`${API}/users/me`).set(awa.auth).send({ interests: ['cuisine'], wishes: ['glacier'] }).expect(200);
    const found = (await ctx.http.get(`${API}/businesses/discover?lat=5.35&lng=-4.0`).set(awa.auth).expect(200)).body;
    expect(found.map((b: { name: string }) => b.name)).toEqual(['Givre', 'Chez Fatou', 'Musée']);
    expect(found[0]).toMatchObject({ wished: true, matches: [] });
    expect(found[1]).toMatchObject({ wished: false, matches: ['Cuisine'] });
    expect(found[1].distanceKm).toBeGreaterThan(0.5);
    expect(found[1].distanceKm).toBeLessThan(2);
    expect(found[2].distanceKm).toBeNull();
    expect((await ctx.http.get(`${API}/businesses/discover?category=culture`).set(awa.auth).expect(200)).body).toHaveLength(1);
    // Owners do not see their own pages in Découvrir.
    expect((await ctx.http.get(`${API}/businesses/discover`).set(owner.auth).expect(200)).body).toEqual([]);

    await ctx.http.put(`${API}/businesses/${resto.id}/follow`).set(owner.auth).expect(400);
    expect((await ctx.http.put(`${API}/businesses/${resto.id}/follow`).set(awa.auth).expect(200)).body).toMatchObject({ following: true, followers: 1 });
    await ctx.http.put(`${API}/businesses/${glacier.id}/follow`).set(awa.auth).expect(200);
    const following = (await ctx.http.get(`${API}/businesses/following`).set(awa.auth).expect(200)).body;
    expect(following.map((b: { id: string; lat: number }) => [b.id, b.lat])).toEqual([
      [glacier.id, 5.4],
      [resto.id, 5.36],
    ]);
    await ctx.http.delete(`${API}/businesses/${glacier.id}/follow`).set(awa.auth).expect(200);

    await ctx.http.post(`${API}/businesses/${resto.id}/offers`).set(awa.auth).send({ name: 'Attiéké', price: 1500 }).expect(403);
    await ctx.http.post(`${API}/businesses/${resto.id}/offers`).set(owner.auth).send({ name: 'Attiéké', price: 15.5 }).expect(400);
    const attieke = (await ctx.http.post(`${API}/businesses/${resto.id}/offers`).set(owner.auth).send({ name: 'Attiéké poisson', section: 'Plats', price: 2500 }).expect(201)).body;
    const hidden = (await ctx.http.post(`${API}/businesses/${resto.id}/offers`).set(owner.auth).send({ name: 'Foutou', price: 3000, available: false }).expect(201)).body;
    expect((await ctx.http.get(`${API}/businesses/${resto.id}`).set(owner.auth).expect(200)).body.offers).toHaveLength(2);
    expect((await ctx.http.get(`${API}/businesses/${resto.id}`).set(awa.auth).expect(200)).body.offers.map((o: { id: string }) => o.id)).toEqual([attieke.id]);
    await ctx.http.patch(`${API}/businesses/${resto.id}/offers/${hidden.id}`).set(owner.auth).send({ available: true }).expect(200);
    expect((await ctx.http.get(`${API}/businesses/mine`).set(owner.auth).expect(200)).body).toHaveLength(3);
  });

  it('chats with a page: the page sends a menu, the customer ticks choices, the page answers the order', async () => {
    const resto = (await ctx.http.post(`${API}/businesses`).set(owner.auth).send({ name: 'Maquis', category: 'maquis', currency: 'EUR' }).expect(201)).body;
    const poulet = (await ctx.http.post(`${API}/businesses/${resto.id}/offers`).set(owner.auth).send({ name: 'Poulet braisé', price: 1200 }).expect(201)).body;
    const alloco = (await ctx.http.post(`${API}/businesses/${resto.id}/offers`).set(owner.auth).send({ name: 'Alloco', price: 350 }).expect(201)).body;

    const ownerStream = listen(owner);
    const kofiStream = listen(kofi);
    await ctx.http.post(`${API}/businesses/${resto.id}/messages`).set(kofi.auth).send({ text: '  ' }).expect(400);
    const hello = (await ctx.http.post(`${API}/businesses/${resto.id}/messages`).set(kofi.auth).send({ text: 'Vous avez quoi ce soir ?' }).expect(201)).body;
    expect(hello).toMatchObject({ fromBusiness: false, customerId: kofi.id, kind: 'text' });
    expect(ownerStream.events.at(-1)).toMatchObject({ type: 'business_message', data: { id: hello.id } });
    expect((await ctx.http.get(`${API}/businesses/unread`).set(owner.auth).expect(200)).body).toEqual({ customer: 0, business: 1 });

    // The owner must say which customer they answer; only the page sends menus.
    await ctx.http.post(`${API}/businesses/${resto.id}/messages`).set(owner.auth).send({ text: 'Bonsoir' }).expect(400);
    await ctx.http.post(`${API}/businesses/${resto.id}/menus`).set(kofi.auth).send({ customerId: kofi.id, title: 'x', offerIds: [poulet.id] }).expect(403);
    const convs = (await ctx.http.get(`${API}/businesses/${resto.id}/conversations`).set(owner.auth).expect(200)).body;
    expect(convs).toMatchObject([{ customer: { id: kofi.id }, unread: 1, last: { id: hello.id } }]);
    await ctx.http.put(`${API}/businesses/${resto.id}/read?customerId=${kofi.id}`).set(owner.auth).expect(200);
    expect((await ctx.http.get(`${API}/businesses/unread`).set(owner.auth).expect(200)).body.business).toBe(0);

    const menu = (
      await ctx.http.post(`${API}/businesses/${resto.id}/menus`).set(owner.auth).send({ customerId: kofi.id, title: 'Menu du soir', offerIds: [poulet.id, alloco.id] }).expect(201)
    ).body;
    expect(menu).toMatchObject({ kind: 'menu', fromBusiness: true, menu: { title: 'Menu du soir', multiple: true, currency: 'EUR', items: [{ name: 'Poulet braisé', price: 1200 }, { name: 'Alloco' }] } });
    expect(kofiStream.events.at(-1)).toMatchObject({ type: 'business_message', data: { id: menu.id } });
    // A later price change does not alter the menu already sent.
    await ctx.http.patch(`${API}/businesses/${resto.id}/offers/${poulet.id}`).set(owner.auth).send({ price: 9999 }).expect(200);

    await ctx.http.post(`${API}/businesses/${resto.id}/menus/${menu.id}/order`).set(kofi.auth).send({ items: [] }).expect(400);
    await ctx.http.post(`${API}/businesses/${resto.id}/menus/${menu.id}/order`).set(kofi.auth).send({ items: [{ offerId: resto.id, quantity: 1 }] }).expect(400);
    // Another member cannot answer Kofi's menu.
    await ctx.http.post(`${API}/businesses/${resto.id}/menus/${menu.id}/order`).set(awa.auth).send({ items: [{ offerId: poulet.id, quantity: 1 }] }).expect(404);
    const order = (
      await ctx.http
        .post(`${API}/businesses/${resto.id}/menus/${menu.id}/order`)
        .set(kofi.auth)
        .send({ items: [{ offerId: poulet.id, quantity: 2 }, { offerId: alloco.id, quantity: 1 }], note: 'Bien pimenté' })
        .expect(201)
    ).body;
    expect(order).toMatchObject({ kind: 'order', status: 'pending', order: { total: 2750, currency: 'EUR', note: 'Bien pimenté' } });

    await ctx.http.patch(`${API}/businesses/${resto.id}/orders/${order.id}`).set(kofi.auth).send({ status: 'accepted' }).expect(403);
    const accepted = (await ctx.http.patch(`${API}/businesses/${resto.id}/orders/${order.id}`).set(owner.auth).send({ status: 'accepted' }).expect(200)).body;
    expect(accepted.status).toBe('accepted');
    expect(kofiStream.events.at(-1)).toMatchObject({ type: 'business_message_update', data: { id: order.id, status: 'accepted' } });
    await ctx.http.patch(`${API}/businesses/${resto.id}/orders/${order.id}`).set(owner.auth).send({ status: 'declined' }).expect(400);

    // A single-choice menu takes one item only.
    const single = (await ctx.http.post(`${API}/businesses/${resto.id}/menus`).set(owner.auth).send({ customerId: kofi.id, title: 'Un plat', multiple: false, offerIds: [poulet.id, alloco.id] }).expect(201)).body;
    await ctx.http
      .post(`${API}/businesses/${resto.id}/menus/${single.id}/order`)
      .set(kofi.auth)
      .send({ items: [{ offerId: poulet.id, quantity: 1 }, { offerId: alloco.id, quantity: 1 }] })
      .expect(400);

    const thread = (await ctx.http.get(`${API}/businesses/${resto.id}/messages`).set(kofi.auth).expect(200)).body;
    expect(thread.map((m: { kind: string }) => m.kind)).toEqual(['text', 'menu', 'order', 'menu']);
    const inbox = (await ctx.http.get(`${API}/businesses/inbox`).set(kofi.auth).expect(200)).body;
    expect(inbox).toMatchObject([{ business: { id: resto.id }, unread: 2, last: { id: single.id } }]);
    ownerStream.close();
    kofiStream.close();

    await ctx.http.delete(`${API}/businesses/${resto.id}`).set(kofi.auth).expect(403);
    await ctx.http.delete(`${API}/businesses/${resto.id}`).set(owner.auth).expect(204);
    await ctx.http.get(`${API}/businesses/${resto.id}`).set(kofi.auth).expect(404);
  });
});
