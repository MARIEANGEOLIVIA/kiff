import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq, ilike, notInArray, or, sql } from 'drizzle-orm';
import { personColumns, toPerson } from '../common/person.js';
import type { Database } from '../db/database.js';
import { isUniqueViolation } from '../db/database.js';
import { blocks, DEFAULT_VISIBILITY, friendRequests, type UserRow, users } from '../db/schema.js';
import { MediaService } from '../media/media.service.js';
import { RelationsService } from '../social/relations.service.js';
import type { UpdateProfile } from './users.schemas.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The signed-in user's own profile: every field, as the front's profile editor expects it. */
export function toMe(u: UserRow) {
  return {
    id: u.id,
    email: u.email,
    firstName: u.firstName,
    lastName: u.lastName,
    handle: u.username,
    photo: u.photo,
    cover: u.cover,
    bio: u.bio,
    city: u.city,
    country: u.country,
    hometown: u.hometown,
    birthDate: u.birthDate ?? '',
    gender: u.gender,
    pronouns: u.pronouns,
    relationship: u.relationship,
    jobTitle: u.jobTitle,
    work: u.work,
    school: u.school,
    website: u.website,
    languages: u.languages,
    interests: u.interests,
    wishes: u.wishes,
    allowReposts: u.allowReposts,
    visibility: { ...DEFAULT_VISIBILITY, ...u.visibility },
    emailVerified: u.emailVerified,
    hasPassword: Boolean(u.passwordHash),
    createdAt: u.createdAt,
  };
}

@Injectable()
export class UsersService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly relations: RelationsService,
    private readonly mediaService: MediaService,
  ) {}

  async findById(id: string): Promise<UserRow | null> {
    const [u] = await this.db.select().from(users).where(eq(users.id, id)).limit(1);
    return u ?? null;
  }

  async me(id: string) {
    const u = await this.findById(id);
    if (!u) throw new NotFoundException('Compte introuvable.');
    return toMe(u);
  }

  /** Resolves a path parameter that is a user id or a username. */
  async resolve(idOrHandle: string): Promise<UserRow> {
    const value = idOrHandle.trim().toLowerCase();
    const where = UUID_RE.test(value) ? eq(users.id, value) : eq(users.username, value.replace(/^@/, ''));
    const [u] = await this.db.select().from(users).where(where).limit(1);
    if (!u) throw new NotFoundException('Membre introuvable.');
    return u;
  }

  async updateMe(id: string, patch: UpdateProfile) {
    const before = await this.findById(id);
    if (!before) throw new NotFoundException('Compte introuvable.');
    const { handle, visibility, birthDate, ...rest } = patch;
    const values: Partial<typeof users.$inferInsert> = { ...rest, updatedAt: new Date() };
    if (handle !== undefined) values.username = handle;
    if (birthDate !== undefined) values.birthDate = birthDate || null;
    if (visibility) values.visibility = { ...DEFAULT_VISIBILITY, ...before.visibility, ...visibility };
    let after: UserRow;
    try {
      [after] = (await this.db.update(users).set(values).where(eq(users.id, id)).returning()) as [UserRow];
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('Ce nom d’utilisateur est déjà pris.');
      throw error;
    }
    // Replaced profile or cover photo: the old file is deleted from storage.
    const released = [] as (string | null)[];
    if (patch.photo !== undefined && before.photo !== after.photo) released.push(before.photo);
    if (patch.cover !== undefined && before.cover !== after.cover) released.push(before.cover);
    await this.mediaService.release(id, released);
    return toMe(after);
  }

  async deleteMe(id: string) {
    await this.mediaService.releaseAll(id);
    await this.db.delete(users).where(eq(users.id, id));
  }

  /** Public profile of a member: fields restricted by their visibility settings. */
  async profile(viewerId: string, idOrHandle: string) {
    const u = await this.resolve(idOrHandle);
    if (u.id !== viewerId && (await this.relations.isBlockedBetween(viewerId, u.id))) throw new NotFoundException('Membre introuvable.');
    const isMe = u.id === viewerId;
    const isFriend = !isMe && (await this.relations.areFriends(viewerId, u.id));
    const vis = { ...DEFAULT_VISIBILITY, ...u.visibility };
    const can = (field: keyof typeof vis) => isMe || vis[field] === 'public' || (vis[field] === 'friends' && isFriend);
    const [pending] = isMe
      ? []
      : await this.db
          .select({ fromId: friendRequests.fromId })
          .from(friendRequests)
          .where(
            and(
              eq(friendRequests.status, 'pending'),
              or(
                and(eq(friendRequests.fromId, viewerId), eq(friendRequests.toId, u.id)),
                and(eq(friendRequests.fromId, u.id), eq(friendRequests.toId, viewerId)),
              ),
            ),
          )
          .limit(1);
    return {
      ...toPerson(u),
      cover: u.cover,
      bio: u.bio,
      jobTitle: u.jobTitle,
      work: u.work,
      school: u.school,
      website: u.website,
      languages: u.languages,
      interests: u.interests,
      pronouns: u.pronouns,
      hometown: can('hometown') ? u.hometown : undefined,
      birthDate: can('birthDate') ? (u.birthDate ?? '') : undefined,
      gender: can('gender') ? u.gender : undefined,
      relationship: can('relationship') ? u.relationship : undefined,
      relation: isMe ? 'me' : isFriend ? 'friend' : pending ? (pending.fromId === viewerId ? 'request-sent' : 'request-received') : 'none',
    };
  }

  async search(viewerId: string, q: string, limit: number) {
    const hidden = await this.relations.hiddenIds(viewerId);
    const pattern = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    const rows = await this.db
      .select(personColumns)
      .from(users)
      .where(
        and(
          or(ilike(users.username, pattern), ilike(sql`${users.firstName} || ' ' || ${users.lastName}`, pattern)),
          hidden.length ? notInArray(users.id, hidden) : undefined,
        ),
      )
      .orderBy(users.username)
      .limit(limit);
    return rows.map(toPerson);
  }

  async block(blockerId: string, idOrHandle: string) {
    const target = await this.resolve(idOrHandle);
    if (target.id === blockerId) throw new ConflictException('Vous ne pouvez pas vous bloquer vous-même.');
    await this.db.transaction(async (tx) => {
      await tx.insert(blocks).values({ blockerId, blockedId: target.id }).onConflictDoNothing();
      // Blocking ends the friendship and any pending request, in both directions.
      await tx
        .delete(friendRequests)
        .where(
          or(
            and(eq(friendRequests.fromId, blockerId), eq(friendRequests.toId, target.id)),
            and(eq(friendRequests.fromId, target.id), eq(friendRequests.toId, blockerId)),
          ),
        );
    });
  }

  async unblock(blockerId: string, idOrHandle: string) {
    const target = await this.resolve(idOrHandle);
    await this.db.delete(blocks).where(and(eq(blocks.blockerId, blockerId), eq(blocks.blockedId, target.id)));
  }

  async blocked(blockerId: string) {
    const rows = await this.db
      .select(personColumns)
      .from(blocks)
      .innerJoin(users, eq(users.id, blocks.blockedId))
      .where(eq(blocks.blockerId, blockerId));
    return rows.map(toPerson);
  }
}
