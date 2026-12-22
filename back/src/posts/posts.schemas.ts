import { z } from 'zod';
import { mediaUrl, paginationQuery } from '../common/schemas.js';
import { REACTION_TYPES } from '../db/schema.js';

export const MAX_POST_LENGTH = 2000;
export const MAX_COMMENT_LENGTH = 500;
export const MAX_PHOTOS = 4;
export const MAX_TAGS = 20;

const postText = z.string().trim().max(MAX_POST_LENGTH, `${MAX_POST_LENGTH} caractères maximum.`);
const photos = z.array(mediaUrl).max(MAX_PHOTOS, `${MAX_PHOTOS} photos maximum par publication.`);
/** Friends tagged « avec … » under the post. */
const tags = z.array(z.uuid()).max(MAX_TAGS, `${MAX_TAGS} personnes maximum.`);

export const createPostSchema = z
  .object({ text: postText.default(''), photos: photos.default([]), tags: tags.default([]) })
  .refine((p) => p.text.length > 0 || p.photos.length > 0, 'Écrivez un texte ou ajoutez une photo.');
export type CreatePost = z.infer<typeof createPostSchema>;

export const updatePostSchema = z.object({ text: postText, photos, tags }).partial();
export type UpdatePost = z.infer<typeof updatePostSchema>;

export const listPostsQuery = paginationQuery.extend({
  view: z.enum(['feed', 'mine', 'saved', 'user']).default('feed'),
  userId: z.uuid().optional(),
});
export type ListPostsQuery = z.infer<typeof listPostsQuery>;

export const reactionSchema = z.object({ type: z.enum(REACTION_TYPES) });

export const commentSchema = z.object({
  text: z.string().trim().min(1, 'Le commentaire est vide.').max(MAX_COMMENT_LENGTH, `${MAX_COMMENT_LENGTH} caractères maximum.`),
  // Reply to someone's comment on the same post.
  replyToId: z.uuid().nullish(),
});
