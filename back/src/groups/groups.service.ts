import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, desc, eq, inArray, lt, or, sql } from 'drizzle-orm';
import { peopleById, type Person } from '../common/person.js';
import { decodeCursor, encodeCursor } from '../common/schemas.js';
import type { Database } from '../db/database.js';
import { customStickers, groupMembers, groupMessages, groups } from '../db/schema.js';
import { MediaService } from '../media/media.service.js';
import { customStickerId } from '../messages/stickers.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { RelationsService } from '../social/relations.service.js';

export const MAX_GROUP_MEMBERS = 50;
export const MAX_GROUP_NAME = 60;

type GroupMessageRow = typeof groupMessages.$inferSelect;
type GroupRow = typeof groups.$inferSelect;

export interface GroupMessageInput {
  text: string;
  photo?: string | null;
  audio?: string | null;
  audioSeconds?: number | null;
  sticker?: string | null;
  customStickerId?: string | null;
  replyToId?: string | null;
}

function toReplyPreview(p: GroupMessageRow | undefined) {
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

/** Same shape as a private message (the front reuses its bubbles), plus the group id. */
function toGroupMessage(m: GroupMessageRow, parents?: Map<string, GroupMessageRow>) {
  return {
    id: m.id,
    groupId: m.groupId,
    from: m.senderId,
    kind: m.kind,
    text: m.text,
    photo: m.photo,
    audio: m.audio,
    audioSeconds: m.audioSeconds,
    sticker: m.sticker,
    stickerUrl: m.stickerUrl,
    replyTo: m.replyToId ? toReplyPreview(parents?.get(m.replyToId)) : null,
    editedAt: m.editedAt,
    deleted: Boolean(m.deletedAt),
    createdAt: m.createdAt,
  };
}

/**
 * Group conversations: created by a member with some of their friends, who all can write in it.
 * Admins (the creator first) rename it, change its photo, add their friends and remove members.
 * Everything is pushed live to the members: group_message, group_message_update, group_update, group_removed.
 */
@Injectable()
export class GroupsService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly relations: RelationsService,
    private readonly realtime: RealtimeService,
    private readonly media: MediaService,
  ) {}

  /** The member's groups, most recent activity first, with the last message and the unread count. */
  async list(userId: string) {
    const rows = await this.db.execute<{
      id: string;
      name: string;
      photo: string | null;
      role: 'admin' | 'member';
      members: number;
      unread: number;
      last_id: string | null;
      activity: Date | string;
    }>(sql`
      select g.id, g.name, g.photo, gm.role,
        (select count(*)::int from group_members x where x.group_id = g.id) as members,
        (select count(*)::int from group_messages m
           where m.group_id = g.id and m.created_at > gm.last_read_at and m.deleted_at is null
             and m.sender_id is distinct from ${userId} and m.kind = 'text') as unread,
        last.id as last_id,
        coalesce(last.created_at, g.created_at) as activity
      from group_members gm
      join groups g on g.id = gm.group_id
      left join lateral (
        select id, created_at from group_messages m where m.group_id = g.id order by created_at desc, id desc limit 1
      ) last on true
      where gm.user_id = ${userId}
      order by activity desc`);
    const lastIds = rows.rows.map((r) => r.last_id).filter((id): id is string => Boolean(id));
    const lasts = lastIds.length ? await this.db.select().from(groupMessages).where(inArray(groupMessages.id, lastIds)) : [];
    const lastById = new Map(lasts.map((m) => [m.id, m]));
    const people = await peopleById(this.db, lasts.map((m) => m.senderId));
    return rows.rows.map((r) => {
      const last = r.last_id ? lastById.get(r.last_id) : undefined;
      return {
        id: r.id,
        name: r.name,
        photo: r.photo,
        role: r.role,
        members: r.members,
        unread: r.unread,
        last: last ? { ...toGroupMessage(last), author: last.senderId ? (people.get(last.senderId) ?? null) : null } : null,
        activity: new Date(r.activity),
      };
    });
  }

  async create(userId: string, input: { name: string; photo?: string | null; memberIds: string[] }) {
    const others = await this.checkFriends(userId, input.memberIds);
    if (!others.length) throw new BadRequestException('Choisissez au moins un ami.');
    if (others.length + 1 > MAX_GROUP_MEMBERS) throw new BadRequestException(`${MAX_GROUP_MEMBERS} membres maximum.`);
    const [group] = await this.db.insert(groups).values({ name: input.name, photo: input.photo ?? null, createdBy: userId }).returning();
    await this.db.insert(groupMembers).values([
      { groupId: group!.id, userId, role: 'admin' as const },
      ...others.map((id) => ({ groupId: group!.id, userId: id, role: 'member' as const })),
    ]);
    const names = await this.names([userId]);
    await this.system(group!.id, `${names.get(userId)} a créé le groupe « ${input.name} »`);
    return this.detail(userId, group!.id);
  }

  /** Name, photo, members (with their role) and the member's own role. */
  async detail(userId: string, id: string) {
    const { group, me } = await this.membership(userId, id);
    const members = await this.db
      .select({ userId: groupMembers.userId, role: groupMembers.role, joinedAt: groupMembers.joinedAt })
      .from(groupMembers)
      .where(eq(groupMembers.groupId, id))
      .orderBy(asc(groupMembers.joinedAt));
    const people = await peopleById(
      this.db,
      members.map((m) => m.userId),
    );
    return {
      id: group.id,
      name: group.name,
      photo: group.photo,
      role: me.role,
      members: members.filter((m) => people.has(m.userId)).map((m) => ({ person: people.get(m.userId)!, role: m.role })),
      createdAt: group.createdAt,
    };
  }

  async update(userId: string, id: string, input: { name?: string; photo?: string | null }) {
    const { group } = await this.admin(userId, id);
    const patch: Partial<GroupRow> = {};
    if (input.name !== undefined && input.name !== group.name) patch.name = input.name;
    if (input.photo !== undefined && input.photo !== group.photo) patch.photo = input.photo;
    if (!Object.keys(patch).length) return this.detail(userId, id);
    await this.db.update(groups).set(patch).where(eq(groups.id, id));
    const who = (await this.names([userId])).get(userId);
    if (patch.name) await this.system(id, `${who} a renommé le groupe « ${patch.name} »`);
    if (patch.photo !== undefined) {
      await this.system(id, `${who} a changé la photo du groupe`);
      await this.media.release(userId, [group.photo]);
    }
    await this.notifyMembers(id, 'group_update', { id });
    return this.detail(userId, id);
  }

  /** An admin adds some of their friends. */
  async addMembers(userId: string, id: string, ids: string[]) {
    await this.admin(userId, id);
    const current = new Set(await this.memberIds(id));
    const added = (await this.checkFriends(userId, ids)).filter((m) => !current.has(m));
    if (!added.length) return this.detail(userId, id);
    if (current.size + added.length > MAX_GROUP_MEMBERS) throw new BadRequestException(`${MAX_GROUP_MEMBERS} membres maximum.`);
    await this.db.insert(groupMembers).values(added.map((m) => ({ groupId: id, userId: m }))).onConflictDoNothing();
    const names = await this.names([userId, ...added]);
    await this.system(id, `${names.get(userId)} a ajouté ${added.map((m) => names.get(m)).join(', ')}`);
    await this.notifyMembers(id, 'group_update', { id });
    return this.detail(userId, id);
  }

  /**
   * Removes a member: an admin removes someone, or a member leaves (memberId = themselves).
   * The last admin leaving hands over to the oldest member; the last member leaving deletes the group.
   */
  async removeMember(userId: string, id: string, memberId: string) {
    const { me } = await this.membership(userId, id);
    const leaving = memberId === userId;
    if (!leaving && me.role !== 'admin') throw new ForbiddenException('Seuls les admins peuvent retirer un membre.');
    const deleted = await this.db
      .delete(groupMembers)
      .where(and(eq(groupMembers.groupId, id), eq(groupMembers.userId, memberId)))
      .returning({ role: groupMembers.role });
    if (!deleted.length) throw new NotFoundException('Ce membre ne fait pas partie du groupe.');
    this.realtime.publish(memberId, 'group_removed', { id });

    const rest = await this.db
      .select({ userId: groupMembers.userId, role: groupMembers.role })
      .from(groupMembers)
      .where(eq(groupMembers.groupId, id))
      .orderBy(asc(groupMembers.joinedAt));
    if (!rest.length) {
      const [group] = await this.db.delete(groups).where(eq(groups.id, id)).returning();
      if (group?.createdBy) await this.media.release(group.createdBy, [group.photo]);
      return { left: true, deleted: true };
    }
    if (!rest.some((m) => m.role === 'admin')) {
      await this.db
        .update(groupMembers)
        .set({ role: 'admin' })
        .where(and(eq(groupMembers.groupId, id), eq(groupMembers.userId, rest[0]!.userId)));
    }
    const names = await this.names([userId, memberId]);
    await this.system(id, leaving ? `${names.get(userId)} a quitté le groupe` : `${names.get(userId)} a retiré ${names.get(memberId)}`);
    await this.notifyMembers(id, 'group_update', { id });
    return leaving ? { left: true, deleted: false } : this.detail(userId, id);
  }

  /** An admin makes another member admin (or a simple member again). */
  async setRole(userId: string, id: string, memberId: string, role: 'admin' | 'member') {
    await this.admin(userId, id);
    if (memberId === userId) throw new BadRequestException('Vous ne pouvez pas changer votre propre rôle.');
    const updated = await this.db
      .update(groupMembers)
      .set({ role })
      .where(and(eq(groupMembers.groupId, id), eq(groupMembers.userId, memberId)))
      .returning({ userId: groupMembers.userId });
    if (!updated.length) throw new NotFoundException('Ce membre ne fait pas partie du groupe.');
    await this.notifyMembers(id, 'group_update', { id });
    return this.detail(userId, id);
  }

  /* ---------- Messages ---------- */

  async messages(userId: string, id: string, q: { limit: number; cursor?: string }) {
    await this.membership(userId, id);
    const conditions = [eq(groupMessages.groupId, id)];
    const cursor = decodeCursor(q.cursor);
    if (cursor) conditions.push(or(lt(groupMessages.createdAt, cursor.createdAt), and(eq(groupMessages.createdAt, cursor.createdAt), lt(groupMessages.id, cursor.id)))!);
    const rows = await this.db
      .select()
      .from(groupMessages)
      .where(and(...conditions))
      .orderBy(desc(groupMessages.createdAt), desc(groupMessages.id))
      .limit(q.limit + 1);
    const page = rows.slice(0, q.limit);
    const last = page.at(-1);
    const parents = await this.parentsOf(page);
    return {
      items: page.map((m) => toGroupMessage(m, parents)),
      nextCursor: rows.length > q.limit && last ? encodeCursor(last.createdAt, last.id) : null,
    };
  }

  async send(userId: string, id: string, body: GroupMessageInput) {
    await this.membership(userId, id);
    const replyToId = body.replyToId ? await this.replyTarget(id, body.replyToId) : null;
    const values: typeof groupMessages.$inferInsert = { groupId: id, senderId: userId, replyToId };
    if (body.customStickerId) {
      const [sticker] = await this.db
        .select({ url: customStickers.url, kind: customStickers.kind })
        .from(customStickers)
        .where(and(eq(customStickers.id, body.customStickerId), eq(customStickers.ownerId, userId)))
        .limit(1);
      if (!sticker) throw new NotFoundException('Sticker introuvable.');
      Object.assign(values, { sticker: customStickerId(sticker.kind), stickerUrl: sticker.url });
    } else if (body.sticker) {
      values.sticker = body.sticker;
    } else {
      const text = body.text.trim();
      if (!text && !body.photo && !body.audio) throw new BadRequestException('Le message est vide.');
      Object.assign(values, { text, photo: body.photo ?? null, audio: body.audio ?? null, audioSeconds: body.audio ? (body.audioSeconds ?? null) : null });
    }
    const [row] = await this.db.insert(groupMessages).values(values).returning();
    // The sender has read everything up to their own message.
    await this.db
      .update(groupMembers)
      .set({ lastReadAt: row!.createdAt })
      .where(and(eq(groupMembers.groupId, id), eq(groupMembers.userId, userId)));
    return this.publish('group_message', row!);
  }

  async editMessage(userId: string, id: string, messageId: string, text: string) {
    const m = await this.ownMessage(userId, id, messageId);
    if (m.audio || m.sticker) throw new BadRequestException('Ce message ne peut pas être modifié.');
    const value = text.trim();
    if (!value && !m.photo) throw new BadRequestException('Le message est vide.');
    const [row] = await this.db.update(groupMessages).set({ text: value, editedAt: new Date() }).where(eq(groupMessages.id, messageId)).returning();
    return this.publish('group_message_update', row!);
  }

  /** « Supprimer pour tout le monde » : the sender, or an admin of the group. */
  async deleteMessage(userId: string, id: string, messageId: string) {
    const { me } = await this.membership(userId, id);
    const [m] = await this.db
      .select()
      .from(groupMessages)
      .where(and(eq(groupMessages.id, messageId), eq(groupMessages.groupId, id), eq(groupMessages.kind, 'text')))
      .limit(1);
    if (!m) throw new NotFoundException('Message introuvable.');
    if (m.senderId !== userId && me.role !== 'admin') throw new ForbiddenException('Vous ne pouvez supprimer que vos propres messages.');
    if (m.deletedAt) throw new BadRequestException('Ce message a déjà été supprimé.');
    const [row] = await this.db
      .update(groupMessages)
      .set({ deletedAt: new Date(), text: '', photo: null, audio: null, audioSeconds: null, sticker: null, stickerUrl: null })
      .where(eq(groupMessages.id, messageId))
      .returning();
    if (m.senderId) await this.media.release(m.senderId, [m.photo, m.audio]);
    return this.publish('group_message_update', row!);
  }

  async markRead(userId: string, id: string) {
    await this.membership(userId, id);
    await this.db
      .update(groupMembers)
      .set({ lastReadAt: new Date() })
      .where(and(eq(groupMembers.groupId, id), eq(groupMembers.userId, userId)));
    return { read: true };
  }

  /** Unread messages in all the member's groups (added to the messaging badge). */
  async unreadTotal(userId: string) {
    const rows = await this.db.execute<{ n: number }>(sql`
      select count(*)::int as n from group_messages m
      join group_members gm on gm.group_id = m.group_id and gm.user_id = ${userId}
      where m.created_at > gm.last_read_at and m.deleted_at is null and m.kind = 'text' and m.sender_id is distinct from ${userId}`);
    return rows.rows[0]?.n ?? 0;
  }

  /* ---------- Helpers ---------- */

  private async membership(userId: string, id: string) {
    const [row] = await this.db
      .select({ group: groups, role: groupMembers.role })
      .from(groupMembers)
      .innerJoin(groups, eq(groups.id, groupMembers.groupId))
      .where(and(eq(groupMembers.groupId, id), eq(groupMembers.userId, userId)))
      .limit(1);
    if (!row) throw new NotFoundException('Groupe introuvable.');
    return { group: row.group, me: { role: row.role } };
  }

  private async admin(userId: string, id: string) {
    const m = await this.membership(userId, id);
    if (m.me.role !== 'admin') throw new ForbiddenException('Seuls les admins du groupe peuvent faire cela.');
    return m;
  }

  /** Only friends can be added (duplicates and the member themselves are ignored). */
  private async checkFriends(userId: string, ids: string[]) {
    const wanted = [...new Set(ids)].filter((id) => id !== userId);
    if (!wanted.length) return [];
    const friends = new Set(await this.relations.friendIds(userId));
    if (wanted.some((id) => !friends.has(id))) throw new BadRequestException('Vous pouvez seulement ajouter vos amis.');
    return wanted;
  }

  private async memberIds(id: string) {
    return (await this.db.select({ userId: groupMembers.userId }).from(groupMembers).where(eq(groupMembers.groupId, id))).map((m) => m.userId);
  }

  private async names(ids: string[]) {
    const people: Map<string, Person> = await peopleById(this.db, ids);
    return new Map(ids.map((id) => [id, people.get(id)?.first ?? 'Quelqu’un']));
  }

  private async ownMessage(userId: string, id: string, messageId: string) {
    await this.membership(userId, id);
    const [m] = await this.db
      .select()
      .from(groupMessages)
      .where(and(eq(groupMessages.id, messageId), eq(groupMessages.groupId, id)))
      .limit(1);
    if (!m || m.kind !== 'text') throw new NotFoundException('Message introuvable.');
    if (m.senderId !== userId) throw new ForbiddenException('Vous ne pouvez modifier que vos propres messages.');
    if (m.deletedAt) throw new BadRequestException('Ce message a été supprimé.');
    return m;
  }

  private async replyTarget(groupId: string, id: string) {
    const [m] = await this.db
      .select({ id: groupMessages.id, deletedAt: groupMessages.deletedAt, kind: groupMessages.kind })
      .from(groupMessages)
      .where(and(eq(groupMessages.id, id), eq(groupMessages.groupId, groupId)))
      .limit(1);
    if (!m || m.kind !== 'text') throw new NotFoundException('Message introuvable.');
    if (m.deletedAt) throw new BadRequestException('Ce message a été supprimé.');
    return m.id;
  }

  private async parentsOf(rows: GroupMessageRow[]) {
    const ids = [...new Set(rows.map((r) => r.replyToId).filter((id): id is string => Boolean(id)))];
    if (!ids.length) return new Map<string, GroupMessageRow>();
    const parents = await this.db.select().from(groupMessages).where(inArray(groupMessages.id, ids));
    return new Map(parents.map((p) => [p.id, p]));
  }

  /** « Awa a ajouté Kofi » : a line in the conversation, pushed like a message. */
  private async system(groupId: string, text: string) {
    const [row] = await this.db.insert(groupMessages).values({ groupId, kind: 'system', text }).returning();
    await this.publish('group_message', row!);
  }

  private async publish(type: 'group_message' | 'group_message_update', row: GroupMessageRow) {
    const message = toGroupMessage(row, await this.parentsOf([row]));
    await this.notifyMembers(row.groupId, type, message);
    return message;
  }

  private async notifyMembers(groupId: string, type: 'group_message' | 'group_message_update' | 'group_update', data: unknown) {
    for (const id of await this.memberIds(groupId)) this.realtime.publish(id, type, data);
  }
}
