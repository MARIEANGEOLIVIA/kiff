import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, count, desc, eq, or } from 'drizzle-orm';
import type { Database } from '../db/database.js';
import { customStickers, media, messages } from '../db/schema.js';

export const MAX_CUSTOM_STICKERS = 100;
/** Video stickers stay small: they play in a loop in every conversation that shows them. */
export const MAX_VIDEO_STICKER_BYTES = 10 * 1024 * 1024;

/** Value of messages.sticker for one of the members' own stickers. */
export const customStickerId = (kind: 'image' | 'video') => (kind === 'video' ? 'custom-video' : 'custom');

/**
 * « Mes stickers » : each member makes their own stickers from their photos (uploaded with POST /media),
 * or from a short video (played in a loop, without sound), or keeps one received in a message. Deleting a sticker keeps its file: messages already sent still show it.
 */
@Injectable()
export class StickersService {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  async list(userId: string) {
    const rows = await this.db
      .select({ id: customStickers.id, url: customStickers.url, kind: customStickers.kind, createdAt: customStickers.createdAt })
      .from(customStickers)
      .where(eq(customStickers.ownerId, userId))
      .orderBy(desc(customStickers.createdAt), desc(customStickers.id));
    return rows;
  }

  async create(userId: string, input: { image?: string | null; video?: string | null; fromMessageId?: string | null }) {
    const { url, kind } = input.fromMessageId
      ? await this.receivedSticker(userId, input.fromMessageId)
      : input.video
        ? { url: await this.ownFile(userId, input.video, 'video'), kind: 'video' as const }
        : { url: await this.ownFile(userId, input.image!, 'image'), kind: 'image' as const };
    const [{ n }] = (await this.db.select({ n: count() }).from(customStickers).where(eq(customStickers.ownerId, userId))) as [{ n: number }];
    if (Number(n) >= MAX_CUSTOM_STICKERS) throw new BadRequestException(`${MAX_CUSTOM_STICKERS} stickers maximum : supprimez-en un d’abord.`);
    const [existing] = await this.db
      .select({ id: customStickers.id, url: customStickers.url, kind: customStickers.kind, createdAt: customStickers.createdAt })
      .from(customStickers)
      .where(and(eq(customStickers.ownerId, userId), eq(customStickers.url, url)))
      .limit(1);
    if (existing) return existing;
    const [row] = await this.db.insert(customStickers).values({ ownerId: userId, url, kind }).returning();
    return { id: row!.id, url: row!.url, kind: row!.kind, createdAt: row!.createdAt };
  }

  async remove(userId: string, id: string) {
    const deleted = await this.db
      .delete(customStickers)
      .where(and(eq(customStickers.id, id), eq(customStickers.ownerId, userId)))
      .returning({ id: customStickers.id });
    if (!deleted.length) throw new NotFoundException('Sticker introuvable.');
  }

  /** The image or video must be the member's own upload; a video stays under MAX_VIDEO_STICKER_BYTES. */
  private async ownFile(userId: string, url: string, kind: 'image' | 'video') {
    const [file] = await this.db
      .select({ mime: media.mime, size: media.size })
      .from(media)
      .where(and(eq(media.url, url), eq(media.ownerId, userId)))
      .limit(1);
    if (!file?.mime.startsWith(`${kind}/`)) throw new BadRequestException(kind === 'video' ? 'Importez d’abord la vidéo (POST /media).' : 'Importez d’abord l’image (POST /media).');
    if (kind === 'video' && file.size > MAX_VIDEO_STICKER_BYTES) throw new BadRequestException('Vidéo trop lourde pour un sticker (10 Mo maximum).');
    return url;
  }

  /** A custom sticker from a message of one of the member's conversations. */
  private async receivedSticker(userId: string, messageId: string) {
    const [m] = await this.db
      .select({ url: messages.stickerUrl, sticker: messages.sticker })
      .from(messages)
      .where(and(eq(messages.id, messageId), or(eq(messages.recipientId, userId), eq(messages.senderId, userId))))
      .limit(1);
    if (!m?.url) throw new NotFoundException('Sticker introuvable.');
    return { url: m.url, kind: m.sticker === customStickerId('video') ? ('video' as const) : ('image' as const) };
  }
}
