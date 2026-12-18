import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, count, desc, eq, inArray, lt, notInArray, or, sql, type SQL } from 'drizzle-orm';
import { personColumns, toPerson } from '../common/person.js';
import { decodeCursor, encodeCursor } from '../common/schemas.js';
import type { Database } from '../db/database.js';
import { loopLikes, loops, loopSaves, media, users } from '../db/schema.js';
import { MediaService } from '../media/media.service.js';
import { RelationsService } from '../social/relations.service.js';

type LoopRow = typeof loops.$inferSelect;

@Injectable()
export class LoopsService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly relations: RelationsService,
    private readonly mediaService: MediaService,
  ) {}

  async list(viewerId: string, limit: number, cursorValue?: string, view: 'all' | 'mine' | 'saved' = 'all') {
    const hidden = await this.relations.hiddenIds(viewerId);
    const conditions: (SQL | undefined)[] = [hidden.length ? notInArray(loops.authorId, hidden) : undefined];
    if (view === 'mine') conditions.push(eq(loops.authorId, viewerId));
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

  async create(authorId: string, input: { kind: 'video' | 'image'; src: string; caption: string; sound?: string }) {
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
    const [author] = await this.db.select(personColumns).from(users).where(eq(users.id, authorId));
    const [loop] = await this.db
      .insert(loops)
      .values({ authorId, kind: input.kind, src: input.src, caption: input.caption, sound: input.sound || `Son original · ${author!.firstName}` })
      .returning();
    const [item] = await this.hydrate(authorId, [loop!]);
    return item;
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
    await this.mediaService.release(userId, [loop.src]);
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
    const [authors, likes, liked, saved] = await Promise.all([
      this.db
        .select(personColumns)
        .from(users)
        .where(inArray(users.id, [...new Set(rows.map((l) => l.authorId))])),
      this.db.select({ loopId: loopLikes.loopId, n: count() }).from(loopLikes).where(inArray(loopLikes.loopId, ids)).groupBy(loopLikes.loopId),
      this.db
        .select({ loopId: loopLikes.loopId })
        .from(loopLikes)
        .where(and(inArray(loopLikes.loopId, ids), eq(loopLikes.userId, viewerId))),
      this.db
        .select({ loopId: loopSaves.loopId })
        .from(loopSaves)
        .where(and(inArray(loopSaves.loopId, ids), eq(loopSaves.userId, viewerId))),
    ]);
    const authorById = new Map(authors.map((a) => [a.id, toPerson(a)]));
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
      views: l.views,
      createdAt: l.createdAt,
      likes: likeCount.get(l.id) ?? 0,
      liked: likedSet.has(l.id),
      saved: savedSet.has(l.id),
    }));
  }
}
