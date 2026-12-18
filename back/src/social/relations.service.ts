import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq, or } from 'drizzle-orm';
import type { Database } from '../db/database.js';
import { blocks, friendRequests } from '../db/schema.js';

/** Who is friends with whom, and who blocked whom: read by most features. */
@Injectable()
export class RelationsService {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  async friendIds(userId: string): Promise<string[]> {
    const rows = await this.db
      .select({ fromId: friendRequests.fromId, toId: friendRequests.toId })
      .from(friendRequests)
      .where(and(eq(friendRequests.status, 'accepted'), or(eq(friendRequests.fromId, userId), eq(friendRequests.toId, userId))));
    return rows.map((r) => (r.fromId === userId ? r.toId : r.fromId));
  }

  async areFriends(a: string, b: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: friendRequests.id })
      .from(friendRequests)
      .where(
        and(
          eq(friendRequests.status, 'accepted'),
          or(and(eq(friendRequests.fromId, a), eq(friendRequests.toId, b)), and(eq(friendRequests.fromId, b), eq(friendRequests.toId, a))),
        ),
      )
      .limit(1);
    return Boolean(row);
  }

  /** Ids hidden from this user: those they blocked and those who blocked them. */
  async hiddenIds(userId: string): Promise<string[]> {
    const rows = await this.db
      .select({ blockerId: blocks.blockerId, blockedId: blocks.blockedId })
      .from(blocks)
      .where(or(eq(blocks.blockerId, userId), eq(blocks.blockedId, userId)));
    return rows.map((r) => (r.blockerId === userId ? r.blockedId : r.blockerId));
  }

  async isBlockedBetween(a: string, b: string): Promise<boolean> {
    const [row] = await this.db
      .select({ a: blocks.blockerId })
      .from(blocks)
      .where(or(and(eq(blocks.blockerId, a), eq(blocks.blockedId, b)), and(eq(blocks.blockerId, b), eq(blocks.blockedId, a))))
      .limit(1);
    return Boolean(row);
  }
}
