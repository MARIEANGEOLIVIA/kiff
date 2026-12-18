import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, count, eq, gte, inArray, lt, notInArray, type SQL } from 'drizzle-orm';
import { personColumns, toPerson } from '../common/person.js';
import type { Database } from '../db/database.js';
import { eventRsvps, events, users } from '../db/schema.js';
import { MediaService } from '../media/media.service.js';
import { RelationsService } from '../social/relations.service.js';

type EventRow = typeof events.$inferSelect;
export type EventInput = { title: string; startsAt: Date; place: string; description: string; cover: string | null };

@Injectable()
export class EventsService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly relations: RelationsService,
    private readonly mediaService: MediaService,
  ) {}

  async list(viewerId: string, scope: 'all' | 'upcoming' | 'past', limit: number) {
    const hidden = await this.relations.hiddenIds(viewerId);
    const now = new Date();
    const conditions: (SQL | undefined)[] = [hidden.length ? notInArray(events.authorId, hidden) : undefined];
    if (scope === 'upcoming') conditions.push(gte(events.startsAt, now));
    if (scope === 'past') conditions.push(lt(events.startsAt, now));
    const rows = await this.db
      .select()
      .from(events)
      .where(and(...conditions))
      .orderBy(asc(events.startsAt))
      .limit(limit);
    return this.hydrate(viewerId, rows);
  }

  async findOne(viewerId: string, id: string) {
    const [item] = await this.hydrate(viewerId, [await this.visible(viewerId, id)]);
    return item;
  }

  /** The organizer takes part in their own event. */
  async create(authorId: string, input: EventInput) {
    if (input.startsAt.getTime() < Date.now()) throw new BadRequestException('La date doit être dans le futur.');
    const ev = await this.db.transaction(async (tx) => {
      const [row] = await tx.insert(events).values({ authorId, ...input }).returning();
      await tx.insert(eventRsvps).values({ eventId: row!.id, userId: authorId, status: 'going' });
      return row!;
    });
    const [item] = await this.hydrate(authorId, [ev]);
    return item;
  }

  async update(userId: string, id: string, input: Partial<EventInput>) {
    const before = await this.own(userId, id);
    const [ev] = await this.db.update(events).set(input).where(eq(events.id, id)).returning();
    if (input.cover !== undefined && before.cover !== input.cover) await this.mediaService.release(userId, [before.cover]);
    const [item] = await this.hydrate(userId, [ev!]);
    return item;
  }

  async remove(userId: string, id: string) {
    const ev = await this.own(userId, id);
    await this.db.delete(events).where(eq(events.id, id));
    await this.mediaService.release(userId, [ev.cover]);
  }

  async rsvp(userId: string, id: string, status: 'going' | 'interested') {
    await this.visible(userId, id);
    await this.db
      .insert(eventRsvps)
      .values({ eventId: id, userId, status })
      .onConflictDoUpdate({ target: [eventRsvps.eventId, eventRsvps.userId], set: { status } });
    return this.findOne(userId, id);
  }

  async cancelRsvp(userId: string, id: string) {
    await this.visible(userId, id);
    await this.db.delete(eventRsvps).where(and(eq(eventRsvps.eventId, id), eq(eventRsvps.userId, userId)));
    return this.findOne(userId, id);
  }

  private async visible(viewerId: string, id: string): Promise<EventRow> {
    const [ev] = await this.db.select().from(events).where(eq(events.id, id)).limit(1);
    if (!ev || (ev.authorId !== viewerId && (await this.relations.isBlockedBetween(viewerId, ev.authorId)))) throw new NotFoundException('Événement introuvable.');
    return ev;
  }

  private async own(userId: string, id: string) {
    const ev = await this.visible(userId, id);
    if (ev.authorId !== userId) throw new ForbiddenException('Seul l’organisateur peut modifier cet événement.');
    return ev;
  }

  private async hydrate(viewerId: string, rows: EventRow[]) {
    if (!rows.length) return [];
    const ids = rows.map((e) => e.id);
    const [authors, counts, mine] = await Promise.all([
      this.db
        .select(personColumns)
        .from(users)
        .where(inArray(users.id, [...new Set(rows.map((e) => e.authorId))])),
      this.db
        .select({ eventId: eventRsvps.eventId, status: eventRsvps.status, n: count() })
        .from(eventRsvps)
        .where(inArray(eventRsvps.eventId, ids))
        .groupBy(eventRsvps.eventId, eventRsvps.status),
      this.db
        .select({ eventId: eventRsvps.eventId, status: eventRsvps.status })
        .from(eventRsvps)
        .where(and(inArray(eventRsvps.eventId, ids), eq(eventRsvps.userId, viewerId))),
    ]);
    const authorById = new Map(authors.map((a) => [a.id, toPerson(a)]));
    const myRsvp = new Map(mine.map((m) => [m.eventId, m.status]));
    const n = (eventId: string, status: string) => Number(counts.find((c) => c.eventId === eventId && c.status === status)?.n ?? 0);
    return rows.map((e) => ({
      id: e.id,
      author: authorById.get(e.authorId)!,
      title: e.title,
      startsAt: e.startsAt,
      place: e.place,
      description: e.description,
      cover: e.cover,
      createdAt: e.createdAt,
      going: n(e.id, 'going'),
      interested: n(e.id, 'interested'),
      myRsvp: myRsvp.get(e.id) ?? null,
    }));
  }
}
