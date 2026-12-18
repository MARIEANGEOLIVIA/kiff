import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq, notInArray, or } from 'drizzle-orm';
import { personColumns, toPerson } from '../common/person.js';
import type { Database } from '../db/database.js';
import { isForeignKeyViolation } from '../db/database.js';
import { friendRequests, users } from '../db/schema.js';
import { RelationsService } from '../social/relations.service.js';

@Injectable()
export class FriendsService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly relations: RelationsService,
  ) {}

  /** Friends, requests received and requests sent, in one call. */
  async overview(userId: string) {
    const rows = await this.db
      .select({ request: friendRequests, other: personColumns })
      .from(friendRequests)
      .innerJoin(users, or(and(eq(friendRequests.fromId, userId), eq(users.id, friendRequests.toId)), and(eq(friendRequests.toId, userId), eq(users.id, friendRequests.fromId))))
      .where(or(eq(friendRequests.fromId, userId), eq(friendRequests.toId, userId)))
      .orderBy(desc(friendRequests.createdAt));
    const friends = [];
    const requests = [];
    const sent = [];
    for (const { request, other } of rows) {
      const person = toPerson(other);
      if (request.status === 'accepted') friends.push({ ...person, since: request.respondedAt ?? request.createdAt });
      else if (request.toId === userId) requests.push({ from: person, createdAt: request.createdAt });
      else sent.push({ to: person, createdAt: request.createdAt });
    }
    return { friends, requests, sent };
  }

  /** Members with no link to the user (not friends, no request either way, not blocked), newest first. */
  async suggestions(userId: string, limit: number) {
    const linked = await this.db
      .select({ fromId: friendRequests.fromId, toId: friendRequests.toId })
      .from(friendRequests)
      .where(or(eq(friendRequests.fromId, userId), eq(friendRequests.toId, userId)));
    const exclude = new Set([userId, ...(await this.relations.hiddenIds(userId))]);
    for (const l of linked) exclude.add(l.fromId === userId ? l.toId : l.fromId);
    const rows = await this.db
      .select(personColumns)
      .from(users)
      .where(and(notInArray(users.id, [...exclude]), eq(users.emailVerified, true)))
      .orderBy(desc(users.createdAt))
      .limit(limit);
    return rows.map(toPerson);
  }

  /** Sends a request. If the other person already asked, the request is accepted instead. */
  async request(fromId: string, toId: string): Promise<{ status: 'pending' | 'accepted' }> {
    if (fromId === toId) throw new BadRequestException('Vous ne pouvez pas vous ajouter vous-même.');
    if (await this.relations.isBlockedBetween(fromId, toId)) throw new NotFoundException('Membre introuvable.');
    const [reverse] = await this.db
      .select()
      .from(friendRequests)
      .where(and(eq(friendRequests.fromId, toId), eq(friendRequests.toId, fromId)))
      .limit(1);
    if (reverse) {
      if (reverse.status === 'accepted') throw new ConflictException('Vous êtes déjà amis.');
      await this.db.update(friendRequests).set({ status: 'accepted', respondedAt: new Date() }).where(eq(friendRequests.id, reverse.id));
      return { status: 'accepted' };
    }
    try {
      const inserted = await this.db.insert(friendRequests).values({ fromId, toId }).onConflictDoNothing().returning();
      if (!inserted.length) {
        const [existing] = await this.db
          .select({ status: friendRequests.status })
          .from(friendRequests)
          .where(and(eq(friendRequests.fromId, fromId), eq(friendRequests.toId, toId)));
        if (existing?.status === 'accepted') throw new ConflictException('Vous êtes déjà amis.');
      }
    } catch (error) {
      if (isForeignKeyViolation(error)) throw new NotFoundException('Membre introuvable.');
      throw error;
    }
    return { status: 'pending' };
  }

  async cancel(fromId: string, toId: string) {
    const deleted = await this.db
      .delete(friendRequests)
      .where(and(eq(friendRequests.fromId, fromId), eq(friendRequests.toId, toId), eq(friendRequests.status, 'pending')))
      .returning({ id: friendRequests.id });
    if (!deleted.length) throw new NotFoundException('Demande introuvable.');
  }

  async accept(userId: string, fromId: string) {
    const [updated] = await this.db
      .update(friendRequests)
      .set({ status: 'accepted', respondedAt: new Date() })
      .where(and(eq(friendRequests.fromId, fromId), eq(friendRequests.toId, userId), eq(friendRequests.status, 'pending')))
      .returning({ id: friendRequests.id });
    if (!updated) throw new NotFoundException('Demande introuvable.');
    const [friend] = await this.db.select(personColumns).from(users).where(eq(users.id, fromId));
    return toPerson(friend!);
  }

  async decline(userId: string, fromId: string) {
    const deleted = await this.db
      .delete(friendRequests)
      .where(and(eq(friendRequests.fromId, fromId), eq(friendRequests.toId, userId), eq(friendRequests.status, 'pending')))
      .returning({ id: friendRequests.id });
    if (!deleted.length) throw new NotFoundException('Demande introuvable.');
  }

  async unfriend(userId: string, otherId: string) {
    const deleted = await this.db
      .delete(friendRequests)
      .where(
        and(
          eq(friendRequests.status, 'accepted'),
          or(and(eq(friendRequests.fromId, userId), eq(friendRequests.toId, otherId)), and(eq(friendRequests.fromId, otherId), eq(friendRequests.toId, userId))),
        ),
      )
      .returning({ id: friendRequests.id });
    if (!deleted.length) throw new NotFoundException('Vous n’êtes pas amis.');
  }
}
