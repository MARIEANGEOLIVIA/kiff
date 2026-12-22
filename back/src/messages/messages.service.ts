import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq, inArray, isNull, lt, notInArray, or, sql } from 'drizzle-orm';
import { personColumns, toPerson } from '../common/person.js';
import { decodeCursor, encodeCursor } from '../common/schemas.js';
import type { Database } from '../db/database.js';
import { type CallLog, type MessageRow, type StoryRef, customStickers, messages, users } from '../db/schema.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { RelationsService } from '../social/relations.service.js';

export const MAX_MESSAGE_LENGTH = 2000;
/** Voice notes: 3 minutes at most (the front stops recording there). */
export const MAX_VOICE_SECONDS = 180;

export function toMessage(m: MessageRow) {
  return {
    id: m.id,
    from: m.senderId,
    to: m.recipientId,
    kind: m.kind,
    text: m.text,
    photo: m.photo,
    audio: m.audio,
    audioSeconds: m.audioSeconds,
    sticker: m.sticker,
    stickerUrl: m.stickerUrl,
    story: m.story,
    call: m.call,
    createdAt: m.createdAt,
    readAt: m.readAt,
  };
}

const between = (a: string, b: string) =>
  or(and(eq(messages.senderId, a), eq(messages.recipientId, b)), and(eq(messages.senderId, b), eq(messages.recipientId, a)));

