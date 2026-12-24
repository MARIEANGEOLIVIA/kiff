import { sql } from 'drizzle-orm';
import { type AnyPgColumn, boolean, date, doublePrecision, index, integer, jsonb, pgTable, primaryKey, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';

/*
 * Kiff database schema (PostgreSQL / Neon).
 * After every change: npm run db:generate -- --name=<what-changed>, then read and commit the SQL in ./drizzle.
 */

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export type Visibility = 'public' | 'friends' | 'me';
export type ProfileVisibility = Record<'birthDate' | 'gender' | 'relationship' | 'hometown', Visibility>;

export const DEFAULT_VISIBILITY: ProfileVisibility = {
  birthDate: 'friends',
  gender: 'friends',
  relationship: 'friends',
  hometown: 'public',
};

export const users = pgTable('users', {
  id: uuid().primaryKey().defaultRandom(),
  email: text().notNull().unique(), // always lower-case
  username: text().notNull().unique(), // the "handle", lower-case
  passwordHash: text('password_hash'),
  emailVerified: boolean('email_verified').notNull().default(false),
  googleId: text('google_id').unique(),
  firstName: text('first_name').notNull(),
  lastName: text('last_name').notNull().default(''),
  photo: text(),
  cover: text(),
  bio: text().notNull().default(''),
  city: text().notNull().default(''),
  country: text().notNull().default(''),
  hometown: text().notNull().default(''),
  birthDate: date('birth_date', { mode: 'string' }),
  gender: text().notNull().default(''),
  pronouns: text().notNull().default(''),
  relationship: text().notNull().default(''),
  jobTitle: text('job_title').notNull().default(''),
  work: text().notNull().default(''),
  school: text().notNull().default(''),
  website: text().notNull().default(''),
  languages: text().array().notNull().default(sql`'{}'::text[]`),
  interests: text().array().notNull().default(sql`'{}'::text[]`),
  // « Mes envies » of the Découvrir tab: business categories the member wants (restaurant, glacier...).
  wishes: text().array().notNull().default(sql`'{}'::text[]`),
  // Others may republish the member's loops and stories (Paramètres). Off until they turn it on.
  allowReposts: boolean('allow_reposts').notNull().default(false),
  visibility: jsonb().$type<ProfileVisibility>().notNull().default(DEFAULT_VISIBILITY),
  // Last time the member opened their notifications: newer ones are unread.
  notificationsSeenAt: timestamp('notifications_seen_at', { withTimezone: true }),
  // « Tout supprimer » : notifications up to this date are hidden.
  notificationsClearedAt: timestamp('notifications_cleared_at', { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Refresh tokens (httpOnly cookie), stored as SHA-256. A family = one sign-in; reuse revokes the family. */
export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    familyId: uuid('family_id').notNull(),
    persistent: boolean().notNull().default(true),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index('refresh_tokens_user_idx').on(t.userId), index('refresh_tokens_family_idx').on(t.familyId)],
);

/** One-time tokens sent by email, stored as SHA-256: address verification or password reset. */
export const emailTokens = pgTable(
  'email_tokens',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    purpose: text('purpose', { enum: ['verify', 'reset'] }).notNull().default('verify'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index('email_tokens_user_idx').on(t.userId)],
);

export interface PostMusic {
  source: 'catalog' | 'upload';
  title: string;
  artist: string;
  url: string;
  cover: string | null;
}

export const posts = pgTable(
  'posts',
  {
    id: uuid().primaryKey().defaultRandom(),
    authorId: uuid('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    text: text().notNull().default(''),
    photos: text().array().notNull().default(sql`'{}'::text[]`),
    /** Song played on the post: a 30 s catalog preview (iTunes) or an audio file the author uploaded. */
    music: jsonb().$type<PostMusic>(),
    // Republished post: the original (deleted with it). text is the member's own words; photos and music
    // stay the original author's files.
    repostOfId: uuid('repost_of_id').references((): AnyPgColumn => posts.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
    editedAt: timestamp('edited_at', { withTimezone: true }),
  },
  (t) => [
    index('posts_created_idx').on(t.createdAt, t.id),
    index('posts_author_idx').on(t.authorId, t.createdAt),
    unique('posts_repost_once').on(t.authorId, t.repostOfId),
  ],
);

/** Friends tagged by the author « avec … » under a post. */
export const postTags = pgTable(
  'post_tags',
  {
    postId: uuid('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.postId, t.userId] }), index('post_tags_user_idx').on(t.userId)],
);

export const REACTION_TYPES = ['love', 'fire', 'haha', 'wow', 'sad', 'clap'] as const;
export type ReactionType = (typeof REACTION_TYPES)[number];

export const postReactions = pgTable(
  'post_reactions',
  {
    postId: uuid('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: text().$type<ReactionType>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.postId, t.userId] })],
);

export const comments = pgTable(
  'comments',
  {
    id: uuid().primaryKey().defaultRandom(),
    postId: uuid('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    authorId: uuid('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    text: text().notNull(),
    // Reply to someone's comment: the comment (gone if deleted) and its author (kept to show « en réponse à »).
    replyToId: uuid('reply_to_id').references((): AnyPgColumn => comments.id, { onDelete: 'set null' }),
    replyToAuthorId: uuid('reply_to_author_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    editedAt: timestamp('edited_at', { withTimezone: true }),
  },
  (t) => [index('comments_post_idx').on(t.postId, t.createdAt)],
);

export const savedPosts = pgTable(
  'saved_posts',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    postId: uuid('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.postId] })],
);

export const stories = pgTable(
  'stories',
  {
    id: uuid().primaryKey().defaultRandom(),
    authorId: uuid('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    photo: text().notNull(),
    // Republished story: the original (deleted with it). The photo stays the original author's file.
    repostOfId: uuid('repost_of_id').references((): AnyPgColumn => stories.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [index('stories_created_idx').on(t.createdAt), unique('stories_repost_once').on(t.authorId, t.repostOfId)],
);

export const storyViews = pgTable(
  'story_views',
  {
    storyId: uuid('story_id')
      .notNull()
      .references(() => stories.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.storyId, t.userId] })],
);

/** A friendship is an accepted request, in either direction. */
export const friendRequests = pgTable(
  'friend_requests',
  {
    id: uuid().primaryKey().defaultRandom(),
    fromId: uuid('from_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    toId: uuid('to_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: text().$type<'pending' | 'accepted'>().notNull().default('pending'),
    createdAt: createdAt(),
    respondedAt: timestamp('responded_at', { withTimezone: true }),
  },
  (t) => [unique('friend_requests_pair').on(t.fromId, t.toId), index('friend_requests_to_idx').on(t.toId, t.status)],
);

export const blocks = pgTable(
  'blocks',
  {
    blockerId: uuid('blocker_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    blockedId: uuid('blocked_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.blockerId, t.blockedId] })],
);

export const loops = pgTable(
  'loops',
  {
    id: uuid().primaryKey().defaultRandom(),
    authorId: uuid('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text().$type<'video' | 'image'>().notNull(),
    src: text().notNull(),
    caption: text().notNull().default(''),
    sound: text().notNull().default(''),
    /** Song played over the loop, same shape as a post's music. */
    music: jsonb().$type<PostMusic>(),
    views: integer().notNull().default(0),
    // Republished loop: the original (deleted with it). src and music stay the original author's files.
    repostOfId: uuid('repost_of_id').references((): AnyPgColumn => loops.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [index('loops_created_idx').on(t.createdAt), unique('loops_repost_once').on(t.authorId, t.repostOfId)],
);

export const loopLikes = pgTable(
  'loop_likes',
  {
    loopId: uuid('loop_id')
      .notNull()
      .references(() => loops.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.loopId, t.userId] })],
);

export const loopSaves = pgTable(
  'loop_saves',
  {
    loopId: uuid('loop_id')
      .notNull()
      .references(() => loops.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.loopId, t.userId] })],
);

export const loopComments = pgTable(
  'loop_comments',
  {
    id: uuid().primaryKey().defaultRandom(),
    loopId: uuid('loop_id')
      .notNull()
      .references(() => loops.id, { onDelete: 'cascade' }),
    authorId: uuid('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    text: text().notNull(),
    // Reply to someone's comment: the comment (gone if deleted) and its author (kept to show « en réponse à »).
    replyToId: uuid('reply_to_id').references((): AnyPgColumn => loopComments.id, { onDelete: 'set null' }),
    replyToAuthorId: uuid('reply_to_author_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [index('loop_comments_loop_idx').on(t.loopId, t.createdAt)],
);

export const events = pgTable(
  'events',
  {
    id: uuid().primaryKey().defaultRandom(),
    authorId: uuid('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text().notNull(),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    place: text().notNull(),
    description: text().notNull().default(''),
    cover: text(),
    createdAt: createdAt(),
  },
  (t) => [index('events_starts_idx').on(t.startsAt)],
);

export const eventRsvps = pgTable(
  'event_rsvps',
  {
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: text().$type<'going' | 'interested'>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.eventId, t.userId] })],
);

export const albumPhotos = pgTable(
  'album_photos',
  {
    id: uuid().primaryKey().defaultRandom(),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    src: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('album_photos_owner_idx').on(t.ownerId, t.createdAt)],
);

/** Every uploaded file (Cloudinary or local disk), so the owner can be checked and the object deleted. */
export const media = pgTable(
  'media',
  {
    id: uuid().primaryKey().defaultRandom(),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    key: text().notNull().unique(),
    url: text().notNull().unique(),
    mime: text().notNull(),
    size: integer().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('media_owner_idx').on(t.ownerId)],
);

export const reports = pgTable(
  'reports',
  {
    id: uuid().primaryKey().defaultRandom(),
    reporterId: uuid('reporter_id').references(() => users.id, { onDelete: 'set null' }),
    targetType: text('target_type').notNull(),
    targetId: text('target_id'),
    reason: text().notNull(),
    details: text(),
    context: jsonb().$type<Record<string, string>>(),
    status: text().notNull().default('open'),
    createdAt: createdAt(),
  },
  (t) => [index('reports_status_idx').on(t.status, t.createdAt)],
);

export type CallMedia = 'audio' | 'video';
export interface CallLog {
  media: CallMedia;
  /** missed: never answered; declined: refused by the callee; ended: answered, then hung up. */
  status: 'missed' | 'declined' | 'ended';
  seconds: number;
}

/** Private messages between two members (friends). kind 'call' rows are the call history shown in the thread. */
/** Story a message answers (reply or reaction), kept even after the story expires. */
export interface StoryRef {
  id: string;
  photo: string;
  reaction: boolean;
}

/**
 * A post, loop or story sent to a friend in Messages (« Partager »): a copy of what it showed, so the message
 * stays readable after the original is deleted or expires.
 */
export interface SharedRef {
  kind: 'post' | 'loop' | 'story';
  id: string;
  author: { id: string; name: string; handle: string; photo: string | null };
  text: string;
  image: string | null;
  video: string | null;
}

export const messages = pgTable(
  'messages',
  {
    id: uuid().primaryKey().defaultRandom(),
    senderId: uuid('sender_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    recipientId: uuid('recipient_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text().$type<'text' | 'call'>().notNull().default('text'),
    text: text().notNull().default(''),
    photo: text(),
    // Voice note: file URL and length in seconds.
    audio: text(),
    audioSeconds: integer('audio_seconds'),
    // Sticker: id of one of the front's built-in stickers (drawn by the front, nothing stored as a file),
    // or "custom" with the image of a member's own sticker in sticker_url.
    sticker: text(),
    stickerUrl: text('sticker_url'),
    // Reply to a particular message of the conversation.
    replyToId: uuid('reply_to_id').references((): AnyPgColumn => messages.id, { onDelete: 'set null' }),
    editedAt: timestamp('edited_at', { withTimezone: true }),
    // « Supprimer pour tout le monde » : the content is wiped, a « Message supprimé » line stays.
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    // « Supprimer pour moi » : hidden on that side only.
    hiddenBySender: boolean('hidden_by_sender').notNull().default(false),
    hiddenByRecipient: boolean('hidden_by_recipient').notNull().default(false),
    story: jsonb().$type<StoryRef>(),
    shared: jsonb().$type<SharedRef>(),
    call: jsonb().$type<CallLog>(),
    createdAt: createdAt(),
    readAt: timestamp('read_at', { withTimezone: true }),
  },
  (t) => [
    index('messages_pair_idx').on(t.senderId, t.recipientId, t.createdAt),
    index('messages_unread_idx').on(t.recipientId, t.readAt),
  ],
);

/**
 * What a member chose for one notification (notifications are derived, see NotificationsService):
 * read true/false overrides notifications_seen_at, dismissed hides it.
 */
export const notificationStates = pgTable(
  'notification_states',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    notificationId: text('notification_id').notNull(),
    read: boolean(),
    dismissed: boolean().notNull().default(false),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.notificationId] })],
);

/** A member's own stickers (made from their photos), shown in « Mes stickers ». */
export const customStickers = pgTable(
  'custom_stickers',
  {
    id: uuid().primaryKey().defaultRandom(),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    url: text().notNull(),
    // A short looping video (no sound) or an image. In a message, a video sticker is sticker = 'custom-video'.
    kind: text().$type<'image' | 'video'>().notNull().default('image'),
    createdAt: createdAt(),
  },
  (t) => [index('custom_stickers_owner_idx').on(t.ownerId, t.createdAt)],
);

/** Group conversations (« Créer un groupe » in Amis): a name, a photo, members chosen among friends. */
export const groups = pgTable('groups', {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull(),
  photo: text(),
  createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
});

export const groupMembers = pgTable(
  'group_members',
  {
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    // Admins rename the group, change its photo, add and remove members.
    role: text().$type<'admin' | 'member'>().notNull().default('member'),
    joinedAt: createdAt(),
    // Unread = messages after this date.
    lastReadAt: timestamp('last_read_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.groupId, t.userId] }), index('group_members_user_idx').on(t.userId)],
);

export const groupMessages = pgTable(
  'group_messages',
  {
    id: uuid().primaryKey().defaultRandom(),
    groupId: uuid('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    // Null for system lines (« Awa a ajouté Kofi ») and once the sender's account is deleted.
    senderId: uuid('sender_id').references(() => users.id, { onDelete: 'set null' }),
    kind: text().$type<'text' | 'system'>().notNull().default('text'),
    text: text().notNull().default(''),
    photo: text(),
    audio: text(),
    audioSeconds: integer('audio_seconds'),
    sticker: text(),
    stickerUrl: text('sticker_url'),
    replyToId: uuid('reply_to_id').references((): AnyPgColumn => groupMessages.id, { onDelete: 'set null' }),
    editedAt: timestamp('edited_at', { withTimezone: true }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index('group_messages_group_idx').on(t.groupId, t.createdAt)],
);

/**
 * Business pages (restaurant, glacier, site touristique...): run by a member, followed by others,
 * suggested in Découvrir from the follower's interests and wishes.
 */
export const businesses = pgTable(
  'businesses',
  {
    id: uuid().primaryKey().defaultRandom(),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    category: text().notNull(),
    description: text().notNull().default(''),
    photo: text(),
    cover: text(),
    address: text().notNull().default(''),
    city: text().notNull().default(''),
    country: text().notNull().default(''),
    // Position on the map, picked by the owner. Null: not shown on the map.
    lat: doublePrecision(),
    lng: doublePrecision(),
    phone: text().notNull().default(''),
    website: text().notNull().default(''),
    hours: text().notNull().default(''),
    // Interests it answers to (same words as the members' interests), used to match members.
    tags: text().array().notNull().default(sql`'{}'::text[]`),
    // ISO 4217 code; offer prices are in this currency's minor unit.
    currency: text().notNull().default('XOF'),
    createdAt: createdAt(),
  },
  (t) => [index('businesses_owner_idx').on(t.ownerId), index('businesses_category_idx').on(t.category)],
);

export const businessFollows = pgTable(
  'business_follows',
  {
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.businessId, t.userId] }), index('business_follows_user_idx').on(t.userId)],
);

/** What a business offers: a dish, an ice cream, a guided tour... grouped by section on its page. */
export const businessOffers = pgTable(
  'business_offers',
  {
    id: uuid().primaryKey().defaultRandom(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    description: text().notNull().default(''),
    section: text().notNull().default(''),
    // In the business currency's minor unit (cents for EUR, francs for XOF).
    price: integer().notNull(),
    photo: text(),
    available: boolean().notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index('business_offers_business_idx').on(t.businessId)],
);

export interface MenuItem {
  offerId: string;
  name: string;
  description: string;
  section: string;
  price: number;
  photo: string | null;
}

/** A menu sent in the chat: a snapshot of offers the customer ticks, like a poll. */
export interface MenuCard {
  title: string;
  multiple: boolean;
  currency: string;
  items: MenuItem[];
}

/** The customer's answer to a menu: what they ticked, how many, and the total. */
export interface OrderCard {
  menuId: string;
  currency: string;
  items: { offerId: string; name: string; price: number; quantity: number }[];
  total: number;
  note: string;
}

/** One conversation per (business, customer): the customer writes to the page, the owner answers as the page. */
export const businessMessages = pgTable(
  'business_messages',
  {
    id: uuid().primaryKey().defaultRandom(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    // True when the page (its owner) wrote it.
    fromBusiness: boolean('from_business').notNull(),
    kind: text().$type<'text' | 'menu' | 'order'>().notNull().default('text'),
    text: text().notNull().default(''),
    menu: jsonb().$type<MenuCard>(),
    order: jsonb().$type<OrderCard>(),
    // Orders only: what the business answered.
    status: text().$type<'pending' | 'accepted' | 'declined'>(),
    readAt: timestamp('read_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index('business_messages_pair_idx').on(t.businessId, t.customerId, t.createdAt), index('business_messages_customer_idx').on(t.customerId)],
);

export type UserRow = typeof users.$inferSelect;
export type MessageRow = typeof messages.$inferSelect;
