import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { uuidParam } from '../common/schemas.js';
import { LIVE_SIGNAL_TYPES, LivesService } from './lives.service.js';

/** SDP offers and answers are a few kilobytes; a batch of ICE candidates a little more. */
const MAX_SIGNAL_DATA = 32_000;

const startSchema = z.object({ title: z.string().trim().max(80, 'Titre trop long (80 caractères max).').default('') });
const commentSchema = z.object({ text: z.string().trim().min(1, 'Commentaire vide.').max(300, 'Commentaire trop long (300 caractères max).') });
const reactionSchema = z.object({ emoji: z.enum(['❤️', '🔥', '😂', '😮', '👏', '🎉']) });
const signalSchema = z.object({
  to: z.uuid('Identifiant invalide.'),
  type: z.enum(LIVE_SIGNAL_TYPES),
  data: z.unknown().refine((d) => d !== undefined && JSON.stringify(d).length <= MAX_SIGNAL_DATA, 'Signal invalide ou trop volumineux.'),
});

@Controller('lives')
export class LivesController {
  constructor(private readonly lives: LivesService) {}

  @Get()
  list(@CurrentUser('id') userId: string) {
    return this.lives.list(userId);
  }

  @Post()
  start(@CurrentUser('id') userId: string, @Body({ schema: startSchema }) body: z.infer<typeof startSchema>) {
    return this.lives.start(userId, body.title);
  }

  @Delete(':id')
  end(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string) {
    return this.lives.end(userId, id);
  }

  @Post(':id/join')
  @HttpCode(200)
  join(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string) {
    return this.lives.join(userId, id);
  }

  @Post(':id/leave')
  @HttpCode(200)
  leave(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string) {
    return this.lives.leave(userId, id);
  }

  /** The host signals with every viewer: a higher limit than the default one. */
  @Post(':id/signal')
  @HttpCode(200)
  @Throttle({ default: { limit: 1500, ttl: 60_000 } })
  signal(
    @CurrentUser('id') userId: string,
    @Param('id', { schema: uuidParam }) id: string,
    @Body({ schema: signalSchema }) body: z.infer<typeof signalSchema>,
  ) {
    return this.lives.signal(userId, id, body);
  }

  @Post(':id/comments')
  comment(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string, @Body({ schema: commentSchema }) body: z.infer<typeof commentSchema>) {
    return this.lives.comment(userId, id, body.text);
  }

  @Post(':id/reactions')
  @HttpCode(200)
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  react(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string, @Body({ schema: reactionSchema }) body: z.infer<typeof reactionSchema>) {
    return this.lives.react(userId, id, body.emoji);
  }
}
