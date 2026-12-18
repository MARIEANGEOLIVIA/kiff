import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { z } from 'zod';
import { uuidParam } from '../common/schemas.js';
import { FriendsService } from './friends.service.js';

const requestSchema = z.object({ userId: z.uuid('Identifiant invalide.') });
const suggestionsQuery = z.object({ limit: z.coerce.number().int().min(1).max(50).default(20) });

@Controller('friends')
export class FriendsController {
  constructor(private readonly friendsService: FriendsService) {}

  @Get()
  overview(@CurrentUser('id') userId: string) {
    return this.friendsService.overview(userId);
  }

  @Get('suggestions')
  suggestions(@CurrentUser('id') userId: string, @Query({ schema: suggestionsQuery }) q: z.infer<typeof suggestionsQuery>) {
    return this.friendsService.suggestions(userId, q.limit);
  }

  @Post('requests')
  request(@CurrentUser('id') userId: string, @Body({ schema: requestSchema }) body: z.infer<typeof requestSchema>) {
    return this.friendsService.request(userId, body.userId);
  }

  /** Cancels a request the user sent. */
  @Delete('requests/:userId')
  @HttpCode(204)
  async cancel(@CurrentUser('id') userId: string, @Param('userId', { schema: uuidParam }) other: string) {
    await this.friendsService.cancel(userId, other);
  }

  @Post('requests/:userId/accept')
  @HttpCode(200)
  accept(@CurrentUser('id') userId: string, @Param('userId', { schema: uuidParam }) other: string) {
    return this.friendsService.accept(userId, other);
  }

  @Post('requests/:userId/decline')
  @HttpCode(204)
  async decline(@CurrentUser('id') userId: string, @Param('userId', { schema: uuidParam }) other: string) {
    await this.friendsService.decline(userId, other);
  }

  @Delete(':userId')
  @HttpCode(204)
  async unfriend(@CurrentUser('id') userId: string, @Param('userId', { schema: uuidParam }) other: string) {
    await this.friendsService.unfriend(userId, other);
  }
}
