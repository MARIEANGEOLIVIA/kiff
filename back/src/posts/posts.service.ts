import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, count, desc, eq, inArray, lt, notInArray, or, type SQL } from 'drizzle-orm';
import { type Person, peopleById, personColumns, toPerson } from '../common/person.js';
import { repostInfo } from '../common/reposts.js';
import { decodeCursor, encodeCursor } from '../common/schemas.js';
import { type Database, isUniqueViolation } from '../db/database.js';
import { comments, postReactions, posts, postTags, type ReactionType, savedPosts, users } from '../db/schema.js';
import { MediaService } from '../media/media.service.js';
import { RelationsService } from '../social/relations.service.js';
import type { CreatePost, ListPostsQuery, UpdatePost } from './posts.schemas.js';

type PostRow = typeof posts.$inferSelect;

@Injectable()
export class PostsService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly relations: RelationsService,
    private readonly mediaService: MediaService,
  ) {}

  async list(viewerId: string, q: ListPostsQuery) {
    const hidden = await this.relations.hiddenIds(viewerId);
    const conditions: (SQL | undefined)[] = [hidden.length ? notInArray(posts.authorId, hidden) : undefined];
    if (q.view === 'mine') conditions.push(eq(posts.authorId, viewerId));
    if (q.view === 'user') {
      if (!q.userId) throw new BadRequestException('userId est requis avec view=user.');
      conditions.push(eq(posts.authorId, q.userId));
    }
    const cursor = decodeCursor(q.cursor);
    if (cursor) conditions.push(or(lt(posts.createdAt, cursor.createdAt), and(eq(posts.createdAt, cursor.createdAt), lt(posts.id, cursor.id))));

    const base = this.db.select({ post: posts }).from(posts);
    const query =
      q.view === 'saved'
        ? base.innerJoin(savedPosts, and(eq(savedPosts.postId, posts.id), eq(savedPosts.userId, viewerId)))
        : base;
    const rows = await query
      .where(and(...conditions))
      .orderBy(desc(posts.createdAt), desc(posts.id))
      .limit(q.limit + 1);
    const page = rows.slice(0, q.limit).map((r) => r.post);
    const last = page[page.length - 1];
    return {
      items: await this.hydrate(viewerId, page, hidden),
      nextCursor: rows.length > q.limit && last ? encodeCursor(last.createdAt, last.id) : null,
    };
  }

  async findOne(viewerId: string, id: string) {
    const post = await this.visiblePost(viewerId, id);
    const [item] = await this.hydrate(viewerId, [post]);
    return item;
  }

  async create(authorId: string, input: CreatePost) {
    const tags = await this.checkTags(authorId, input.tags);
    const [post] = await this.db.insert(posts).values({ authorId, text: input.text, photos: input.photos, music: input.music ?? null }).returning();
    if (tags.length) await this.db.insert(postTags).values(tags.map((userId) => ({ postId: post!.id, userId })));
    const [item] = await this.hydrate(authorId, [post!]);
    return item;
  }

  /**
   * Republishes someone's post on the member's own feed, with their own words above it, credited to its author.
   * Only if the author allows it (Paramètres), once per post; a repost of a repost republishes the original.
   */
  async repost(userId: string, id: string, text: string) {
    let original = await this.visiblePost(userId, id);
    if (original.repostOfId) original = await this.visiblePost(userId, original.repostOfId);
    if (original.authorId === userId) throw new BadRequestException('C’est déjà votre publication.');
    const [author] = await this.db.select({ allowReposts: users.allowReposts }).from(users).where(eq(users.id, original.authorId));
    if (!author?.allowReposts) throw new ForbiddenException('Son auteur n’autorise pas la republication.');
    try {
      const [post] = await this.db
        .insert(posts)
        .values({ authorId: userId, text, photos: original.photos, music: original.music, repostOfId: original.id })
        .returning();
      const [item] = await this.hydrate(userId, [post!]);
      return item;
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('Vous avez déjà republié cette publication.');
      throw error;
    }
  }

  async update(userId: string, id: string, input: UpdatePost) {
    const before = await this.ownPost(userId, id);
    // A repost keeps the original's photos and music: only its text changes.
    if (before.repostOfId) {
      const [post] = await this.db.update(posts).set({ text: input.text ?? before.text, editedAt: new Date() }).where(eq(posts.id, id)).returning();
      const [item] = await this.hydrate(userId, [post!]);
      return item;
    }
    const text = input.text ?? before.text;
    const photos = input.photos ?? before.photos;
    const music = input.music === undefined ? before.music : input.music;
    if (!text && photos.length === 0 && !music) throw new BadRequestException('Écrivez un texte, ajoutez une photo ou une musique.');
    const [post] = await this.db.update(posts).set({ text, photos, music, editedAt: new Date() }).where(eq(posts.id, id)).returning();
    if (input.tags) await this.replaceTags(userId, id, input.tags);
    // An uploaded song that left the post is deleted from storage, like a removed photo.
    const oldSong = before.music?.source === 'upload' && before.music.url !== music?.url ? [before.music.url] : [];
    await this.mediaService.release(userId, [...before.photos.filter((p) => !photos.includes(p)), ...oldSong]);
    const [item] = await this.hydrate(userId, [post!]);
    return item;
  }

  async remove(userId: string, id: string) {
    const post = await this.ownPost(userId, id);
    await this.db.delete(posts).where(eq(posts.id, id));
    await this.mediaService.release(userId, [...post.photos, post.music?.source === 'upload' ? post.music.url : null]);
  }

  /** A tagged member takes their name off the post. */
  async untagMe(userId: string, postId: string) {
    await this.visiblePost(userId, postId);
    await this.db.delete(postTags).where(and(eq(postTags.postId, postId), eq(postTags.userId, userId)));
    const [item] = await this.hydrate(userId, [await this.visiblePost(userId, postId)]);
    return item;
  }

  /** Only the author's friends can be tagged (no duplicates, not the author). */
  private async checkTags(authorId: string, ids: string[]) {
    const wanted = [...new Set(ids)].filter((id) => id !== authorId);
    if (!wanted.length) return [];
    const friends = new Set(await this.relations.friendIds(authorId));
    if (wanted.some((id) => !friends.has(id))) throw new BadRequestException('Vous pouvez seulement identifier vos amis.');
    return wanted;
  }

  /** New tag list: people already tagged keep their tag date (no second notification). */
  private async replaceTags(authorId: string, postId: string, ids: string[]) {
    const next = await this.checkTags(authorId, ids);
    const current = (await this.db.select({ userId: postTags.userId }).from(postTags).where(eq(postTags.postId, postId))).map((t) => t.userId);
    const removed = current.filter((id) => !next.includes(id));
    const added = next.filter((id) => !current.includes(id));
    if (removed.length) await this.db.delete(postTags).where(and(eq(postTags.postId, postId), inArray(postTags.userId, removed)));
    if (added.length) await this.db.insert(postTags).values(added.map((userId) => ({ postId, userId })));
  }

  /** Sets (or changes) the viewer's reaction. */
  async react(userId: string, postId: string, type: ReactionType) {
    await this.visiblePost(userId, postId);
    await this.db
      .insert(postReactions)
      .values({ postId, userId, type })
      .onConflictDoUpdate({ target: [postReactions.postId, postReactions.userId], set: { type, createdAt: new Date() } });
    return this.reactionState(userId, postId);
  }

  /** Who reacted to a post, most recent first, with their reaction (members hidden from the viewer are left out). */
  async reactions(viewerId: string, postId: string) {
    await this.visiblePost(viewerId, postId);
    const hidden = await this.relations.hiddenIds(viewerId);
    const rows = await this.db
      .select({ type: postReactions.type, at: postReactions.createdAt, person: personColumns })
      .from(postReactions)
      .innerJoin(users, eq(users.id, postReactions.userId))
      .where(and(eq(postReactions.postId, postId), hidden.length ? notInArray(postReactions.userId, hidden) : undefined))
      .orderBy(desc(postReactions.createdAt))
      .limit(500);
    return rows.map((r) => ({ person: toPerson(r.person), type: r.type, at: r.at }));
  }

  async unreact(userId: string, postId: string) {
    await this.visiblePost(userId, postId);
    await this.db.delete(postReactions).where(and(eq(postReactions.postId, postId), eq(postReactions.userId, userId)));
    return this.reactionState(userId, postId);
  }

  async save(userId: string, postId: string) {
    await this.visiblePost(userId, postId);
    await this.db.insert(savedPosts).values({ userId, postId }).onConflictDoNothing();
  }

  async unsave(userId: string, postId: string) {
    await this.db.delete(savedPosts).where(and(eq(savedPosts.userId, userId), eq(savedPosts.postId, postId)));
  }

  /* ---------- Comments ---------- */

  async listComments(viewerId: string, postId: string) {
    await this.visiblePost(viewerId, postId);
    return (await this.commentsFor(viewerId, [postId])).get(postId) ?? [];
  }

  async addComment(authorId: string, postId: string, text: string, replyToId?: string | null) {
    await this.visiblePost(authorId, postId);
    const parent = replyToId ? await this.findComment(postId, replyToId) : null;
    const [c] = await this.db
      .insert(comments)
      .values({ postId, authorId, text, replyToId: parent?.id ?? null, replyToAuthorId: parent?.authorId ?? null })
      .returning();
    const people = await peopleById(this.db, [authorId, parent?.authorId]);
    return toComment(c!, people.get(authorId)!, people);
  }

  async editComment(userId: string, postId: string, commentId: string, text: string) {
    const c = await this.findComment(postId, commentId);
    if (c.authorId !== userId) throw new ForbiddenException('Vous ne pouvez modifier que vos propres commentaires.');
    const [updated] = await this.db.update(comments).set({ text, editedAt: new Date() }).where(eq(comments.id, commentId)).returning();
    const people = await peopleById(this.db, [userId, updated!.replyToAuthorId]);
    return toComment(updated!, people.get(userId)!, people);
  }

  /** The comment's author or the post's author may delete it. */
  async deleteComment(userId: string, postId: string, commentId: string) {
    const c = await this.findComment(postId, commentId);
    if (c.authorId !== userId) {
      const [post] = await this.db.select({ authorId: posts.authorId }).from(posts).where(eq(posts.id, postId));
      if (post?.authorId !== userId) throw new ForbiddenException('Vous ne pouvez pas supprimer ce commentaire.');
    }
    await this.db.delete(comments).where(eq(comments.id, commentId));
  }

  /* ---------- Helpers ---------- */

  private async findComment(postId: string, commentId: string) {
    const [c] = await this.db
      .select()
      .from(comments)
      .where(and(eq(comments.id, commentId), eq(comments.postId, postId)))
      .limit(1);
    if (!c) throw new NotFoundException('Commentaire introuvable.');
    return c;
  }

  private async visiblePost(viewerId: string, id: string): Promise<PostRow> {
    const [post] = await this.db.select().from(posts).where(eq(posts.id, id)).limit(1);
    if (!post || (post.authorId !== viewerId && (await this.relations.isBlockedBetween(viewerId, post.authorId)))) {
      throw new NotFoundException('Publication introuvable.');
    }
    return post;
  }

  private async ownPost(userId: string, id: string): Promise<PostRow> {
    const post = await this.visiblePost(userId, id);
    if (post.authorId !== userId) throw new ForbiddenException('Vous ne pouvez modifier que vos propres publications.');
    return post;
  }

  private async reactionState(userId: string, postId: string) {
    const counts = await this.db
      .select({ type: postReactions.type, n: count() })
      .from(postReactions)
      .where(eq(postReactions.postId, postId))
      .groupBy(postReactions.type);
    const [mine] = await this.db
      .select({ type: postReactions.type })
      .from(postReactions)
      .where(and(eq(postReactions.postId, postId), eq(postReactions.userId, userId)));
    return { reactions: Object.fromEntries(counts.map((c) => [c.type, Number(c.n)])), myReaction: mine?.type ?? null };
  }

  private async commentsFor(viewerId: string, postIds: string[], knownHidden?: string[]) {
    const byPost = new Map<string, ReturnType<typeof toComment>[]>();
    if (!postIds.length) return byPost;
    const hidden = knownHidden ?? (await this.relations.hiddenIds(viewerId));
    const rows = await this.db
      .select({ comment: comments, author: personColumns })
      .from(comments)
      .innerJoin(users, eq(users.id, comments.authorId))
      .where(and(inArray(comments.postId, postIds), hidden.length ? notInArray(comments.authorId, hidden) : undefined))
      .orderBy(asc(comments.createdAt), asc(comments.id));
    const replied = await peopleById(
      this.db,
      rows.map((r) => r.comment.replyToAuthorId),
    );
    for (const r of rows) {
      const list = byPost.get(r.comment.postId) ?? [];
      list.push(toComment(r.comment, toPerson(r.author), replied));
      byPost.set(r.comment.postId, list);
    }
    return byPost;
  }

  /** Adds author, reaction counts, the viewer's reaction, saved flag and comments: 5 queries per page, not per post. */
  private async hydrate(viewerId: string, rows: PostRow[], hidden?: string[]) {
    if (!rows.length) return [];
    const ids = rows.map((p) => p.id);
    const authorIds = [...new Set(rows.map((p) => p.authorId))];
    // Reposts credit the original author, who also decides whether the post can be republished or shared.
    const repostIds = [...new Set(rows.map((p) => p.repostOfId).filter((x): x is string => Boolean(x)))];
    const originalRows = repostIds.length
      ? await this.db.select({ id: posts.id, authorId: posts.authorId, text: posts.text }).from(posts).where(inArray(posts.id, repostIds))
      : [];
    const originals = new Map(originalRows.map((o) => [o.id, o.authorId]));
    const originalText = new Map(originalRows.map((o) => [o.id, o.text]));
    const [authors, counts, mine, saved, commentMap, tagRows] = await Promise.all([
      this.db
        .select({ ...personColumns, allowReposts: users.allowReposts })
        .from(users)
        .where(inArray(users.id, [...new Set([...authorIds, ...originals.values()])])),
      this.db
        .select({ postId: postReactions.postId, type: postReactions.type, n: count() })
        .from(postReactions)
        .where(inArray(postReactions.postId, ids))
        .groupBy(postReactions.postId, postReactions.type),
      this.db
        .select({ postId: postReactions.postId, type: postReactions.type })
        .from(postReactions)
        .where(and(inArray(postReactions.postId, ids), eq(postReactions.userId, viewerId))),
      this.db
        .select({ postId: savedPosts.postId })
        .from(savedPosts)
        .where(and(inArray(savedPosts.postId, ids), eq(savedPosts.userId, viewerId))),
      this.commentsFor(viewerId, ids, hidden),
      this.db
        .select({ postId: postTags.postId, person: personColumns })
        .from(postTags)
        .innerJoin(users, eq(users.id, postTags.userId))
        .where(inArray(postTags.postId, ids))
        .orderBy(asc(postTags.createdAt)),
    ]);
    const hiddenSet = new Set(hidden ?? (await this.relations.hiddenIds(viewerId)));
    const authorById = new Map(authors.map((a) => [a.id, toPerson(a)]));
    const allows = new Set(authors.filter((a) => a.allowReposts).map((a) => a.id));
    const savedSet = new Set(saved.map((s) => s.postId));
    const myReaction = new Map(mine.map((m) => [m.postId, m.type]));
    return rows.map((p) => ({
      id: p.id,
      author: authorById.get(p.authorId)!,
      text: p.text,
      photos: p.photos,
      music: p.music ?? null,
      createdAt: p.createdAt,
      editedAt: p.editedAt,
      reactions: Object.fromEntries(counts.filter((c) => c.postId === p.id).map((c) => [c.type, Number(c.n)])),
      myReaction: myReaction.get(p.id) ?? null,
      saved: savedSet.has(p.id),
      comments: commentMap.get(p.id) ?? [],
      // « Avec … » : the tagged friends (members the viewer blocked are left out).
      tags: tagRows.filter((t) => t.postId === p.id && !hiddenSet.has(t.person.id)).map((t) => toPerson(t.person)),
      ...withOriginalText(repostInfo(viewerId, p, originals, authorById, allows), originalText),
    }));
  }
}

/** A reposted post also shows the original author's text, under the member's own words. */
function withOriginalText(info: ReturnType<typeof repostInfo>, texts: Map<string, string>) {
  return { ...info, repostOf: info.repostOf ? { ...info.repostOf, text: texts.get(info.repostOf.id) ?? '' } : null };
}

function toComment(c: typeof comments.$inferSelect, author: Person, people: Map<string, Person>) {
  const replyAuthor = c.replyToAuthorId ? people.get(c.replyToAuthorId) : undefined;
  return {
    id: c.id,
    postId: c.postId,
    author,
    text: c.text,
    // « En réponse à » : id null once the original comment is deleted.
    replyTo: replyAuthor ? { id: c.replyToId, author: replyAuthor } : null,
    createdAt: c.createdAt,
    editedAt: c.editedAt,
  };
}
