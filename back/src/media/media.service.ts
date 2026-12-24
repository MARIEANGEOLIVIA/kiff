import { BadRequestException, Injectable, Logger, PayloadTooLargeException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq, inArray } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { Database } from '../db/database.js';
import { media } from '../db/schema.js';
import { asAudio, detectFileType } from './file-type.js';
import { StorageService, VIDEO_TRANSFORMATION, type VideoEdit } from './storage.service.js';

/** URL of the uploaded video an edited version was made from (the steps before the H.264 conversion removed). */
export function uneditedUrl(url: string) {
  return url.replace(new RegExp(`/video/upload/(?:[^/]+/)+?(${VIDEO_TRANSFORMATION}/)`), '/video/upload/$1');
}

/** Cloudinary free plan: 10 MB per image, 100 MB per video. */
export const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
export const MAX_VIDEO_SIZE = 60 * 1024 * 1024;
/** Voice notes: 3 minutes of Opus/AAC weigh well under 5 MB. */
export const MAX_AUDIO_SIZE = 10 * 1024 * 1024;

export interface UploadedMedia {
  id: string;
  url: string;
  kind: 'image' | 'video' | 'audio';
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

  async upload(ownerId: string, file: { buffer: Buffer; size: number } | undefined, expected?: 'image' | 'video' | 'audio'): Promise<UploadedMedia> {
    if (!file?.buffer?.length) throw new BadRequestException('Aucun fichier reçu (champ « file »).');
    const detected = detectFileType(file.buffer);
    // Audio only where it is asked for (voice notes): photos and videos stay what they were.
    const type = expected === 'audio' ? asAudio(detected) : detected?.kind === 'audio' ? null : detected;
    if (!type) {
      throw new BadRequestException(
        expected === 'audio' ? 'Format audio non pris en charge : WebM, MP4/M4A, OGG, MP3 ou WAV.' : 'Format non pris en charge : JPEG, PNG, WebP, GIF, MP4, WebM ou MOV.',
      );
    }
    if (expected && type.kind !== expected) {
      throw new BadRequestException(expected === 'image' ? 'Ce fichier n’est pas une image.' : 'Ce fichier n’est pas une vidéo.');
    }
    const limits = {
      image: [MAX_IMAGE_SIZE, 'Image trop lourde (10 Mo maximum).'],
      video: [MAX_VIDEO_SIZE, 'Vidéo trop lourde (60 Mo maximum).'],
      audio: [MAX_AUDIO_SIZE, 'Fichier audio trop lourd (10 Mo maximum).'],
    } as const;
    const [max, tooBig] = limits[type.kind];
    if (file.size > max) throw new PayloadTooLargeException(tooBig);

    const key = `${type.kind}s/${ownerId}/${randomUUID()}.${type.ext}`;
    const url = await this.storage.put(key, file.buffer, type.mime);
    const [row] = await this.db.insert(media).values({ ownerId, key, url, mime: type.mime, size: file.size }).returning();
    return { id: row!.id, url, kind: type.kind, mime: type.mime, size: file.size };
  }

  /** Edited version of the owner's uploaded video (see StorageService.editVideo). */
  async editVideo(ownerId: string, url: string, edit: VideoEdit): Promise<string> {
    const [row] = await this.db
      .select({ key: media.key })
      .from(media)
      .where(and(eq(media.ownerId, ownerId), eq(media.url, url)))
      .limit(1);
    if (!row) throw new BadRequestException('Importez d’abord la vidéo (POST /media).');
    let overlayKey: string | undefined;
    if (edit.overlay) {
      // The stickers' layer must be the owner's own uploaded image.
      const [layer] = await this.db
        .select({ key: media.key, mime: media.mime })
        .from(media)
        .where(and(eq(media.ownerId, ownerId), eq(media.url, edit.overlay)))
        .limit(1);
      if (!layer || !layer.mime.startsWith('image/')) throw new BadRequestException('Importez d’abord l’image des stickers (POST /media).');
      overlayKey = layer.key;
    }
    return this.storage.editVideo(row.key, url, edit, overlayKey);
  }

  /**
   * Deletes files the owner no longer uses (deleted post, replaced photo...). Only the owner's own uploads
   * are touched; demo images and other people's files are ignored. Failures are logged, never thrown.
   */
  async release(ownerId: string, urls: (string | null | undefined)[]): Promise<void> {
    // An edited video is stored under the URL of its original upload.
    const list = [...new Set(urls.filter((u): u is string => Boolean(u)).map(uneditedUrl))];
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