@Injectable()
export class MessagesService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly relations: RelationsService,
    private readonly realtime: RealtimeService,
  ) {}

  /** Messages and calls are only between friends who did not block each other. */
  async assertCanTalk(userId: string, otherId: string) {
    if (userId === otherId) throw new BadRequestException('Vous ne pouvez pas vous écrire à vous-même.');
    if (await this.relations.isBlockedBetween(userId, otherId)) throw new NotFoundException('Membre introuvable.');
    if (!(await this.relations.areFriends(userId, otherId))) throw new ForbiddenException('Vous pouvez seulement échanger avec vos amis.');
  }

  /** One line per person the member talked with: last message, unread count, whether they are connected. */
  async conversations(userId: string) {
    const latest = await this.db.execute<{ other_id: string; id: string }>(sql`
      select distinct on (other_id) other_id, id
      from (
        select id, created_at,
          case when sender_id = ${userId} then recipient_id else sender_id end as other_id
        from messages
        where sender_id = ${userId} or recipient_id = ${userId}
      ) m
      order by other_id, created_at desc, id desc`);
    const hidden = new Set(await this.relations.hiddenIds(userId));
    const pairs = latest.rows.filter((r) => !hidden.has(r.other_id));
    if (!pairs.length) return [];

    const [lastRows, people, unread] = await Promise.all([
      this.db.select().from(messages).where(inArray(messages.id, pairs.map((p) => p.id))),
      this.db.select(personColumns).from(users).where(inArray(users.id, pairs.map((p) => p.other_id))),
      this.db
        .select({ senderId: messages.senderId, count: sql<number>`count(*)::int` })
        .from(messages)
        .where(and(eq(messages.recipientId, userId), isNull(messages.readAt)))
        .groupBy(messages.senderId),
    ]);
    const lastById = new Map(lastRows.map((m) => [m.id, m]));
    const personById = new Map(people.map((p) => [p.id, toPerson(p)]));
    const unreadBy = new Map(unread.map((u) => [u.senderId, u.count]));

    return pairs
      .map((p) => ({
        person: personById.get(p.other_id),
        last: toMessage(lastById.get(p.id)!),
        unread: unreadBy.get(p.other_id) ?? 0,
        online: this.realtime.isOnline(p.other_id),
      }))
      .filter((c) => c.person)
      .sort((a, b) => b.last.createdAt.getTime() - a.last.createdAt.getTime());
  }

  /** Messages with one person, newest first (the front reverses them), 50 per page. */
  async thread(userId: string, otherId: string, q: { limit: number; cursor?: string }) {
    if (await this.relations.isBlockedBetween(userId, otherId)) throw new NotFoundException('Membre introuvable.');
    const [other] = await this.db.select(personColumns).from(users).where(eq(users.id, otherId)).limit(1);
    if (!other) throw new NotFoundException('Membre introuvable.');

    const conditions = [between(userId, otherId)];
    const cursor = decodeCursor(q.cursor);
    if (cursor) conditions.push(or(lt(messages.createdAt, cursor.createdAt), and(eq(messages.createdAt, cursor.createdAt), lt(messages.id, cursor.id)))!);
    const rows = await this.db
      .select()
      .from(messages)
      .where(and(...conditions))
      .orderBy(desc(messages.createdAt), desc(messages.id))
      .limit(q.limit + 1);
    const page = rows.slice(0, q.limit);
    const last = page.at(-1);
    return {
      person: toPerson(other),
      online: this.realtime.isOnline(otherId),
      canMessage: await this.relations.areFriends(userId, otherId),
      items: page.map(toMessage),
      nextCursor: rows.length > q.limit && last ? encodeCursor(last.createdAt, last.id) : null,
    };
  }

  async send(userId: string, otherId: string, body: { text: string; photo?: string | null; audio?: string | null; audioSeconds?: number | null; sticker?: string | null; customStickerId?: string | null; story?: StoryRef | null }) {
    const text = body.text.trim();
    // A sticker is sent on its own, like a big emoji.
    if (body.customStickerId) return this.sendCustomSticker(userId, otherId, body.customStickerId);
    if (body.sticker) return this.sendSticker(userId, otherId, body.sticker);
    if (!text && !body.photo && !body.audio) throw new BadRequestException('Le message est vide.');
    await this.assertCanTalk(userId, otherId);
    const [row] = await this.db
      .insert(messages)
      .values({
        senderId: userId,
        recipientId: otherId,
        text,
        photo: body.photo ?? null,
        audio: body.audio ?? null,
        audioSeconds: body.audio ? (body.audioSeconds ?? null) : null,
        story: body.story ?? null,
      })
      .returning();
    return this.deliver(row!);
  }

  private async sendSticker(userId: string, otherId: string, sticker: string) {
    await this.assertCanTalk(userId, otherId);
    const [row] = await this.db.insert(messages).values({ senderId: userId, recipientId: otherId, sticker }).returning();
    return this.deliver(row!);
  }

  /** One of the sender's own stickers: its image goes with the message, so it stays even if the sticker is deleted. */
  private async sendCustomSticker(userId: string, otherId: string, stickerId: string) {
    const [sticker] = await this.db
      .select({ url: customStickers.url })
      .from(customStickers)
      .where(and(eq(customStickers.id, stickerId), eq(customStickers.ownerId, userId)))
      .limit(1);
    if (!sticker) throw new NotFoundException('Sticker introuvable.');
    await this.assertCanTalk(userId, otherId);
    const [row] = await this.db.insert(messages).values({ senderId: userId, recipientId: otherId, sticker: 'custom', stickerUrl: sticker.url }).returning();
    return this.deliver(row!);
  }

  /** Call history line in the thread (written by the calls module when a call ends). */
  async logCall(callerId: string, calleeId: string, call: CallLog) {
    const [row] = await this.db.insert(messages).values({ senderId: callerId, recipientId: calleeId, kind: 'call', call }).returning();
    return this.deliver(row!);
  }

  /** Marks the person's messages as read, and tells them (read receipts). */
  async markRead(userId: string, otherId: string) {
    const updated = await this.db
      .update(messages)
      .set({ readAt: new Date() })
      .where(and(eq(messages.senderId, otherId), eq(messages.recipientId, userId), isNull(messages.readAt)))
      .returning({ id: messages.id });
    if (updated.length) this.realtime.publish(otherId, 'read', { by: userId, at: new Date() });
    return { read: updated.length };
  }

  async unreadCount(userId: string) {
    const hidden = await this.relations.hiddenIds(userId);
    const [row] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(messages)
      .where(
        and(
          eq(messages.recipientId, userId),
          isNull(messages.readAt),
          hidden.length ? notInArray(messages.senderId, hidden) : undefined,
        ),
      );
    return { count: row?.count ?? 0 };
  }

  /** Pushes the new message to both members (the sender may have other tabs open). */
  private deliver(row: MessageRow) {
    const message = toMessage(row);
    this.realtime.publish(row.recipientId, 'message', message);
    this.realtime.publish(row.senderId, 'message', message);
    return message;
  }
}
