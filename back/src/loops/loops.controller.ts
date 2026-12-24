import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { z } from 'zod';
import { mediaUrl, paginationQuery, uuidParam } from '../common/schemas.js';
import { VIDEO_FILTERS } from '../media/storage.service.js';
import { musicSchema } from '../posts/posts.schemas.js';
import { LoopsService } from './loops.service.js';

export const MAX_CAPTION_LENGTH = 300;
const caption = z.string().trim().max(MAX_CAPTION_LENGTH, `${MAX_CAPTION_LENGTH} caractères maximum.`);
const videoEdit = z
  .object({
    start: z.number().min(0).max(3600).optional(),
    end: z.number().min(0).max(3600).optional(),
    speed: z.union([z.literal(0.5), z.literal(1), z.literal(1.5), z.literal(2)]).optional(),
    rotate: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).optional(),
    flip: z.boolean().optional(),
    fill: z.boolean().optional(),
    filter: z.enum(Object.keys(VIDEO_FILTERS) as [keyof typeof VIDEO_FILTERS]).optional(),
    muted: z.boolean().optional(),
    /** Transparent image (the author's upload) laid over the whole frame: stickers that hide parts of the video. */
    overlay: mediaUrl.optional(),
  })
  .refine((e) => e.end === undefined || e.end - (e.start ?? 0) >= 1, 'La vidéo coupée doit durer au moins 1 seconde.');
const createLoopSchema = z.object({
  kind: z.enum(['video', 'image']),
  src: mediaUrl,
  caption: caption.default(''),
  sound: z.string().trim().max(80).optional(),
  music: musicSchema.nullish(),
  edit: videoEdit.optional(),
});
const updateLoopSchema = z.object({ caption });
const repostSchema = z.object({ caption: caption.default('') });
const listQuery = paginationQuery.extend({ view: z.enum(['all', 'mine', 'saved', 'user']).default('all'), userId: z.uuid().optional() });
export const MAX_LOOP_COMMENT_LENGTH = 500;
const commentSchema = z.object({
  text: z.string().trim().min(1, 'Le message est vide.').max(MAX_LOOP_COMMENT_LENGTH, `${MAX_LOOP_COMMENT_LENGTH} caractères maximum.`),
  // Reply to someone's message under the same loop.
  replyToId: z.uuid().nullish(),
});

@Controller('loops')
export class LoopsController {
  constructor(private readonly loopsService: LoopsService) {}

  @Get()
  list(@CurrentUser('id') userId: string, @Query({ schema: listQuery }) q: z.infer<typeof listQuery>) {
    return this.loopsService.list(userId, q.limit, q.cursor, q.view, q.userId);
  }

  @Post()
  create(@CurrentUser('id') userId: string, @Body({ schema: createLoopSchema }) body: z.infer<typeof createLoopSchema>) {
    return this.loopsService.create(userId, body);
  }

  /** Republish someone's loop (if its author allows it): a new loop of the member, credited to the author. */
  @Post(':id/repost')
  repost(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string, @Body({ schema: repostSchema }) body: z.infer<typeof repostSchema>) {
    return this.loopsService.repost(userId, id, body.caption);
  }

  @Patch(':id')
  update(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string, @Body({ schema: updateLoopSchema }) body: z.infer<typeof updateLoopSchema>) {
    return this.loopsService.update(userId, id, body.caption);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string) {
    await this.loopsService.remove(userId, id);
  }

  @Put(':id/like')
  like(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string) {
    return this.loopsService.like(userId, id);
  }

  @Delete(':id/like')
  unlike(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string) {
    return this.loopsService.unlike(userId, id);
  }

  @Put(':id/save')
  @HttpCode(204)
  async save(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string) {
    await this.loopsService.save(userId, id);
  }

  @Delete(':id/save')
  @HttpCode(204)
  async unsave(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string) {
    await this.loopsService.unsave(userId, id);
  }

  @Post(':id/view')
  @HttpCode(204)
  async view(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string) {
    await this.loopsService.view(userId, id);
  }

  @Get(':id/comments')
  comments(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string) {
    return this.loopsService.listComments(userId, id);
  }

  @Post(':id/comments')
  addComment(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string, @Body({ schema: commentSchema }) body: z.infer<typeof commentSchema>) {
    return this.loopsService.addComment(userId, id, body.text, body.replyToId);
  }

  @Delete(':id/comments/:commentId')
  @HttpCode(204)
  async deleteComment(
    @CurrentUser('id') userId: string,
    @Param('id', { schema: uuidParam }) id: string,
    @Param('commentId', { schema: uuidParam }) commentId: string,
  ) {
    await this.loopsService.deleteComment(userId, id, commentId);
  }
}
