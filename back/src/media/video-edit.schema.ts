import { z } from 'zod';
import { mediaUrl } from '../common/schemas.js';
import { VIDEO_FILTERS } from './storage.service.js';

/** Edits of a video, applied by Cloudinary when it is published (loops, video stickers). */
export const videoEditSchema = z
  .object({
    start: z.number().min(0).max(3600).optional(),
    end: z.number().min(0).max(3600).optional(),
    speed: z.union([z.literal(0.5), z.literal(1), z.literal(1.5), z.literal(2)]).optional(),
    rotate: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).optional(),
    flip: z.boolean().optional(),
    fill: z.boolean().optional(),
    /** Square crop (video stickers); wins over fill. */
    square: z.boolean().optional(),
    filter: z.enum(Object.keys(VIDEO_FILTERS) as [keyof typeof VIDEO_FILTERS]).optional(),
    muted: z.boolean().optional(),
    /** Transparent image (the author's upload) laid over the whole frame: stickers that hide parts of the video. */
    overlay: mediaUrl.optional(),
  })
  .refine((e) => e.end === undefined || e.end - (e.start ?? 0) >= 1, 'La vidéo coupée doit durer au moins 1 seconde.');
