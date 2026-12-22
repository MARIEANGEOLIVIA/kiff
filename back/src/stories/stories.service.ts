import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, eq, gt, inArray } from 'drizzle-orm';
import { personColumns, toPerson } from '../common/person.js';
import type { Database } from '../db/database.js';
import { stories, storyViews, users } from '../db/schema.js';
import { MediaService } from '../media/media.service.js';
import { MessagesService } from '../messages/messages.service.js';
import { RelationsService } from '../social/relations.service.js';

export const STORY_TTL_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class StoriesService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly relations: RelationsService,
    private readonly mediaService: MediaService,
    private readonly messages: MessagesService,
  ) {}

  /**
   * Reply to a friend's story, or react with an emoji: it arrives in their messages, with the story's photo.
   * Only while the story is online (24 h), and only between friends (same rule as messages).
   */
  async reply(userId: string, id: string, body: { text?: string; reaction?: string }) {
    const [s] = await this.db.select().from(stories).where(eq(stories.id, id)).limit(1);
    if (!s || s.createdAt.getTime() < Date.now() - STORY_TTL_MS) throw new NotFoundException('Story introuvable ou expirée.');
    if (s.authorId === userId) throw new BadRequestException('Vous ne pouvez pas répondre à votre propre story.');
    const text = body.reaction ?? body.text?.trim() ?? '';
    if (!text) throw new BadRequestException('Écrivez un message ou choisissez une réaction.');
    return this.messages.send(userId, s.authorId, { text, story: { id: s.id, photo: s.photo, reaction: Boolean(body.reaction) } });
  }

  /** Stories of the last 24 hours from the viewer and their friends, oldest first. */
  async list(viewerId: string) {
    const authorIds = [viewerId, ...(await this.relations.friendIds(viewerId))];
    const rows = await this.db
      .select({ story: stories, author: personColumns })
      .from(stories)
      .innerJoin(users, eq(users.id, stories.authorId))
      .where(and(inArray(stories.authorId, authorIds), gt(stories.createdAt, new Date(Date.now() - STORY_TTL_MS))))
      .orderBy(asc(stories.createdAt));
    const ids = rows.map((r) => r.story.id);
    const seen = ids.length
      ? await this.db
          .select({ storyId: storyViews.storyId })
          .from(storyViews)
          .where(and(eq(storyViews.userId, viewerId), inArray(storyViews.storyId, ids)))
      : [];
    const seenSet = new Set(seen.map((s) => s.storyId));
    return rows.map((r) => ({
      id: r.story.id,
      author: toPerson(r.author),
      photo: r.story.photo,
      createdAt: r.story.createdAt,
      seen: seenSet.has(r.story.id),
    }));
  }

  async create(authorId: string, photo: string) {
    const [s] = await this.db.insert(stories).values({ authorId, photo }).returning();
    const [author] = await this.db.select(personColumns).from(users).where(eq(users.id, authorId));
    return { id: s!.id, author: toPerson(author!), photo: s!.photo, createdAt: s!.createdAt, seen: false };
  }

  async remove(userId: string, id: string) {
    const [s] = await this.db.select().from(stories).where(eq(stories.id, id)).limit(1);
    if (!s) throw new NotFoundException('Story introuvable.');
    if (s.authorId !== userId) throw new ForbiddenException('Vous ne pouvez supprimer que vos propres stories.');
    await this.db.delete(stories).where(eq(stories.id, id));
    await this.mediaService.release(userId, [s.photo]);
  }

  async markSeen(userId: string, id: string) {
    const [s] = await this.db.select({ authorId: stories.authorId }).from(stories).where(eq(stories.id, id)).limit(1);
    if (!s || (s.authorId !== userId && !(await this.relations.areFriends(userId, s.authorId)))) throw new NotFoundException('Story introuvable.');
    await this.db.insert(storyViews).values({ storyId: id, userId }).onConflictDoNothing();
  }
}
