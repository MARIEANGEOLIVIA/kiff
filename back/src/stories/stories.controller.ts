import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { z } from 'zod';
import { mediaUrl, uuidParam } from '../common/schemas.js';
import { MAX_MESSAGE_LENGTH } from '../messages/messages.service.js';
import { StoriesService } from './stories.service.js';

const createStorySchema = z.object({ photo: mediaUrl });

export const STORY_REACTIONS = ['❤️', '🔥', '😂', '😮', '😢', '👏'] as const;
const replySchema = z
  .object({
    text: z.string().max(MAX_MESSAGE_LENGTH, `${MAX_MESSAGE_LENGTH} caractères maximum.`).optional(),
    reaction: z.enum(STORY_REACTIONS).optional(),
  })
  .refine((b) => Boolean(b.reaction) !== Boolean(b.text?.trim()), { message: 'Un message ou une réaction, pas les deux.' });

@Controller('stories')
export class StoriesController {
  constructor(private readonly storiesService: StoriesService) {}

  @Get()
  list(@CurrentUser('id') userId: string) {
    return this.storiesService.list(userId);
  }

  @Post()
  create(@CurrentUser('id') userId: string, @Body({ schema: createStorySchema }) body: z.infer<typeof createStorySchema>) {
    return this.storiesService.create(userId, body.photo);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string) {
    await this.storiesService.remove(userId, id);
  }

  /** Republish a friend's story (if they allow it) in the member's own stories, credited to them. */
  @Post(':id/repost')
  repost(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string) {
    return this.storiesService.repost(userId, id);
  }

  /** Reply or react to a friend's story: sent to them as a message. */
  @Post(':id/reply')
  reply(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string, @Body({ schema: replySchema }) body: z.infer<typeof replySchema>) {
    return this.storiesService.reply(userId, id, body);
  }

  @Put(':id/view')
  @HttpCode(204)
  async view(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string) {
    await this.storiesService.markSeen(userId, id);
  }
}
