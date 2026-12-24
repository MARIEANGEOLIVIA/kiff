import { Injectable, Logger } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { allowMediaPrefix } from '../common/schemas.js';
import { env, isStorageConfigured } from '../config/env.js';

/** Local storage folder (development and tests): UPLOADS_DIR, ./uploads by default. */
export const LOCAL_UPLOADS_DIR = resolve(process.env.UPLOADS_DIR || 'uploads');

export const CLOUDINARY_API = 'https://api.cloudinary.com/v1_1';
export const CLOUDINARY_DELIVERY = 'https://res.cloudinary.com';
/** Videos are delivered as H.264 MP4 (plays in every browser), with automatic quality. */
export const VIDEO_TRANSFORMATION = 'vc_h264,q_auto';

/** Ready-made looks for videos: Cloudinary effects (brightness, contrast and saturation from -100 to 100). */
export const VIDEO_FILTERS = {
  none: [],
  vivid: ['e_saturation:40', 'e_contrast:15'],
  bright: ['e_brightness:15', 'e_saturation:10'],
  fade: ['e_contrast:-25', 'e_saturation:-30', 'e_brightness:10'],
  drama: ['e_contrast:40', 'e_brightness:-10'],
  mono: ['e_saturation:-100', 'e_contrast:15'],
} as const;

/** Changes made to a video before it is posted. Times are in seconds of the original video. */
export interface VideoEdit {
  start?: number;
  end?: number;
  speed?: 0.5 | 1 | 1.5 | 2;
  rotate?: 0 | 90 | 180 | 270;
  flip?: boolean;
  fill?: boolean;
  /** Square crop (video stickers); wins over fill. */
  square?: boolean;
  /**
   * Area kept (video stickers, « Rogner »), in pixels of the video once turned and mirrored; wins over square and fill.
   */
  crop?: { x: number; y: number; w: number; h: number };
  filter?: keyof typeof VIDEO_FILTERS;
  muted?: boolean;
  /** URL of an uploaded transparent image laid over the whole frame (stickers). */
  overlay?: string;
}

const seconds = (n: number) => String(Math.round(n * 10) / 10);

/**
 * Cloudinary transformation for a video edit, one component per step, in this order:
 * trim, speed, rotation, mirror, crop (or square / 9:16 fill), filter, stickers, sound. Empty when nothing changes.
 * `overlayId` is the Cloudinary public id of the stickers' image: stretched over the final frame, which has
 * the same proportions, and not touched by the filter.
 */
export function videoEditTransformation(edit: VideoEdit, overlayId?: string): string {
  const steps: string[] = [];
  const trim = [edit.start && edit.start > 0 ? `so_${seconds(edit.start)}` : '', edit.end !== undefined ? `eo_${seconds(edit.end)}` : ''].filter(Boolean);
  if (trim.length) steps.push(trim.join(','));
  // e_accelerate: 100 plays twice as fast, -50 at half speed.
  if (edit.speed && edit.speed !== 1) steps.push(`e_accelerate:${Math.round((edit.speed - 1) * 100)}`);
  if (edit.rotate) steps.push(`a_${edit.rotate}`);
  if (edit.flip) steps.push('a_hflip');
  if (edit.crop) steps.push(`c_crop,h_${edit.crop.h},w_${edit.crop.w},x_${edit.crop.x},y_${edit.crop.y}`);
  else if (edit.square) steps.push('c_fill,ar_1:1');
  else if (edit.fill) steps.push('c_fill,ar_9:16');
  steps.push(...VIDEO_FILTERS[edit.filter ?? 'none']);
  if (overlayId) steps.push(`l_${overlayId.replaceAll('/', ':')}`, 'c_scale,fl_relative,h_1.0,w_1.0', 'fl_layer_apply');
  if (edit.muted) steps.push('ac_none');
  return steps.join('/');
}

/** Cloudinary signature: parameters sorted by name, joined as a=1&b=2, followed by the API secret, hashed with SHA-1. */
export function signCloudinary(params: Record<string, string>, apiSecret: string) {
  const payload = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join('&');
  return createHash('sha1').update(payload + apiSecret).digest('hex');
}

/**
 * Where files go: Cloudinary when the CLOUDINARY_* variables are set,
 * otherwise ./uploads on disk, served by the API at /uploads (development only).
 *
 * A storage key looks like images/<userId>/<uuid>.jpg or videos/<userId>/<uuid>.mp4.
 * On Cloudinary it becomes the public id <CLOUDINARY_FOLDER>/images/<userId>/<uuid>, as an image or video resource.
 */
