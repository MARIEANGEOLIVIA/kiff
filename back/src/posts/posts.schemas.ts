import { z } from 'zod';
import { isAllowedMediaUrl, mediaUrl, paginationQuery } from '../common/schemas.js';
import { REACTION_TYPES } from '../db/schema.js';

export const MAX_POST_LENGTH = 2000;
export const MAX_COMMENT_LENGTH = 500;
export const MAX_PHOTOS = 4;
export const MAX_TAGS = 20;

const postText = z.string().trim().max(MAX_POST_LENGTH, `${MAX_POST_LENGTH} caractères maximum.`);
const photos = z.array(mediaUrl).max(MAX_PHOTOS, `${MAX_PHOTOS} photos maximum par publication.`);
/** Friends tagged « avec … » under the post. */
const tags = z.array(z.uuid()).max(MAX_TAGS, `${MAX_TAGS} personnes maximum.`);

/** Catalog previews and covers come from Apple's servers only; an uploaded song is a file of ours. */
const CATALOG_AUDIO = /^https:\/\/audio-ssl\.itunes\.apple\.com\/[\w\-./]+\.m4a$/;
const CATALOG_COVER = /^https:\/\/is\d+-ssl\.mzstatic\.com\/image\/thumb\/[\w\-./]+\.(jpg|png|webp)$/;

export const musicSchema = z
  .object({
    source: z.enum(['catalog', 'upload']),
    title: z.string().trim().min(1, 'Titre manquant.').max(120),
    artist: z.string().trim().max(120).default(''),
    url: z.string().max(1000),
    cover: z.string().max(500).nullish().transform((v) => v ?? null),
  })
  .superRefine((m, ctx) => {
    const okUrl = m.source === 'catalog' ? CATALOG_AUDIO.test(m.url) : isAllowedMediaUrl(m.url);
    if (!okUrl) ctx.addIssue({ code: 'custom', path: ['url'], message: 'Musique inconnue.' });
    if (m.cover && (m.source !== 'catalog' || !CATALOG_COVER.test(m.cover))) ctx.addIssue({ code: 'custom', path: ['cover'], message: 'Pochette invalide.' });
  });
export type MusicInput = z.infer<typeof musicSchema>;

export const createPostSchema = z
  .object({ text: postText.default(''), photos: photos.default([]), tags: tags.default([]), music: musicSchema.nullish() })
  .refine((p) => p.text.length > 0 || p.photos.length > 0 || Boolean(p.music), 'Écrivez un texte, ajoutez une photo ou une musique.');
export type CreatePost = z.infer<typeof createPostSchema>;

/** music: null takes the song off the post; left out, it stays. */
export const updatePostSchema = z.object({ text: postText, photos, tags, music: musicSchema.nullable() }).partial();
export type UpdatePost = z.infer<typeof updatePostSchema>;

export const listPostsQuery = paginationQuery.extend({
  view: z.enum(['feed', 'mine', 'saved', 'user']).default('feed'),
  userId: z.uuid().optional(),
});
export type ListPostsQuery = z.infer<typeof listPostsQuery>;

/** The member's own words above a republished post (may be empty). */
export const repostSchema = z.object({ text: postText.default('') });

export const reactionSchema = z.object({ type: z.enum(REACTION_TYPES) });

export const commentSchema = z.object({
  text: z.string().trim().min(1, 'Le commentaire est vide.').max(MAX_COMMENT_LENGTH, `${MAX_COMMENT_LENGTH} caractères maximum.`),
  // Reply to someone's comment on the same post.
  replyToId: z.uuid().nullish(),
});
