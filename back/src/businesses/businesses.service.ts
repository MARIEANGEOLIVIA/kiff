import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, count, desc, eq, ilike, inArray, isNull, ne, notInArray, type SQL } from 'drizzle-orm';
import { personColumns, toPerson } from '../common/person.js';
import type { Database } from '../db/database.js';
import { businessFollows, businessMessages, businesses, businessOffers, type MenuCard, type OrderCard, users } from '../db/schema.js';
import { MediaService } from '../media/media.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { RelationsService } from '../social/relations.service.js';

/** Categories a page can pick; the front shows a label and an icon for each. */
export const BUSINESS_CATEGORIES = [
  'restaurant',
  'maquis',
  'glacier',
  'cafe',
  'patisserie',
  'hotel',
  'tourisme',
  'loisirs',
  'culture',
  'sport',
  'beaute',
  'sante',
  'boutique',
  'service',
  'autre',
] as const;
export type BusinessCategory = (typeof BUSINESS_CATEGORIES)[number];

export const CURRENCIES = ['XOF', 'XAF', 'EUR', 'USD', 'GBP', 'CAD', 'MAD', 'NGN', 'GHS', 'KES', 'CDF', 'GNF', 'RWF', 'ZAR'] as const;

export const MAX_BUSINESSES_PER_OWNER = 10;
export const MAX_OFFERS = 200;
/** Candidates scored in memory by Découvrir. Enough while pages are few; move the scoring to SQL past that. */
const DISCOVER_CANDIDATES = 500;
const DISCOVER_LIMIT = 60;

type BusinessRow = typeof businesses.$inferSelect;
type OfferRow = typeof businessOffers.$inferSelect;
type MessageRow = typeof businessMessages.$inferSelect;

export interface BusinessInput {
  name: string;
  category: BusinessCategory;
  description: string;
  photo: string | null;
  cover: string | null;
  address: string;
  city: string;
  country: string;
  lat: number | null;
  lng: number | null;
  phone: string;
  website: string;
  hours: string;
  tags: string[];
  currency: string;
}

export interface OfferInput {
  name: string;
  description: string;
  section: string;
  price: number;
  photo: string | null;
  available: boolean;
}

export interface DiscoverQuery {
  category?: string;
  q?: string;
  lat?: number;
  lng?: number;
}

/** Great-circle distance in kilometres. */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

