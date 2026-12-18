import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { z } from 'zod';
import { mediaUrl, uuidParam } from '../common/schemas.js';
import { StoriesService } from './stories.service.js';

const createStorySchema = z.object({ photo: mediaUrl });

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

  @Put(':id/view')
  @HttpCode(204)
  async view(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string) {
    await this.storiesService.markSeen(userId, id);
  }
}
