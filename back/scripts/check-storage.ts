/*
 * Checks the Cloudinary configuration with your real keys:
 * uploads a tiny image, reads it back from its public URL, then deletes it.   npm run check:storage
 */
import './load-env.js';
import { StorageService } from '../src/media/storage.service.js';

const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
const missing = Object.entries({ CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET })
  .filter(([, v]) => !v)
  .map(([k]) => k);
if (missing.length) {
  console.error(`Missing in .env: ${missing.join(', ')}`);
  process.exit(1);
}

// 1x1 transparent PNG.
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const key = `images/healthcheck/${Date.now()}.png`;
const storage = new StorageService();

let url: string;
try {
  url = await storage.put(key, png, 'image/png');
  console.log(`1/3 upload OK      ${url}`);
} catch (e) {
  console.error(`1/3 upload FAILED: ${(e as Error).message}\n    Check CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET.`);
  process.exit(1);
}

const res = await fetch(url).catch((e: Error) => ({ ok: false, status: 0, statusText: e.message }));
if (res.ok) console.log('2/3 public read OK');
else console.error(`2/3 public read FAILED (${res.status}) ${url}`);

await storage.delete(key);
console.log('3/3 delete OK');
process.exit(res.ok ? 0 : 1);
