import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq, inArray, isNull, lt, notInArray, or, sql } from 'drizzle-orm';
import { personColumns, toPerson } from '../common/person.js';
import { decodeCursor, encodeCursor } from '../common/schemas.js';
import type { Database } from '../db/database.js';
import { customStickerId } from './stickers.service.js';
import { type CallLog, type MessageRow, type SharedRef, type StoryRef, customStickers, loops, messages, posts, stories, users } from '../db/schema.js';
import { STORY_TTL_MS } from '../stories/story-ttl.js';
import { GroupsService } from '../groups/groups.service.js';
import { MediaService } from '../media/media.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { RelationsService } from '../social/relations.service.js';

export const MAX_MESSAGE_LENGTH = 2000;
/** Voice notes: 3 minutes at most (the front stops recording there). */
export const MAX_VOICE_SECONDS = 180;

/** What a reply shows of the message it answers: who wrote it and a short preview. */
function toReplyPreview(p: MessageRow | undefined) {
  if (!p) return null;
  const deleted = Boolean(p.deletedAt);
  return {
    id: p.id,
    from: p.senderId,
    text: deleted ? '' : p.text.slice(0, 140),
    photo: deleted ? null : p.photo,
    audio: !deleted && Boolean(p.audio),
    sticker: deleted ? null : p.sticker,
    stickerUrl: deleted ? null : p.stickerUrl,
    deleted,
  };
}

/** `parents`: the messages replied to (see MessagesService.parentsOf), for the reply previews. */
export function toMessage(m: MessageRow, parents?: Map<string, MessageRow>) {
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
    shared: m.shared,
    call: m.call,
    replyTo: m.replyToId ? toReplyPreview(parents?.get(m.replyToId)) : null,
    editedAt: m.editedAt,
    deleted: Boolean(m.deletedAt),
    createdAt: m.createdAt,
    readAt: m.readAt,
  };
}

const between = (a: string, b: string) =>
  or(and(eq(messages.senderId, a), eq(messages.recipientId, b)), and(eq(messages.senderId, b), eq(messages.recipientId, a)));

/** Messages the member did not delete « pour moi ». */
const visibleTo = (userId: string) =>
  or(and(eq(messages.senderId, userId), eq(messages.hiddenBySender, false)), and(eq(messages.recipientId, userId), eq(messages.hiddenByRecipient, false)));

type SendBody = {
  text: string;
  photo?: string | null;
  audio?: string | null;
  audioSeconds?: number | null;
  sticker?: string | null;
  customStickerId?: string | null;
  replyToId?: string | null;
  story?: StoryRef | null;
};

