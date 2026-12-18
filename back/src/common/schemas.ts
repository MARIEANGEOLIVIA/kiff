import { z } from 'zod';

/** Path ids are UUIDs: anything else is simply "not found" for the client, but we answer 400 early. */
export const uuidParam = z.uuid('Identifiant invalide.');

/**
 * Prefixes a stored media URL may start with: the storage's public URL (set by StorageService at startup)
 * and the demo images shipped with the front. Stops clients from storing arbitrary third-party URLs.
 */
const allowedMediaPrefixes = new Set<string>(['/images/']);

export function allowMediaPrefix(prefix: string) {
  allowedMediaPrefixes.add(prefix);
}

export function isAllowedMediaUrl(url: string) {
  if (url.includes('..')) return false;
  for (const prefix of allowedMediaPrefixes) if (url.startsWith(prefix)) return true;
  return false;
}

export const mediaUrl = z
  .string()
  .max(1000)
  .refine(isAllowedMediaUrl, 'Média inconnu : importez le fichier avec POST /media.');

export const HANDLE_RE = /^[a-z0-9._]{3,30}$/;

export const paginationQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().optional(),
});

/** Cursor = "<ISO date>|<uuid>" of the last item returned. */
export function encodeCursor(createdAt: Date, id: string) {
  return Buffer.from(`${createdAt.toISOString()}|${id}`).toString('base64url');
}

export function decodeCursor(cursor?: string): { createdAt: Date; id: string } | null {
  if (!cursor) return null;
  const [date, id] = Buffer.from(cursor, 'base64url').toString().split('|');
  const createdAt = new Date(date ?? '');
  if (Number.isNaN(createdAt.getTime()) || !z.uuid().safeParse(id).success) return null;
  return { createdAt, id: id! };
}
