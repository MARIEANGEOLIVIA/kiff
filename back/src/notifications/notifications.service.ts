import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { personColumns, toPerson } from '../common/person.js';
import type { Database } from '../db/database.js';
import { notificationStates, users } from '../db/schema.js';
import { RelationsService } from '../social/relations.service.js';

export const NOTIFICATION_LIMIT = 40;

export type NotificationType =
  | 'friend_request'
  | 'friend_accept'
  | 'post_reaction'
  | 'post_comment'
  | 'loop_like'
  | 'loop_comment'
  | 'comment_reply'
  | 'post_tag'
  | 'loop_comment_reply'
  | 'event_rsvp';

interface Row extends Record<string, unknown> {
  id: string;
  read: boolean | null;
  type: NotificationType;
  actor_id: string;
  target_id: string | null;
  extra: string | null;
  at: Date | string;
}

/**
 * Notifications are derived from what already exists (requests, reactions, comments, likes, RSVPs):
 * nothing to write when something happens, and deleting the source removes the notification.
 * Stored: users.notifications_seen_at (« tout marquer comme lu »), users.notifications_cleared_at
 * (« tout supprimer ») and, per notification, the member's choice in notification_states (lu / non lu / supprimée).
 * A notification's id includes its date: a new like after an unlike is a new notification.
 */
@Injectable()
export class NotificationsService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly relations: RelationsService,
  ) {}

  async list(userId: string) {
    const [rows, [me], hiddenList] = await Promise.all([
      this.db.execute<Row>(sql`
        select n.*, s.read from (
          select *, type || ':' || coalesce(target_id, '') || ':' || actor_id || ':' || to_char(at at time zone 'UTC', 'YYYYMMDDHH24MISSUS') as id from (
          select 'friend_request' as type, fr.from_id as actor_id, fr.id::text as target_id, null::text as extra, fr.created_at as at
            from friend_requests fr where fr.to_id = ${userId} and fr.status = 'pending'
          union all
          select 'friend_accept', fr.to_id, fr.id::text, null, fr.responded_at
            from friend_requests fr where fr.from_id = ${userId} and fr.status = 'accepted' and fr.responded_at is not null
          union all
          select 'post_reaction', pr.user_id, p.id::text, pr.type, pr.created_at
            from post_reactions pr join posts p on p.id = pr.post_id where p.author_id = ${userId} and pr.user_id <> ${userId}
          union all
          select 'post_comment', c.author_id, p.id::text, left(c.text, 120), c.created_at
            from comments c join posts p on p.id = c.post_id
            where p.author_id = ${userId} and c.author_id <> ${userId} and c.reply_to_author_id is distinct from ${userId}
          union all
          -- A friend tagged me « avec … » under their post.
          select 'post_tag', p.author_id, p.id::text, null, pt.created_at
            from post_tags pt join posts p on p.id = pt.post_id where pt.user_id = ${userId} and p.author_id <> ${userId}
          union all
          -- Someone answered one of my comments (on any post): « a répondu à votre commentaire ».
          select 'comment_reply', c.author_id, c.post_id::text, left(c.text, 120), c.created_at
            from comments c where c.reply_to_author_id = ${userId} and c.author_id <> ${userId}
          union all
          select 'loop_like', ll.user_id, l.id::text, null, ll.created_at
            from loop_likes ll join loops l on l.id = ll.loop_id where l.author_id = ${userId} and ll.user_id <> ${userId}
          union all
          select 'loop_comment', lc.author_id, l.id::text, left(lc.text, 120), lc.created_at
            from loop_comments lc join loops l on l.id = lc.loop_id
            where l.author_id = ${userId} and lc.author_id <> ${userId} and lc.reply_to_author_id is distinct from ${userId}
          union all
          select 'loop_comment_reply', lc.author_id, lc.loop_id::text, left(lc.text, 120), lc.created_at
            from loop_comments lc where lc.reply_to_author_id = ${userId} and lc.author_id <> ${userId}
          union all
          select 'event_rsvp', er.user_id, e.id::text, er.status || ' · ' || e.title, er.created_at
            from event_rsvps er join events e on e.id = er.event_id where e.author_id = ${userId} and er.user_id <> ${userId}
          ) raw
        ) n
        left join notification_states s on s.user_id = ${userId} and s.notification_id = n.id
        where coalesce(s.dismissed, false) = false
          and n.at > coalesce((select notifications_cleared_at from users where id = ${userId}), '-infinity')
        order by n.at desc
        limit ${NOTIFICATION_LIMIT}`),
      this.db.select({ seenAt: users.notificationsSeenAt }).from(users).where(eq(users.id, userId)),
      this.relations.hiddenIds(userId),
    ]);

    const hidden = new Set(hiddenList);
    const visible = rows.rows.filter((r) => !hidden.has(r.actor_id));
    const actorIds = [...new Set(visible.map((r) => r.actor_id))];
    const people = actorIds.length ? await this.db.select(personColumns).from(users).where(inArray(users.id, actorIds)) : [];
    const personById = new Map(people.map((p) => [p.id, toPerson(p)]));
    const seen = me?.seenAt?.getTime() ?? 0;

    const items = visible
      .filter((r) => personById.has(r.actor_id))
      .map((r) => {
        const at = new Date(r.at);
        return {
          id: r.id,
          type: r.type,
          actor: personById.get(r.actor_id)!,
          targetId: r.target_id,
          extra: r.extra,
          at: at.toISOString(),
          unread: r.read === null ? at.getTime() > seen : !r.read,
        };
      });
    return { items, unread: items.filter((n) => n.unread).length };
  }

  /** « Tout marquer comme lu » : the individual choices « non lu » are forgotten too. */
  async markSeen(userId: string) {
    const at = new Date();
    await this.db.update(users).set({ notificationsSeenAt: at }).where(eq(users.id, userId));
    await this.db
      .delete(notificationStates)
      .where(and(eq(notificationStates.userId, userId), eq(notificationStates.dismissed, false)));
    return { seenAt: at.toISOString() };
  }

  /** Marks one notification read or unread. */
  async setRead(userId: string, notificationId: string, read: boolean) {
    await this.db
      .insert(notificationStates)
      .values({ userId, notificationId, read })
      .onConflictDoUpdate({ target: [notificationStates.userId, notificationStates.notificationId], set: { read, updatedAt: new Date() } });
    return { id: notificationId, unread: !read };
  }

  /** Deletes one notification (hidden for good: its source, a like or a comment, stays). */
  async dismiss(userId: string, notificationId: string) {
    await this.db
      .insert(notificationStates)
      .values({ userId, notificationId, dismissed: true })
      .onConflictDoUpdate({ target: [notificationStates.userId, notificationStates.notificationId], set: { dismissed: true, updatedAt: new Date() } });
  }

  /** « Tout supprimer » : every notification up to now is hidden, the per-notification choices are no longer needed. */
  async clear(userId: string) {
    const at = new Date();
    await this.db.update(users).set({ notificationsClearedAt: at, notificationsSeenAt: at }).where(eq(users.id, userId));
    await this.db.delete(notificationStates).where(eq(notificationStates.userId, userId));
  }
}
