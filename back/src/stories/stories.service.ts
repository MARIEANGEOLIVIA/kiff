import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, eq, gt, inArray } from 'drizzle-orm';
import { personColumns, toPerson } from '../common/person.js';
import { type Database, isUniqueViolation } from '../db/database.js';
import { repostInfo } from '../common/reposts.js';
import { stories, storyViews, users } from '../db/schema.js';
import { MediaService } from '../media/media.service.js';
import { MessagesService } from '../messages/messages.service.js';
import { RelationsService } from '../social/relations.service.js';
import { STORY_TTL_MS } from './story-ttl.js';

export { STORY_TTL_MS };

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
    const info = await this.repostInfos(viewerId, rows.map((r) => r.story));
    return rows.map((r, i) => ({
      id: r.story.id,
      author: toPerson(r.author),
      photo: r.story.photo,
      createdAt: r.story.createdAt,
      seen: seenSet.has(r.story.id),
      ...info[i]!,
    }));
  }

  /**
   * Republishes a friend's story among the member's own (24 h from now), credited to its author.
   * Only if the author allows it (Paramètres), once per story; a repost of a repost republishes the original.
   */
  async repost(userId: string, id: string) {
    let original = await this.online(userId, id);
    if (original.repostOfId) original = await this.online(userId, original.repostOfId);
    if (original.authorId === userId) throw new BadRequestException('C’est déjà votre story.');
    const [author] = await this.db.select({ allowReposts: users.allowReposts }).from(users).where(eq(users.id, original.authorId));
    if (!author?.allowReposts) throw new ForbiddenException('Son auteur n’autorise pas la republication.');
    let s: typeof stories.$inferSelect;
    try {
      [s] = (await this.db.insert(stories).values({ authorId: userId, photo: original.photo, repostOfId: original.id }).returning()) as [typeof stories.$inferSelect];
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('Vous avez déjà republié cette story.');
      throw error;
    }
    const [me] = await this.db.select(personColumns).from(users).where(eq(users.id, userId));
    const [info] = await this.repostInfos(userId, [s]);
    return { id: s.id, author: toPerson(me!), photo: s.photo, createdAt: s.createdAt, seen: false, ...info! };
  }

  /** A story the member may see: their own or a friend's, still online. */
  private async online(userId: string, id: string) {
    const [s] = await this.db.select().from(stories).where(eq(stories.id, id)).limit(1);
    const visible = s && (s.authorId === userId || (await this.relations.areFriends(userId, s.authorId)));
    if (!s || !visible || s.createdAt.getTime() < Date.now() - STORY_TTL_MS) throw new NotFoundException('Story introuvable ou expirée.');
    return s;
  }

  /** repostOf and canRepost of each story (see repostInfo). */
  private async repostInfos(viewerId: string, rows: (typeof stories.$inferSelect)[]) {
    const ids = [...new Set(rows.map((s) => s.repostOfId).filter((x): x is string => Boolean(x)))];
    const found = ids.length ? await this.db.select({ id: stories.id, authorId: stories.authorId }).from(stories).where(inArray(stories.id, ids)) : [];
    const originals = new Map(found.map((o) => [o.id, o.authorId]));
    const peopleIds = [...new Set([...rows.map((s) => s.authorId), ...originals.values()])];
    const people = peopleIds.length
      ? await this.db
          .select({ ...personColumns, allowReposts: users.allowReposts })
          .from(users)
          .where(inArray(users.id, peopleIds))
      : [];
    const byId = new Map(people.map((p) => [p.id, toPerson(p)]));
    const allows = new Set(people.filter((p) => p.allowReposts).map((p) => p.id));
    return rows.map((s) => repostInfo(viewerId, s, originals, byId, allows));
  }

  async create(authorId: string, photo: string) {
    const [s] = await this.db.insert(stories).values({ authorId, photo }).returning();
    const [author] = await this.db.select(personColumns).from(users).where(eq(users.id, authorId));
    const [info] = await this.repostInfos(authorId, [s!]);
    return { id: s!.id, author: toPerson(author!), photo: s!.photo, createdAt: s!.createdAt, seen: false, ...info! };
  }

  async remove(userId: string, id: string) {
    const [s] = await this.db.select().from(stories).where(eq(stories.id, id)).limit(1);
    if (!s) throw new NotFoundException('Story introuvable.');
    if (s.authorId !== userId) throw new ForbiddenException('Vous ne pouvez supprimer que vos propres stories.');
    await this.db.delete(stories).where(eq(stories.id, id));
    // A repost's photo belongs to the original author: release() only deletes the member's own uploads.
    await this.mediaService.release(userId, [s.photo]);
  }

  async markSeen(userId: string, id: string) {
    const [s] = await this.db.select({ authorId: stories.authorId }).from(stories).where(eq(stories.id, id)).limit(1);
    if (!s || (s.authorId !== userId && !(await this.relations.areFriends(userId, s.authorId)))) throw new NotFoundException('Story introuvable.');
    await this.db.insert(storyViews).values({ storyId: id, userId }).onConflictDoNothing();
  }
}
