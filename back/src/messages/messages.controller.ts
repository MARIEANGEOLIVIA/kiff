import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { z } from 'zod';
import { mediaUrl, paginationQuery, uuidParam } from '../common/schemas.js';
import { MAX_MESSAGE_LENGTH, MAX_VOICE_SECONDS, MessagesService } from './messages.service.js';

const sendSchema = z.object({
  text: z.string().max(MAX_MESSAGE_LENGTH, `${MAX_MESSAGE_LENGTH} caractères maximum.`).default(''),
  photo: mediaUrl.nullish(),
  audio: mediaUrl.nullish(),
  audioSeconds: z.number().int().min(1).max(MAX_VOICE_SECONDS).nullish(),
  // Id of a built-in sticker of the front (e.g. "love", "lol").
  sticker: z.string().regex(/^[a-z0-9-]{1,32}$/, 'Sticker inconnu.').nullish(),
  // One of the sender's own stickers (GET /stickers).
  customStickerId: z.uuid().nullish(),
  // Reply to a particular message of the conversation.
  replyToId: z.uuid().nullish(),
});
const shareSchema = z.object({
  kind: z.enum(['post', 'loop', 'story']),
  id: z.uuid(),
  // Optional word sent with it.
  text: z.string().max(MAX_MESSAGE_LENGTH, `${MAX_MESSAGE_LENGTH} caractères maximum.`).default(''),
});
const editSchema = z.object({ text: z.string().max(MAX_MESSAGE_LENGTH, `${MAX_MESSAGE_LENGTH} caractères maximum.`) });
const removeQuery = z.object({ scope: z.enum(['all', 'me']).default('me') });

@Controller('messages')
export class MessagesController {
  constructor(private readonly messages: MessagesService) {}

  /** Conversations, most recent first. */
  @Get()
  conversations(@CurrentUser('id') userId: string) {
    return this.messages.conversations(userId);
  }

  @Get('unread')
  unread(@CurrentUser('id') userId: string) {
    return this.messages.unreadCount(userId);
  }

  /** Changes the text of one of the member's messages. */
  @Patch('item/:id')
  edit(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string, @Body({ schema: editSchema }) body: z.infer<typeof editSchema>) {
    return this.messages.edit(userId, id, body.text);
  }

  /** ?scope=all: « Supprimer pour tout le monde » (own messages); ?scope=me (default): « Supprimer pour moi ». */
  @Delete('item/:id')
  @HttpCode(200)
  remove(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string, @Query({ schema: removeQuery }) q: z.infer<typeof removeQuery>) {
    return this.messages.remove(userId, id, q.scope);
  }

  @Get(':userId')
  thread(
    @CurrentUser('id') userId: string,
    @Param('userId', { schema: uuidParam }) otherId: string,
    @Query({ schema: paginationQuery }) q: z.infer<typeof paginationQuery>,
  ) {
    return this.messages.thread(userId, otherId, q);
  }

  @Post(':userId')
  send(
    @CurrentUser('id') userId: string,
    @Param('userId', { schema: uuidParam }) otherId: string,
    @Body({ schema: sendSchema }) body: z.infer<typeof sendSchema>,
  ) {
    return this.messages.send(userId, otherId, body);
  }

  /** « Partager » : sends a post, loop or story to this friend. */
  @Post(':userId/share')
  share(
    @CurrentUser('id') userId: string,
    @Param('userId', { schema: uuidParam }) otherId: string,
    @Body({ schema: shareSchema }) body: z.infer<typeof shareSchema>,
  ) {
    return this.messages.share(userId, otherId, body);
  }

  @Put(':userId/read')
  @HttpCode(200)
  read(@CurrentUser('id') userId: string, @Param('userId', { schema: uuidParam }) otherId: string) {
    return this.messages.markRead(userId, otherId);
  }
}
