import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { z } from 'zod';
import { mediaUrl, uuidParam } from '../common/schemas.js';
import { videoEditSchema } from '../media/video-edit.schema.js';
import { StickersService } from './stickers.service.js';

/** A new sticker: an image or a short video the member uploaded, or a sticker received in a message (« Ajouter à mes stickers »). */
const createSchema = z
  // edit: cut, speed, square, filter, stickers... of a video sticker, applied by Cloudinary.
  .object({ image: mediaUrl.nullish(), video: mediaUrl.nullish(), edit: videoEditSchema.optional(), fromMessageId: z.uuid().nullish() })
  .refine((b) => [b.image, b.video, b.fromMessageId].filter(Boolean).length === 1, { message: 'Une image, une vidéo ou un message : un seul des trois.' })
  .refine((b) => !b.edit || Boolean(b.video), { message: 'Seule une vidéo se modifie.' });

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
