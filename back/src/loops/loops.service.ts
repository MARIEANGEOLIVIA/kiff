import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, count, desc, eq, inArray, lt, notInArray, or, sql, type SQL } from 'drizzle-orm';
import { type Person, peopleById, personColumns, toPerson } from '../common/person.js';
import { repostInfo } from '../common/reposts.js';
import { decodeCursor, encodeCursor } from '../common/schemas.js';
import { type Database, isUniqueViolation } from '../db/database.js';
import { loopComments, loopLikes, loops, loopSaves, media, type PostMusic, users } from '../db/schema.js';
import { MediaService } from '../media/media.service.js';
import type { VideoEdit } from '../media/storage.service.js';
import { RelationsService } from '../social/relations.service.js';

type LoopRow = typeof loops.$inferSelect;

const toLoopComment = (c: typeof loopComments.$inferSelect, author: Person, people: Map<string, Person>) => {
  const replyAuthor = c.replyToAuthorId ? people.get(c.replyToAuthorId) : undefined;
  // « En réponse à » : id null once the original message is deleted.
  return { id: c.id, author, text: c.text, replyTo: replyAuthor ? { id: c.replyToId, author: replyAuthor } : null, createdAt: c.createdAt };
};

@Injectable()
export class LoopsService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly relations: RelationsService,
    private readonly mediaService: MediaService,
  ) {}

  async list(viewerId: string, limit: number, cursorValue?: string, view: 'all' | 'mine' | 'saved' | 'user' = 'all', userId?: string) {
    const hidden = await this.relations.hiddenIds(viewerId);
    const conditions: (SQL | undefined)[] = [hidden.length ? notInArray(loops.authorId, hidden) : undefined];
    if (view === 'mine') conditions.push(eq(loops.authorId, viewerId));
    if (view === 'user') {
      if (!userId) throw new BadRequestException('userId est requis avec view=user.');
      conditions.push(eq(loops.authorId, userId));
    }
    const cursor = decodeCursor(cursorValue);
    if (cursor) conditions.push(or(lt(loops.createdAt, cursor.createdAt), and(eq(loops.createdAt, cursor.createdAt), lt(loops.id, cursor.id))));
    const base = this.db.select({ loop: loops }).from(loops);
    const query = view === 'saved' ? base.innerJoin(loopSaves, and(eq(loopSaves.loopId, loops.id), eq(loopSaves.userId, viewerId))) : base;
    const rows = await query
      .where(and(...conditions))
      .orderBy(desc(loops.createdAt), desc(loops.id))
      .limit(limit + 1);
    const page = rows.slice(0, limit).map((r) => r.loop);
    const last = page[page.length - 1];
    return { items: await this.hydrate(viewerId, page), nextCursor: rows.length > limit && last ? encodeCursor(last.createdAt, last.id) : null };
  }

  async create(authorId: string, input: { kind: 'video' | 'image'; src: string; caption: string; sound?: string; music?: PostMusic | null; edit?: VideoEdit }) {
    // The file must be the author's own upload of the right kind (demo images aside).
    const [file] = await this.db
      .select({ mime: media.mime })
      .from(media)
      .where(and(eq(media.url, input.src), eq(media.ownerId, authorId)))
      .limit(1);
    const isDemoImage = input.kind === 'image' && input.src.startsWith('/images/');
    if (!isDemoImage && (!file || !file.mime.startsWith(`${input.kind}/`))) {
      throw new BadRequestException(input.kind === 'video' ? 'Importez d’abord la vidéo (POST /media).' : 'Importez d’abord la photo (POST /media).');
    }
    // Edits (trim, speed, filter...) become a transformed version of the upload, made by Cloudinary.
    const src = input.kind === 'video' && input.edit ? await this.mediaService.editVideo(authorId, input.src, input.edit) : input.src;
    const [author] = await this.db.select(personColumns).from(users).where(eq(users.id, authorId));
    const [loop] = await this.db
      .insert(loops)
      .values({
        authorId,
        kind: input.kind,
        src,
        caption: input.caption,
        music: input.music ?? null,
        // With a song, the line under the loop names it instead of the original sound.
        sound: input.music
          ? [input.music.title, input.music.artist].filter(Boolean).join(' · ').slice(0, 80)
          : input.sound || `Son original · ${author!.firstName}`,
      })
      .returning();
    const [item] = await this.hydrate(authorId, [loop!]);
    return item;
  }

  /**
   * Republishes someone's loop on the member's own Loops, credited to its author. Only if the author allows it
   * (Paramètres), once per loop; a repost of a repost republishes the original.
   */
  async repost(userId: string, id: string, caption: string) {
    let original = await this.visible(userId, id);
    if (original.repostOfId) original = await this.visible(userId, original.repostOfId);
    if (original.authorId === userId) throw new BadRequestException('C’est déjà votre loop.');
    const [author] = await this.db.select({ allowReposts: users.allowReposts }).from(users).where(eq(users.id, original.authorId));
    if (!author?.allowReposts) throw new ForbiddenException('Son auteur n’autorise pas la republication.');
    try {
      const [loop] = await this.db
        .insert(loops)
        .values({ authorId: userId, kind: original.kind, src: original.src, caption, music: original.music, sound: original.sound, repostOfId: original.id })
        .returning();
      const [item] = await this.hydrate(userId, [loop!]);
      return item;
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('Vous avez déjà republié ce loop.');
      throw error;
    }
  }

  async update(userId: string, id: string, caption: string) {
    await this.own(userId, id);
    const [loop] = await this.db.update(loops).set({ caption }).where(eq(loops.id, id)).returning();
    const [item] = await this.hydrate(userId, [loop!]);
    return item;
  }

  async remove(userId: string, id: string) {
    const loop = await this.own(userId, id);
    await this.db.delete(loops).where(eq(loops.id, id));
    // A repost's files belong to the original author: release() only deletes the member's own uploads.
    await this.mediaService.release(userId, [loop.src, loop.music?.source === 'upload' ? loop.music.url : null]);
  }

  async like(userId: string, id: string) {
    await this.visible(userId, id);
    await this.db.insert(loopLikes).values({ loopId: id, userId }).onConflictDoNothing();
    return this.likeState(userId, id);
  }

  async unlike(userId: string, id: string) {
    await this.visible(userId, id);
    await this.db.delete(loopLikes).where(and(eq(loopLikes.loopId, id), eq(loopLikes.userId, userId)));
    return this.likeState(userId, id);
  }

  async save(userId: string, id: string) {
    await this.visible(userId, id);
    await this.db.insert(loopSaves).values({ loopId: id, userId }).onConflictDoNothing();
  }

  async unsave(userId: string, id: string) {
    await this.db.delete(loopSaves).where(and(eq(loopSaves.loopId, id), eq(loopSaves.userId, userId)));
  }

  async view(userId: string, id: string) {
    await this.visible(userId, id);
    await this.db.update(loops).set({ views: sql`${loops.views} + 1` }).where(eq(loops.id, id));
  }

  /* ---------- Comments ---------- */

  async listComments(viewerId: string, loopId: string) {
    await this.visible(viewerId, loopId);
    const hidden = await this.relations.hiddenIds(viewerId);
    const rows = await this.db
      .select({ comment: loopComments, author: personColumns })
      .from(loopComments)
      .innerJoin(users, eq(users.id, loopComments.authorId))
      .where(and(eq(loopComments.loopId, loopId), hidden.length ? notInArray(loopComments.authorId, hidden) : undefined))
      .orderBy(asc(loopComments.createdAt), asc(loopComments.id));
    const replied = await peopleById(
      this.db,
      rows.map((r) => r.comment.replyToAuthorId),
    );
    return rows.map((r) => toLoopComment(r.comment, toPerson(r.author), replied));
  }

  async addComment(authorId: string, loopId: string, text: string, replyToId?: string | null) {
    await this.visible(authorId, loopId);
    let parent: { id: string; authorId: string } | undefined;
    if (replyToId) {
      [parent] = await this.db
        .select({ id: loopComments.id, authorId: loopComments.authorId })
        .from(loopComments)
        .where(and(eq(loopComments.id, replyToId), eq(loopComments.loopId, loopId)))
        .limit(1);
      if (!parent) throw new NotFoundException('Commentaire introuvable.');
    }
    const [c] = await this.db
      .insert(loopComments)
      .values({ loopId, authorId, text, replyToId: parent?.id ?? null, replyToAuthorId: parent?.authorId ?? null })
      .returning();
    const people = await peopleById(this.db, [authorId, parent?.authorId]);
    return toLoopComment(c!, people.get(authorId)!, people);
  }

  /** The comment's author or the loop's author may delete it. */
  async deleteComment(userId: string, loopId: string, commentId: string) {
    const loop = await this.visible(userId, loopId);
    const [c] = await this.db
      .select({ authorId: loopComments.authorId })
      .from(loopComments)
      .where(and(eq(loopComments.id, commentId), eq(loopComments.loopId, loopId)))
      .limit(1);
    if (!c) throw new NotFoundException('Commentaire introuvable.');
    if (c.authorId !== userId && loop.authorId !== userId) throw new ForbiddenException('Vous ne pouvez pas supprimer ce commentaire.');
    await this.db.delete(loopComments).where(eq(loopComments.id, commentId));
  }

  private async visible(viewerId: string, id: string): Promise<LoopRow> {
    const [loop] = await this.db.select().from(loops).where(eq(loops.id, id)).limit(1);
    if (!loop || (loop.authorId !== viewerId && (await this.relations.isBlockedBetween(viewerId, loop.authorId)))) throw new NotFoundException('Loop introuvable.');
    return loop;
  }

  private async own(userId: string, id: string) {
    const loop = await this.visible(userId, id);
    if (loop.authorId !== userId) throw new ForbiddenException('Vous ne pouvez modifier que vos propres loops.');
    return loop;
  }

  private async likeState(userId: string, id: string) {
    const [{ n }] = (await this.db.select({ n: count() }).from(loopLikes).where(eq(loopLikes.loopId, id))) as [{ n: number }];
    const [mine] = await this.db
      .select({ u: loopLikes.userId })
      .from(loopLikes)
      .where(and(eq(loopLikes.loopId, id), eq(loopLikes.userId, userId)));
    return { likes: Number(n), liked: Boolean(mine) };
  }

  private async hydrate(viewerId: string, rows: LoopRow[]) {
    if (!rows.length) return [];
    const ids = rows.map((l) => l.id);
    // Reposts credit the original author, who also decides whether the loop can be republished.
    const originals = await this.originalsOf(rows);
    const [authors, likes, liked, saved, commentCounts] = await Promise.all([
      this.db
        .select({ ...personColumns, allowReposts: users.allowReposts })
        .from(users)
        .where(inArray(users.id, [...new Set([...rows.map((l) => l.authorId), ...originals.values()])])),
      this.db.select({ loopId: loopLikes.loopId, n: count() }).from(loopLikes).where(inArray(loopLikes.loopId, ids)).groupBy(loopLikes.loopId),
      this.db
        .select({ loopId: loopLikes.loopId })
        .from(loopLikes)
        .where(and(inArray(loopLikes.loopId, ids), eq(loopLikes.userId, viewerId))),
      this.db
        .select({ loopId: loopSaves.loopId })
        .from(loopSaves)
        .where(and(inArray(loopSaves.loopId, ids), eq(loopSaves.userId, viewerId))),
      this.db.select({ loopId: loopComments.loopId, n: count() }).from(loopComments).where(inArray(loopComments.loopId, ids)).groupBy(loopComments.loopId),
    ]);
    const commentCount = new Map(commentCounts.map((c) => [c.loopId, Number(c.n)]));
    const authorById = new Map(authors.map((a) => [a.id, toPerson(a)]));
    const allows = new Set(authors.filter((a) => a.allowReposts).map((a) => a.id));
    const likeCount = new Map(likes.map((l) => [l.loopId, Number(l.n)]));
    const likedSet = new Set(liked.map((l) => l.loopId));
    const savedSet = new Set(saved.map((s) => s.loopId));
    return rows.map((l) => ({
      id: l.id,
      author: authorById.get(l.authorId)!,
      kind: l.kind,
      src: l.src,
      caption: l.caption,
      sound: l.sound,
      music: l.music ?? null,
      views: l.views,
      createdAt: l.createdAt,
      likes: likeCount.get(l.id) ?? 0,
      liked: likedSet.has(l.id),
      saved: savedSet.has(l.id),
      comments: commentCount.get(l.id) ?? 0,
      ...repostInfo(viewerId, l, originals, authorById, allows),
    }));
  }

  /** Author of the original of each repost: repostOfId -> authorId. */
  private async originalsOf(rows: LoopRow[]) {
    const ids = [...new Set(rows.map((l) => l.repostOfId).filter((id): id is string => Boolean(id)))];
    if (!ids.length) return new Map<string, string>();
    const found = await this.db.select({ id: loops.id, authorId: loops.authorId }).from(loops).where(inArray(loops.id, ids));
    return new Map(found.map((o) => [o.id, o.authorId]));
  }
}