@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly cloud?: { name: string; apiKey: string; apiSecret: string; folder: string };
  readonly publicBase: string;
  readonly driver: 'cloudinary' | 'local';

  constructor() {
    const e = env();
    if (isStorageConfigured(e)) {
      this.driver = 'cloudinary';
      this.cloud = {
        name: e.CLOUDINARY_CLOUD_NAME!,
        apiKey: e.CLOUDINARY_API_KEY!,
        apiSecret: e.CLOUDINARY_API_SECRET!,
        folder: e.CLOUDINARY_FOLDER.replace(/^\/+|\/+$/g, ''),
      };
      this.publicBase = `${CLOUDINARY_DELIVERY}/${this.cloud.name}`;
    } else {
      this.driver = 'local';
      this.publicBase = `${new URL(e.API_URL).origin}/uploads`;
      this.logger.warn('Cloudinary not configured (CLOUDINARY_*): files are stored in ./uploads (development only).');
    }
    allowMediaPrefix(`${this.publicBase}/`);
  }

  async put(key: string, body: Buffer, contentType: string): Promise<string> {
    if (!this.cloud) {
      const path = resolve(LOCAL_UPLOADS_DIR, key);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, body);
      return `${this.publicBase}/${key}`;
    }

    const audio = key.startsWith('audios/');
    const video = !audio && this.resourceType(key) === 'video';
    const params: Record<string, string> = { public_id: this.publicId(key), timestamp: String(Math.floor(Date.now() / 1000)) };
    if (video) {
      // MOV (iPhone, often HEVC) and WebM do not play in every browser: Cloudinary prepares an H.264 MP4
      // right after the upload, in the background, and Kiff stores the URL of that MP4.
      params.eager = `${VIDEO_TRANSFORMATION}/mp4`;
      params.eager_async = 'true';
    }
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(body)], { type: contentType }), key.split('/').pop());
    for (const [k, v] of Object.entries(params)) form.append(k, v);
    form.append('api_key', this.cloud.apiKey);
    form.append('signature', signCloudinary(params, this.cloud.apiSecret));

    const result = await this.call<{ secure_url: string }>(`${this.resourceType(key)}/upload`, form, 120_000);
    if (audio) {
      // Delivered as MP3, converted by Cloudinary on first play: WebM/Opus does not play everywhere (older Safari).
      return result.secure_url.replace(/\.[^./]+$/, '.mp3');
    }
    if (video) {
      // Same transformation as the eager one, with the .mp4 extension: the URL of the converted file.
      return result.secure_url.replace('/video/upload/', `/video/upload/${VIDEO_TRANSFORMATION}/`).replace(/\.[^./]+$/, '.mp4');
    }
    // Images: format (WebP/AVIF) and quality picked per browser by Cloudinary.
    return result.secure_url.replace('/image/upload/', '/image/upload/f_auto,q_auto/');
  }

  /**
   * URL of the edited version of an uploaded video (Cloudinary only): the edit's steps come before the
   * H.264 conversion. Cloudinary starts preparing that version in the background right away.
   * Without Cloudinary the video cannot be edited and its URL is returned as is.
   */
  async editVideo(key: string, url: string, edit: VideoEdit, overlayKey?: string): Promise<string> {
    const marker = `/video/upload/${VIDEO_TRANSFORMATION}/`;
    if (!this.cloud || !url.includes(marker)) {
      if (videoEditTransformation(edit)) this.logger.warn('Video edits need Cloudinary: the video is posted unedited.');
      return url;
    }
    const chain = videoEditTransformation(edit, overlayKey ? this.publicId(overlayKey) : undefined);
    if (!chain) return url;
    const params: Record<string, string> = {
      eager: `${chain}/${VIDEO_TRANSFORMATION}/mp4`,
      eager_async: 'true',
      public_id: this.publicId(key),
      timestamp: String(Math.floor(Date.now() / 1000)),
      type: 'upload',
    };
    const form = new FormData();
    for (const [k, v] of Object.entries(params)) form.append(k, v);
    form.append('api_key', this.cloud.apiKey);
    form.append('signature', signCloudinary(params, this.cloud.apiSecret));
    // Not awaited for the answer's content: if it fails, Cloudinary builds the version on the first view instead.
    await this.call('video/explicit', form, 30_000).catch(() => undefined);
    return url.replace(marker, `/video/upload/${chain}/${VIDEO_TRANSFORMATION}/`);
  }

  async delete(key: string): Promise<void> {
    if (!this.cloud) {
      await rm(resolve(LOCAL_UPLOADS_DIR, key), { force: true });
      return;
    }
    const params = { invalidate: 'true', public_id: this.publicId(key), timestamp: String(Math.floor(Date.now() / 1000)) };
    const form = new FormData();
    for (const [k, v] of Object.entries(params)) form.append(k, v);
    form.append('api_key', this.cloud.apiKey);
    form.append('signature', signCloudinary(params, this.cloud.apiSecret));
    const result = await this.call<{ result: string }>(`${this.resourceType(key)}/destroy`, form, 30_000);
    if (result.result !== 'ok' && result.result !== 'not found') throw new Error(`Cloudinary destroy answered "${result.result}"`);
  }

  private publicId(key: string) {
    const id = key.replace(/\.[^./]+$/, '');
    return this.cloud!.folder ? `${this.cloud!.folder}/${id}` : id;
  }

  private resourceType(key: string): 'image' | 'video' {
    // Cloudinary stores audio files as "video" resources.
    return key.startsWith('videos/') || key.startsWith('audios/') ? 'video' : 'image';
  }

  private async call<T>(path: string, form: FormData, timeoutMs: number): Promise<T> {
    const res = await fetch(`${CLOUDINARY_API}/${this.cloud!.name}/${path}`, { method: 'POST', body: form, signal: AbortSignal.timeout(timeoutMs) });
    const data = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
    if (!res.ok) {
      const message = data.error?.message ?? `HTTP ${res.status}`;
      this.logger.error(`Cloudinary ${path} failed: ${message}`);
      throw new Error(`Cloudinary ${path} failed: ${message}`);
    }
    return data;
  }
}
