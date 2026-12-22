import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, count, desc, eq, or } from 'drizzle-orm';
import type { Database } from '../db/database.js';
import { customStickers, media, messages } from '../db/schema.js';

export const MAX_CUSTOM_STICKERS = 100;

/**
 * « Mes stickers » : each member makes their own stickers from their photos (uploaded with POST /media),
 * or keeps one received in a message. Deleting a sticker keeps its file: messages already sent still show it.
 */
@Injectable()
export class StickersService {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  async list(userId: string) {
    const rows = await this.db
      .select({ id: customStickers.id, url: customStickers.url, createdAt: customStickers.createdAt })
      .from(customStickers)
      .where(eq(customStickers.ownerId, userId))
      .orderBy(desc(customStickers.createdAt), desc(customStickers.id));
    return rows;
  }

  async create(userId: string, input: { image?: string | null; fromMessageId?: string | null }) {
    const url = input.fromMessageId ? await this.receivedSticker(userId, input.fromMessageId) : await this.ownImage(userId, input.image!);
    const [{ n }] = (await this.db.select({ n: count() }).from(customStickers).where(eq(customStickers.ownerId, userId))) as [{ n: number }];
    if (Number(n) >= MAX_CUSTOM_STICKERS) throw new BadRequestException(`${MAX_CUSTOM_STICKERS} stickers maximum : supprimez-en un d’abord.`);
    const [existing] = await this.db
      .select({ id: customStickers.id, url: customStickers.url, createdAt: customStickers.createdAt })
      .from(customStickers)
      .where(and(eq(customStickers.ownerId, userId), eq(customStickers.url, url)))
      .limit(1);
    if (existing) return existing;
    const [row] = await this.db.insert(customStickers).values({ ownerId: userId, url }).returning();
    return { id: row!.id, url: row!.url, createdAt: row!.createdAt };
  }

  async remove(userId: string, id: string) {
    const deleted = await this.db
      .delete(customStickers)
      .where(and(eq(customStickers.id, id), eq(customStickers.ownerId, userId)))
      .returning({ id: customStickers.id });
    if (!deleted.length) throw new NotFoundException('Sticker introuvable.');
  }

  /** The image must be the member's own upload. */
  private async ownImage(userId: string, url: string) {
    const [file] = await this.db
      .select({ mime: media.mime })
      .from(media)
      .where(and(eq(media.url, url), eq(media.ownerId, userId)))
      .limit(1);
    if (!file?.mime.startsWith('image/')) throw new BadRequestException('Importez d’abord l’image (POST /media).');
    return url;
  }

  /** A custom sticker from a message of one of the member's conversations. */
  private async receivedSticker(userId: string, messageId: string) {
    const [m] = await this.db
      .select({ url: messages.stickerUrl })
      .from(messages)
      .where(and(eq(messages.id, messageId), or(eq(messages.recipientId, userId), eq(messages.senderId, userId))))
      .limit(1);
    if (!m?.url) throw new NotFoundException('Sticker introuvable.');
    return m.url;
  }
}