@Injectable()
export class MessagesService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly relations: RelationsService,
    private readonly realtime: RealtimeService,
    private readonly media: MediaService,
    private readonly groups: GroupsService,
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
        where (sender_id = ${userId} and not hidden_by_sender) or (recipient_id = ${userId} and not hidden_by_recipient)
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
        .where(and(eq(messages.recipientId, userId), isNull(messages.readAt), isNull(messages.deletedAt), eq(messages.hiddenByRecipient, false)))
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

    const conditions = [between(userId, otherId), visibleTo(userId)];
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
    const parents = await this.parentsOf(page);
    return {
      person: toPerson(other),
      online: this.realtime.isOnline(otherId),
      canMessage: await this.relations.areFriends(userId, otherId),
      items: page.map((m) => toMessage(m, parents)),
      nextCursor: rows.length > q.limit && last ? encodeCursor(last.createdAt, last.id) : null,
    };
  }

  async send(userId: string, otherId: string, body: SendBody) {
    const text = body.text.trim();
    const replyToId = body.replyToId ? await this.replyTarget(userId, otherId, body.replyToId) : null;
    // A sticker is sent on its own, like a big emoji.
    if (body.customStickerId) return this.sendCustomSticker(userId, otherId, body.customStickerId, replyToId);
    if (body.sticker) return this.sendSticker(userId, otherId, body.sticker, replyToId);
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
        replyToId,
      })
      .returning();
    return this.deliver(row!);
  }

  /**
   * « Partager » : sends a post, loop or story to a friend, with an optional word. Allowed for the member's own
   * content, or when its author allows sharing (Paramètres). A repost shares its original. The friend must be
   * able to see it too (not blocked by its author; for a story, a friend of its author).
   */
  async share(userId: string, otherId: string, input: { kind: SharedRef['kind']; id: string; text: string }) {
    await this.assertCanTalk(userId, otherId);
    const item = await this.shareable(input.kind, input.id);
    if (!item) throw new NotFoundException('Contenu introuvable.');
    const { authorId } = item;
    if (authorId !== userId) {
      if (await this.relations.isBlockedBetween(userId, authorId)) throw new NotFoundException('Contenu introuvable.');
      if (input.kind === 'story' && !(await this.relations.areFriends(userId, authorId))) throw new NotFoundException('Contenu introuvable.');
      const [author] = await this.db.select({ allowReposts: users.allowReposts }).from(users).where(eq(users.id, authorId));
      if (!author?.allowReposts) throw new ForbiddenException('Son auteur n’autorise pas le partage.');
    }
    if (authorId !== otherId) {
      const hiddenFromFriend = await this.relations.isBlockedBetween(otherId, authorId);
      const notStoryFriend = input.kind === 'story' && !(await this.relations.areFriends(otherId, authorId));
      if (hiddenFromFriend || notStoryFriend) throw new ForbiddenException('Ce membre ne peut pas voir ce contenu.');
    }
    const [author] = await this.db.select(personColumns).from(users).where(eq(users.id, authorId));
    const person = toPerson(author!);
    const shared: SharedRef = {
      kind: input.kind,
      id: item.id,
      author: { id: person.id, name: person.name, handle: person.handle, photo: person.photo },
      text: item.text.slice(0, 300),
      image: item.image,
      video: item.video,
    };
    const [row] = await this.db.insert(messages).values({ senderId: userId, recipientId: otherId, text: input.text.trim(), shared }).returning();
    return this.deliver(row!);
  }

  /** The post, loop or story to share (the original of a repost), as the message will show it; null if gone. */
  private async shareable(kind: SharedRef['kind'], id: string, depth = 0): Promise<{ id: string; authorId: string; text: string; image: string | null; video: string | null } | null> {
    if (kind === 'post') {
      const [p] = await this.db.select().from(posts).where(eq(posts.id, id)).limit(1);
      if (!p) return null;
      if (p.repostOfId && depth === 0) return this.shareable(kind, p.repostOfId, 1);
      return { id: p.id, authorId: p.authorId, text: p.text, image: p.photos[0] ?? null, video: null };
    }
    if (kind === 'loop') {
      const [l] = await this.db.select().from(loops).where(eq(loops.id, id)).limit(1);
      if (!l) return null;
      if (l.repostOfId && depth === 0) return this.shareable(kind, l.repostOfId, 1);
      return { id: l.id, authorId: l.authorId, text: l.caption, image: l.kind === 'image' ? l.src : null, video: l.kind === 'video' ? l.src : null };
    }
    const [st] = await this.db.select().from(stories).where(eq(stories.id, id)).limit(1);
    if (!st || st.createdAt.getTime() < Date.now() - STORY_TTL_MS) return null;
    if (st.repostOfId && depth === 0) return this.shareable(kind, st.repostOfId, 1);
    return { id: st.id, authorId: st.authorId, text: '', image: st.photo, video: null };
  }

  /** The message replied to must belong to this conversation, be visible to the member and not deleted. */
  private async replyTarget(userId: string, otherId: string, id: string) {
    const [m] = await this.db
      .select({ id: messages.id, deletedAt: messages.deletedAt })
      .from(messages)
      .where(and(eq(messages.id, id), between(userId, otherId), visibleTo(userId)))
      .limit(1);
    if (!m) throw new NotFoundException('Message introuvable.');
    if (m.deletedAt) throw new BadRequestException('Ce message a été supprimé.');
    return m.id;
  }

  /** Changes the text of one of the member's messages (text or photo caption; not voice notes, stickers or calls). */
  async edit(userId: string, id: string, text: string) {
    const m = await this.own(userId, id);
    if (m.kind !== 'text' || m.audio || m.sticker || m.story?.reaction) throw new BadRequestException('Ce message ne peut pas être modifié.');
    const value = text.trim();
    if (!value && !m.photo) throw new BadRequestException('Le message est vide.');
    const [row] = await this.db.update(messages).set({ text: value, editedAt: new Date() }).where(eq(messages.id, id)).returning();
    return this.publishUpdate(row!);
  }

  /**
   * « Supprimer pour tout le monde » (the sender only): the content is wiped and its files deleted,
   * « Message supprimé » stays in both threads. « Supprimer pour moi »: hidden on the member's side only.
   */
  async remove(userId: string, id: string, scope: 'all' | 'me') {
    if (scope === 'all') {
      const m = await this.own(userId, id);
      const [row] = await this.db
        .update(messages)
        .set({ deletedAt: new Date(), text: '', photo: null, audio: null, audioSeconds: null, sticker: null, stickerUrl: null, story: null, shared: null })
        .where(eq(messages.id, id))
        .returning();
      // Custom stickers stay: they belong to the « Mes stickers » of whoever kept them.
      await this.media.release(userId, [m.photo, m.audio]);
      return this.publishUpdate(row!);
    }
    const [m] = await this.db
      .select()
      .from(messages)
      .where(and(eq(messages.id, id), or(eq(messages.senderId, userId), eq(messages.recipientId, userId)), visibleTo(userId)))
      .limit(1);
    if (!m) throw new NotFoundException('Message introuvable.');
    const mine = m.senderId === userId;
    await this.db
      .update(messages)
      .set(mine ? { hiddenBySender: true } : { hiddenByRecipient: true, readAt: m.readAt ?? new Date() })
      .where(eq(messages.id, id));
    const other = mine ? m.recipientId : m.senderId;
    // The member's other tabs drop it too.
    this.realtime.publish(userId, 'message_remove', { id, with: other });
    return { id, hidden: true };
  }

  private async own(userId: string, id: string) {
    const [m] = await this.db.select().from(messages).where(eq(messages.id, id)).limit(1);
    if (!m || (m.senderId !== userId && m.recipientId !== userId)) throw new NotFoundException('Message introuvable.');
    if (m.senderId !== userId) throw new ForbiddenException('Vous ne pouvez modifier ou supprimer que vos propres messages.');
    if (m.deletedAt) throw new BadRequestException('Ce message a déjà été supprimé.');
    return m;
  }

  /** The messages that rows reply to, by id (one query). */
  private async parentsOf(rows: MessageRow[]) {
    const ids = [...new Set(rows.map((r) => r.replyToId).filter((id): id is string => Boolean(id)))];
    if (!ids.length) return new Map<string, MessageRow>();
    const parents = await this.db.select().from(messages).where(inArray(messages.id, ids));
    return new Map(parents.map((p) => [p.id, p]));
  }

  /** An edited or deleted message, pushed to both members (with its reply preview). */
  private async publishUpdate(row: MessageRow) {
    const message = toMessage(row, await this.parentsOf([row]));
    this.realtime.publish(row.recipientId, 'message_update', message);
    this.realtime.publish(row.senderId, 'message_update', message);
    return message;
  }

  private async sendSticker(userId: string, otherId: string, sticker: string, replyToId: string | null) {
    await this.assertCanTalk(userId, otherId);
    const [row] = await this.db.insert(messages).values({ senderId: userId, recipientId: otherId, sticker, replyToId }).returning();
    return this.deliver(row!);
  }

  /** One of the sender's own stickers (image or video): its image goes with the message, so it stays even if the sticker is deleted. */
  private async sendCustomSticker(userId: string, otherId: string, stickerId: string, replyToId: string | null) {
    const [sticker] = await this.db
      .select({ url: customStickers.url, kind: customStickers.kind })
      .from(customStickers)
      .where(and(eq(customStickers.id, stickerId), eq(customStickers.ownerId, userId)))
      .limit(1);
    if (!sticker) throw new NotFoundException('Sticker introuvable.');
    await this.assertCanTalk(userId, otherId);
    const [row] = await this.db.insert(messages).values({ senderId: userId, recipientId: otherId, sticker: customStickerId(sticker.kind), stickerUrl: sticker.url, replyToId }).returning();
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
          isNull(messages.deletedAt),
          eq(messages.hiddenByRecipient, false),
          hidden.length ? notInArray(messages.senderId, hidden) : undefined,
        ),
      );
    // Group conversations count too: the badge covers the whole messaging.
    const groups = await this.groups.unreadTotal(userId);
    return { count: (row?.count ?? 0) + groups, groups };
  }

  /** Pushes the new message to both members (the sender may have other tabs open). */
  private async deliver(row: MessageRow) {
    const message = toMessage(row, await this.parentsOf([row]));
    this.realtime.publish(row.recipientId, 'message', message);
    this.realtime.publish(row.senderId, 'message', message);
    return message;
  }
}
