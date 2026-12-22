import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { z } from 'zod';
import { mediaUrl, uuidParam } from '../common/schemas.js';
import { StickersService } from './stickers.service.js';

/** A new sticker: an image the member uploaded, or a sticker received in a message (« Ajouter à mes stickers »). */
const createSchema = z
  .object({ image: mediaUrl.nullish(), fromMessageId: z.uuid().nullish() })
  .refine((b) => Boolean(b.image) !== Boolean(b.fromMessageId), { message: 'Une image ou un message, pas les deux.' });

@Controller('stickers')
export class StickersController {
  constructor(private readonly stickers: StickersService) {}

  /** « Mes stickers », newest first. */
  @Get()
  list(@CurrentUser('id') userId: string) {
    return this.stickers.list(userId);
  }

  @Post()
  create(@CurrentUser('id') userId: string, @Body({ schema: createSchema }) body: z.infer<typeof createSchema>) {
    return this.stickers.create(userId, body);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string) {
    await this.stickers.remove(userId, id);
  }
}
