import { BadRequestException, Injectable, Logger, PayloadTooLargeException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq, inArray } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { Database } from '../db/database.js';
import { media } from '../db/schema.js';
import { detectFileType } from './file-type.js';
import { StorageService } from './storage.service.js';

/** Cloudinary free plan: 10 MB per image, 100 MB per video. */
export const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
export const MAX_VIDEO_SIZE = 60 * 1024 * 1024;

export interface UploadedMedia {
  id: string;
  url: string;
  kind: 'image' | 'video';
  mime: string;
  size: number;
}

@Injectable()
export class MediaService {
  private readonly logger = new Logger(MediaService.name);

  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly storage: StorageService,
  ) {}

  async upload(ownerId: string, file: { buffer: Buffer; size: number } | undefined, expected?: 'image' | 'video'): Promise<UploadedMedia> {
    if (!file?.buffer?.length) throw new BadRequestException('Aucun fichier reçu (champ « file »).');
    const type = detectFileType(file.buffer);
    if (!type) throw new BadRequestException('Format non pris en charge : JPEG, PNG, WebP, GIF, MP4, WebM ou MOV.');
    if (expected && type.kind !== expected) {
      throw new BadRequestException(expected === 'image' ? 'Ce fichier n’est pas une image.' : 'Ce fichier n’est pas une vidéo.');
    }
    const max = type.kind === 'image' ? MAX_IMAGE_SIZE : MAX_VIDEO_SIZE;
    if (file.size > max) throw new PayloadTooLargeException(type.kind === 'image' ? 'Image trop lourde (10 Mo maximum).' : 'Vidéo trop lourde (60 Mo maximum).');

    const key = `${type.kind}s/${ownerId}/${randomUUID()}.${type.ext}`;
    const url = await this.storage.put(key, file.buffer, type.mime);
    const [row] = await this.db.insert(media).values({ ownerId, key, url, mime: type.mime, size: file.size }).returning();
    return { id: row!.id, url, kind: type.kind, mime: type.mime, size: file.size };
  }

  /**
   * Deletes files the owner no longer uses (deleted post, replaced photo...). Only the owner's own uploads
   * are touched; demo images and other people's files are ignored. Failures are logged, never thrown.
   */
  async release(ownerId: string, urls: (string | null | undefined)[]): Promise<void> {
    const list = [...new Set(urls.filter((u): u is string => Boolean(u)))];
    if (!list.length) return;
    try {
      const rows = await this.db
        .select({ id: media.id, key: media.key })
        .from(media)
        .where(and(eq(media.ownerId, ownerId), inArray(media.url, list)));
      for (const row of rows) {
        await this.storage.delete(row.key);
        await this.db.delete(media).where(eq(media.id, row.id));
      }
    } catch (error) {
      this.logger.error(`Could not delete media: ${(error as Error).message}`);
    }
  }

  /** Deletes every stored file of a user (account deletion), before their rows cascade away. */
  async releaseAll(ownerId: string): Promise<void> {
    const rows = await this.db.select({ key: media.key }).from(media).where(eq(media.ownerId, ownerId));
    for (const row of rows) {
      await this.storage.delete(row.key).catch((e: Error) => this.logger.error(`Could not delete ${row.key}: ${e.message}`));
    }
  }
}