@Injectable()
export class BusinessesService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly relations: RelationsService,
    private readonly mediaService: MediaService,
    private readonly realtime: RealtimeService,
  ) {}

  // ---- Pages ----

  /**
   * Découvrir: pages matching the member's wishes (categories) and interests (tags), best first;
   * then the nearest when a position is given, then the most followed.
   */
  async discover(viewerId: string, query: DiscoverQuery) {
    const [me] = await this.db.select({ interests: users.interests, wishes: users.wishes }).from(users).where(eq(users.id, viewerId)).limit(1);
    const interests = new Set((me?.interests ?? []).map(norm));
    const wishes = new Set(me?.wishes ?? []);
    const hidden = await this.relations.hiddenIds(viewerId);
    const conditions: (SQL | undefined)[] = [
      ne(businesses.ownerId, viewerId),
      hidden.length ? notInArray(businesses.ownerId, hidden) : undefined,
      query.category ? eq(businesses.category, query.category) : undefined,
      query.q ? ilike(businesses.name, `%${query.q.replace(/[\\%_]/g, '\\$&')}%`) : undefined,
    ];
    const rows = await this.db
      .select()
      .from(businesses)
      .where(and(...conditions))
      .orderBy(desc(businesses.createdAt))
      .limit(DISCOVER_CANDIDATES);
    const followers = await this.followerCounts(rows.map((b) => b.id));
    const here = query.lat !== undefined && query.lng !== undefined ? { lat: query.lat, lng: query.lng } : null;
    const scored = rows.map((b) => {
      const matches = b.tags.filter((t) => interests.has(norm(t)));
      const wished = wishes.has(b.category);
      const km = here && b.lat !== null && b.lng !== null ? distanceKm(here, { lat: b.lat, lng: b.lng }) : null;
      return { b, matches, wished, km, score: (wished ? 3 : 0) + matches.length, followers: followers.get(b.id) ?? 0 };
    });
    scored.sort((x, y) => y.score - x.score || (x.km ?? Infinity) - (y.km ?? Infinity) || y.followers - x.followers);
    const top = scored.slice(0, DISCOVER_LIMIT);
    const items = await this.hydrate(viewerId, top.map((s) => s.b));
    return items.map((item, i) => ({ ...item, matches: top[i]!.matches, wished: top[i]!.wished, distanceKm: top[i]!.km }));
  }

  /** Pages the member follows (the map shows those with a position). */
  async following(viewerId: string) {
    const rows = await this.db
      .select({ b: businesses })
      .from(businessFollows)
      .innerJoin(businesses, eq(businesses.id, businessFollows.businessId))
      .where(eq(businessFollows.userId, viewerId))
      .orderBy(desc(businessFollows.createdAt));
    const hidden = new Set(await this.relations.hiddenIds(viewerId));
    return this.hydrate(
      viewerId,
      rows.map((r) => r.b).filter((b) => !hidden.has(b.ownerId)),
    );
  }

  async mine(ownerId: string) {
    const rows = await this.db.select().from(businesses).where(eq(businesses.ownerId, ownerId)).orderBy(asc(businesses.createdAt));
    return this.hydrate(ownerId, rows);
  }

  /** A page with its offers (the owner also sees those marked unavailable). */
  async findOne(viewerId: string, id: string) {
    const b = await this.visible(viewerId, id);
    const [item] = await this.hydrate(viewerId, [b]);
    const offers = await this.db
      .select()
      .from(businessOffers)
      .where(and(eq(businessOffers.businessId, id), b.ownerId === viewerId ? undefined : eq(businessOffers.available, true)))
      .orderBy(asc(businessOffers.section), asc(businessOffers.createdAt));
    return { ...item!, offers: offers.map(toOffer) };
  }

  async create(ownerId: string, input: BusinessInput) {
    const [{ n }] = (await this.db.select({ n: count() }).from(businesses).where(eq(businesses.ownerId, ownerId))) as [{ n: number }];
    if (Number(n) >= MAX_BUSINESSES_PER_OWNER) throw new BadRequestException(`${MAX_BUSINESSES_PER_OWNER} pages maximum par compte.`);
    const [row] = await this.db.insert(businesses).values({ ownerId, ...input }).returning();
    return this.findOne(ownerId, row!.id);
  }

  async update(userId: string, id: string, input: Partial<BusinessInput>) {
    const before = await this.own(userId, id);
    await this.db.update(businesses).set(input).where(eq(businesses.id, id));
    const released: (string | null)[] = [];
    if (input.photo !== undefined && input.photo !== before.photo) released.push(before.photo);
    if (input.cover !== undefined && input.cover !== before.cover) released.push(before.cover);
    await this.mediaService.release(userId, released);
    return this.findOne(userId, id);
  }

  async remove(userId: string, id: string) {
    const b = await this.own(userId, id);
    const offers = await this.db.select({ photo: businessOffers.photo }).from(businessOffers).where(eq(businessOffers.businessId, id));
    await this.db.delete(businesses).where(eq(businesses.id, id));
    await this.mediaService.release(userId, [b.photo, b.cover, ...offers.map((o) => o.photo)]);
  }

  async follow(userId: string, id: string) {
    const b = await this.visible(userId, id);
    if (b.ownerId === userId) throw new BadRequestException('Vous gérez déjà cette page.');
    await this.db.insert(businessFollows).values({ businessId: id, userId }).onConflictDoNothing();
    return this.findOne(userId, id);
  }

  async unfollow(userId: string, id: string) {
    await this.visible(userId, id);
    await this.db.delete(businessFollows).where(and(eq(businessFollows.businessId, id), eq(businessFollows.userId, userId)));
    return this.findOne(userId, id);
  }

  // ---- Offers ----

  async addOffer(userId: string, businessId: string, input: OfferInput) {
    await this.own(userId, businessId);
    const [{ n }] = (await this.db.select({ n: count() }).from(businessOffers).where(eq(businessOffers.businessId, businessId))) as [{ n: number }];
    if (Number(n) >= MAX_OFFERS) throw new BadRequestException(`${MAX_OFFERS} prestations maximum.`);
    const [row] = await this.db
      .insert(businessOffers)
      .values({ businessId, ...input })
      .returning();
    return toOffer(row!);
  }

  async updateOffer(userId: string, businessId: string, offerId: string, input: Partial<OfferInput>) {
    await this.own(userId, businessId);
    const before = await this.offer(businessId, offerId);
    const [row] = await this.db.update(businessOffers).set(input).where(eq(businessOffers.id, offerId)).returning();
    if (input.photo !== undefined && input.photo !== before.photo) await this.mediaService.release(userId, [before.photo]);
    return toOffer(row!);
  }

  async removeOffer(userId: string, businessId: string, offerId: string) {
    await this.own(userId, businessId);
    const before = await this.offer(businessId, offerId);
    await this.db.delete(businessOffers).where(eq(businessOffers.id, offerId));
    await this.mediaService.release(userId, [before.photo]);
  }

  // ---- Conversations ----

  /** Conversations of the member with pages, as a customer: last message and unread count of each. */
  async inbox(userId: string) {
    const last = await this.db
      .selectDistinctOn([businessMessages.businessId])
      .from(businessMessages)
      .where(eq(businessMessages.customerId, userId))
      .orderBy(businessMessages.businessId, desc(businessMessages.createdAt));
    if (!last.length) return [];
    const unread = await this.db
      .select({ id: businessMessages.businessId, n: count() })
      .from(businessMessages)
      .where(and(eq(businessMessages.customerId, userId), eq(businessMessages.fromBusiness, true), isNull(businessMessages.readAt)))
      .groupBy(businessMessages.businessId);
    const unreadBy = new Map(unread.map((u) => [u.id, Number(u.n)]));
    const rows = await this.db
      .select()
      .from(businesses)
      .where(inArray(businesses.id, last.map((m) => m.businessId)));
    const pages = new Map((await this.hydrate(userId, rows)).map((p) => [p.id, p]));
    return last
      .filter((m) => pages.has(m.businessId))
      .map((m) => ({ business: pages.get(m.businessId)!, last: toMessage(m), unread: unreadBy.get(m.businessId) ?? 0 }))
      .sort((a, b) => +b.last.createdAt - +a.last.createdAt);
  }

  /** The page's conversations with its customers (owner only). */
  async conversations(userId: string, businessId: string) {
    await this.own(userId, businessId);
    const last = await this.db
      .selectDistinctOn([businessMessages.customerId])
      .from(businessMessages)
      .where(eq(businessMessages.businessId, businessId))
      .orderBy(businessMessages.customerId, desc(businessMessages.createdAt));
    if (!last.length) return [];
    const unread = await this.db
      .select({ id: businessMessages.customerId, n: count() })
      .from(businessMessages)
      .where(and(eq(businessMessages.businessId, businessId), eq(businessMessages.fromBusiness, false), isNull(businessMessages.readAt)))
      .groupBy(businessMessages.customerId);
    const unreadBy = new Map(unread.map((u) => [u.id, Number(u.n)]));
    const people = await this.db
      .select(personColumns)
      .from(users)
      .where(inArray(users.id, last.map((m) => m.customerId)));
    const byId = new Map(people.map((p) => [p.id, toPerson(p)]));
    return last
      .map((m) => ({ customer: byId.get(m.customerId)!, last: toMessage(m), unread: unreadBy.get(m.customerId) ?? 0 }))
      .sort((a, b) => +b.last.createdAt - +a.last.createdAt);
  }

  /** Unread messages: as a customer (from pages) and as an owner (from customers of the member's pages). */
  async unread(userId: string) {
    const [asCustomer] = (await this.db
      .select({ n: count() })
      .from(businessMessages)
      .where(and(eq(businessMessages.customerId, userId), eq(businessMessages.fromBusiness, true), isNull(businessMessages.readAt)))) as [{ n: number }];
    const [asOwner] = (await this.db
      .select({ n: count() })
      .from(businessMessages)
      .innerJoin(businesses, eq(businesses.id, businessMessages.businessId))
      .where(and(eq(businesses.ownerId, userId), eq(businessMessages.fromBusiness, false), isNull(businessMessages.readAt)))) as [{ n: number }];
    return { customer: Number(asCustomer.n), business: Number(asOwner.n) };
  }

  async messages(viewerId: string, businessId: string, customerId?: string) {
    const c = await this.conversation(viewerId, businessId, customerId);
    const rows = await this.db
      .select()
      .from(businessMessages)
      .where(and(eq(businessMessages.businessId, businessId), eq(businessMessages.customerId, c.customerId)))
      .orderBy(desc(businessMessages.createdAt))
      .limit(200);
    return rows.reverse().map(toMessage);
  }

  async sendText(viewerId: string, businessId: string, text: string, customerId?: string) {
    const c = await this.conversation(viewerId, businessId, customerId);
    if (!text.trim()) throw new BadRequestException('Écrivez un message.');
    return this.insert(c, { kind: 'text', text: text.trim() });
  }

  /** The owner sends offers of the page as a menu the customer ticks. Prices are copied: later changes do not alter it. */
  async sendMenu(viewerId: string, businessId: string, customerId: string, input: { title: string; multiple: boolean; offerIds: string[] }) {
    const c = await this.conversation(viewerId, businessId, customerId);
    if (!c.asBusiness) throw new ForbiddenException('Seule la page envoie un menu.');
    const ids = [...new Set(input.offerIds)];
    const offers = await this.db
      .select()
      .from(businessOffers)
      .where(and(eq(businessOffers.businessId, businessId), inArray(businessOffers.id, ids), eq(businessOffers.available, true)));
    if (offers.length !== ids.length) throw new BadRequestException('Une prestation choisie n’existe plus ou n’est pas disponible.');
    const byId = new Map(offers.map((o) => [o.id, o]));
    const menu: MenuCard = {
      title: input.title,
      multiple: input.multiple,
      currency: c.business.currency,
      items: ids.map((id) => {
        const o = byId.get(id)!;
        return { offerId: o.id, name: o.name, description: o.description, section: o.section, price: o.price, photo: o.photo };
      }),
    };
    return this.insert(c, { kind: 'menu', text: input.title, menu });
  }

  /** The customer answers a menu with what they ticked: sent to the page as an order request. */
  async order(viewerId: string, businessId: string, menuId: string, input: { items: { offerId: string; quantity: number }[]; note: string }) {
    const c = await this.conversation(viewerId, businessId);
    const [menuMsg] = await this.db
      .select()
      .from(businessMessages)
      .where(and(eq(businessMessages.id, menuId), eq(businessMessages.businessId, businessId), eq(businessMessages.customerId, c.customerId), eq(businessMessages.kind, 'menu')))
      .limit(1);
    if (!menuMsg?.menu) throw new NotFoundException('Menu introuvable.');
    const menu = menuMsg.menu;
    const picked = new Map<string, number>();
    for (const item of input.items) picked.set(item.offerId, (picked.get(item.offerId) ?? 0) + item.quantity);
    if (!picked.size) throw new BadRequestException('Cochez au moins un choix.');
    if (!menu.multiple && picked.size > 1) throw new BadRequestException('Ce menu n’accepte qu’un seul choix.');
    const items: OrderCard['items'] = [];
    for (const [offerId, quantity] of picked) {
      const m = menu.items.find((i) => i.offerId === offerId);
      if (!m) throw new BadRequestException('Ce choix ne fait pas partie du menu.');
      items.push({ offerId, name: m.name, price: m.price, quantity });
    }
    const total = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
    const order: OrderCard = { menuId, currency: menu.currency, items, total, note: input.note };
    return this.insert(c, { kind: 'order', text: input.note, order, status: 'pending' });
  }

  async setOrderStatus(viewerId: string, businessId: string, messageId: string, status: 'accepted' | 'declined') {
    await this.own(viewerId, businessId);
    const [msg] = await this.db
      .select()
      .from(businessMessages)
      .where(and(eq(businessMessages.id, messageId), eq(businessMessages.businessId, businessId), eq(businessMessages.kind, 'order')))
      .limit(1);
    if (!msg) throw new NotFoundException('Commande introuvable.');
    if (msg.status !== 'pending') throw new BadRequestException('Cette commande a déjà une réponse.');
    const [row] = await this.db.update(businessMessages).set({ status }).where(eq(businessMessages.id, messageId)).returning();
    const dto = toMessage(row!);
    this.publish(msg.customerId, viewerId, 'business_message_update', dto);
    return dto;
  }

  /** Marks the other side's messages of the conversation as read. */
  async read(viewerId: string, businessId: string, customerId?: string) {
    const c = await this.conversation(viewerId, businessId, customerId);
    await this.db
      .update(businessMessages)
      .set({ readAt: new Date() })
      .where(
        and(
          eq(businessMessages.businessId, businessId),
          eq(businessMessages.customerId, c.customerId),
          eq(businessMessages.fromBusiness, !c.asBusiness),
          isNull(businessMessages.readAt),
        ),
      );
    return { ok: true };
  }

  // ---- Helpers ----

  /**
   * Who talks in a conversation: the owner talks as the page to a customer they name;
   * anyone else is the customer of their own conversation with the page.
   */
  private async conversation(viewerId: string, businessId: string, customerId?: string) {
    const business = await this.visible(viewerId, businessId);
    if (business.ownerId === viewerId) {
      if (!customerId) throw new BadRequestException('Indiquez le client.');
      if (customerId === viewerId) throw new BadRequestException('Vous gérez cette page.');
      return { business, customerId, asBusiness: true };
    }
    return { business, customerId: viewerId, asBusiness: false };
  }

  private async insert(
    c: { business: BusinessRow; customerId: string; asBusiness: boolean },
    values: Pick<typeof businessMessages.$inferInsert, 'kind' | 'text' | 'menu' | 'order' | 'status'>,
  ) {
    const [row] = await this.db
      .insert(businessMessages)
      .values({ businessId: c.business.id, customerId: c.customerId, fromBusiness: c.asBusiness, ...values })
      .returning();
    const dto = toMessage(row!);
    this.publish(c.customerId, c.business.ownerId, 'business_message', dto);
    return dto;
  }

  private publish(customerId: string, ownerId: string, type: 'business_message' | 'business_message_update', dto: ReturnType<typeof toMessage>) {
    this.realtime.publish(customerId, type, dto);
    this.realtime.publish(ownerId, type, dto);
  }

  private async visible(viewerId: string, id: string): Promise<BusinessRow> {
    const [b] = await this.db.select().from(businesses).where(eq(businesses.id, id)).limit(1);
    if (!b || (b.ownerId !== viewerId && (await this.relations.isBlockedBetween(viewerId, b.ownerId)))) throw new NotFoundException('Page introuvable.');
    return b;
  }

  private async own(userId: string, id: string) {
    const b = await this.visible(userId, id);
    if (b.ownerId !== userId) throw new ForbiddenException('Seul le gérant de la page peut faire cela.');
    return b;
  }

  private async offer(businessId: string, offerId: string): Promise<OfferRow> {
    const [o] = await this.db
      .select()
      .from(businessOffers)
      .where(and(eq(businessOffers.id, offerId), eq(businessOffers.businessId, businessId)))
      .limit(1);
    if (!o) throw new NotFoundException('Prestation introuvable.');
    return o;
  }

  private async followerCounts(ids: string[]) {
    if (!ids.length) return new Map<string, number>();
    const rows = await this.db
      .select({ id: businessFollows.businessId, n: count() })
      .from(businessFollows)
      .where(inArray(businessFollows.businessId, ids))
      .groupBy(businessFollows.businessId);
    return new Map(rows.map((r) => [r.id, Number(r.n)]));
  }

  private async hydrate(viewerId: string, rows: BusinessRow[]) {
    if (!rows.length) return [];
    const ids = rows.map((b) => b.id);
    const [owners, followers, mine] = await Promise.all([
      this.db
        .select(personColumns)
        .from(users)
        .where(inArray(users.id, [...new Set(rows.map((b) => b.ownerId))])),
      this.followerCounts(ids),
      this.db
        .select({ id: businessFollows.businessId })
        .from(businessFollows)
        .where(and(inArray(businessFollows.businessId, ids), eq(businessFollows.userId, viewerId))),
    ]);
    const ownerById = new Map(owners.map((o) => [o.id, toPerson(o)]));
    const followed = new Set(mine.map((m) => m.id));
    return rows.map((b) => ({
      id: b.id,
      name: b.name,
      category: b.category,
      description: b.description,
      photo: b.photo,
      cover: b.cover,
      address: b.address,
      city: b.city,
      country: b.country,
      lat: b.lat,
      lng: b.lng,
      phone: b.phone,
      website: b.website,
      hours: b.hours,
      tags: b.tags,
      currency: b.currency,
      createdAt: b.createdAt,
      owner: ownerById.get(b.ownerId)!,
      isOwner: b.ownerId === viewerId,
      followers: followers.get(b.id) ?? 0,
      following: followed.has(b.id),
    }));
  }
}

function toOffer(o: OfferRow) {
  return { id: o.id, name: o.name, description: o.description, section: o.section, price: o.price, photo: o.photo, available: o.available };
}

function toMessage(m: MessageRow) {
  return {
    id: m.id,
    businessId: m.businessId,
    customerId: m.customerId,
    fromBusiness: m.fromBusiness,
    kind: m.kind,
    text: m.text,
    menu: m.menu,
    order: m.order,
    status: m.status,
    readAt: m.readAt,
    createdAt: m.createdAt,
  };
}
