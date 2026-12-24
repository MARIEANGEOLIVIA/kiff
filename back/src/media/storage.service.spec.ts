import { createHash } from 'node:crypto';
import { vi } from 'vitest';
import { isAllowedMediaUrl } from '../common/schemas.js';
import { resetEnv } from '../config/env.js';
import { uneditedUrl } from './media.service.js';
import { signCloudinary, StorageService, videoEditTransformation } from './storage.service.js';

describe('StorageService with Cloudinary', () => {
  const saved = { ...process.env };

  beforeEach(() => {
    Object.assign(process.env, {
      NODE_ENV: 'test',
      DATABASE_URL: 'pglite:memory',
      JWT_SECRET: 'x'.repeat(40),
      CLOUDINARY_CLOUD_NAME: 'kiffcloud',
      CLOUDINARY_API_KEY: '123456',
      CLOUDINARY_API_SECRET: 'shh',
      CLOUDINARY_FOLDER: 'kiff',
    });
    resetEnv();
  });

  afterEach(() => {
    process.env = { ...saved };
    resetEnv();
    vi.restoreAllMocks();
  });

  const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

  it('turns a video edit into Cloudinary steps, in order, and nothing for an untouched video', () => {
    expect(videoEditTransformation({})).toBe('');
    expect(videoEditTransformation({ start: 0, speed: 1, rotate: 0, filter: 'none' })).toBe('');
    expect(videoEditTransformation({ start: 1.234, end: 6, speed: 2, rotate: 90, flip: true, fill: true, filter: 'mono', muted: true })).toBe(
      'so_1.2,eo_6/e_accelerate:100/a_90/a_hflip/c_fill,ar_9:16/e_saturation:-100/e_contrast:15/ac_none',
    );
    expect(videoEditTransformation({ speed: 0.5 })).toBe('e_accelerate:-50');
    // Video stickers: a square crop, which wins over the 9:16 fill.
    expect(videoEditTransformation({ square: true, fill: true, muted: true })).toBe('c_fill,ar_1:1/ac_none');
    // « Rogner » : the area kept, after the rotation; wins over the square.
    expect(videoEditTransformation({ rotate: 90, crop: { x: 120, y: 40, w: 480, h: 480 }, square: true })).toBe('a_90/c_crop,h_480,w_480,x_120,y_40');
    // Stickers: an image layer stretched over the final frame, after the filter, before the sound.
    expect(videoEditTransformation({ fill: true, filter: 'mono', muted: true }, 'kiff/images/u1/s')).toBe(
      'c_fill,ar_9:16/e_saturation:-100/e_contrast:15/l_kiff:images:u1:s/c_scale,fl_relative,h_1.0,w_1.0/fl_layer_apply/ac_none',
    );
  });

  it('edits an uploaded video: transformed URL, background preparation, original URL found again for deletion', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(answer({ status: 'processing' }));
    const base = 'https://res.cloudinary.com/kiffcloud/video/upload/vc_h264,q_auto/v1/kiff/videos/u1/b.mp4';

    const url = await new StorageService().editVideo('videos/u1/b.mov', base, { start: 2, end: 8, muted: true });

    expect(url).toBe('https://res.cloudinary.com/kiffcloud/video/upload/so_2,eo_8/ac_none/vc_h264,q_auto/v1/kiff/videos/u1/b.mp4');
    const [endpoint, init] = fetchSpy.mock.calls[0]!;
    expect(endpoint).toBe('https://api.cloudinary.com/v1_1/kiffcloud/video/explicit');
    const form = init!.body as FormData;
    expect(form.get('public_id')).toBe('kiff/videos/u1/b');
    expect(form.get('eager')).toBe('so_2,eo_8/ac_none/vc_h264,q_auto/mp4');
    expect(uneditedUrl(url)).toBe(base);
    expect(uneditedUrl(base)).toBe(base);
  });

  it('signs parameters the way Cloudinary expects (sorted, then the secret, SHA-1)', () => {
    const expected = createHash('sha1').update('public_id=kiff/a&timestamp=100shh').digest('hex');
    expect(signCloudinary({ timestamp: '100', public_id: 'kiff/a' }, 'shh')).toBe(expected);
  });

  it('uploads an image with a signed request and returns an optimized delivery URL', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(answer({ secure_url: 'https://res.cloudinary.com/kiffcloud/image/upload/v1/kiff/images/u1/a.png' }));
    const storage = new StorageService();
    expect(storage.driver).toBe('cloudinary');

    const url = await storage.put('images/u1/a.png', Buffer.from('png'), 'image/png');

    expect(url).toBe('https://res.cloudinary.com/kiffcloud/image/upload/f_auto,q_auto/v1/kiff/images/u1/a.png');
    const [endpoint, init] = fetchSpy.mock.calls[0]!;
    expect(endpoint).toBe('https://api.cloudinary.com/v1_1/kiffcloud/image/upload');
    const form = init!.body as FormData;
    expect(form.get('public_id')).toBe('kiff/images/u1/a');
    expect(form.get('api_key')).toBe('123456');
    expect(form.get('signature')).toBe(signCloudinary({ public_id: 'kiff/images/u1/a', timestamp: form.get('timestamp') as string }, 'shh'));
    expect(form.get('file')).toBeInstanceOf(Blob);
  });

  it('uploads videos with a signed background conversion to H.264 MP4 and returns the MP4 URL (MOV included)', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(answer({ secure_url: 'https://res.cloudinary.com/kiffcloud/video/upload/v1/kiff/videos/u1/b.mov' }));
    const url = await new StorageService().put('videos/u1/b.mov', Buffer.from('mov'), 'video/quicktime');

    expect(url).toBe('https://res.cloudinary.com/kiffcloud/video/upload/vc_h264,q_auto/v1/kiff/videos/u1/b.mp4');
    const [endpoint, init] = fetchSpy.mock.calls[0]!;
    expect(endpoint).toBe('https://api.cloudinary.com/v1_1/kiffcloud/video/upload');
    const form = init!.body as FormData;
    expect(form.get('eager')).toBe('vc_h264,q_auto/mp4');
    expect(form.get('eager_async')).toBe('true');
    expect(form.get('signature')).toBe(
      signCloudinary(
        { eager: 'vc_h264,q_auto/mp4', eager_async: 'true', public_id: 'kiff/videos/u1/b', timestamp: form.get('timestamp') as string },
        'shh',
      ),
    );
  });

  it('deletes with a signed destroy call on the right resource type', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(answer({ result: 'ok' }));
    await new StorageService().delete('videos/u1/b.mp4');
    const [endpoint, init] = fetchSpy.mock.calls[0]!;
    expect(endpoint).toBe('https://api.cloudinary.com/v1_1/kiffcloud/video/destroy');
    const form = init!.body as FormData;
    expect(form.get('public_id')).toBe('kiff/videos/u1/b');
    expect(form.get('invalidate')).toBe('true');
  });

  it('throws with Cloudinary’s message when a call fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(answer({ error: { message: 'Invalid Signature' } }, 401));
    await expect(new StorageService().put('images/u1/a.png', Buffer.from('png'), 'image/png')).rejects.toThrow('Invalid Signature');
  });

  it('only accepts media URLs from the Cloudinary account (or the demo images)', () => {
    new StorageService();
    expect(isAllowedMediaUrl('https://res.cloudinary.com/kiffcloud/image/upload/v1/kiff/images/u1/a.png')).toBe(true);
    expect(isAllowedMediaUrl('/images/people/p1.webp')).toBe(true);
    expect(isAllowedMediaUrl('https://res.cloudinary.com/someoneelse/image/upload/a.png')).toBe(false);
    expect(isAllowedMediaUrl('https://res.cloudinary.com/kiffcloudevil/image/upload/a.png')).toBe(false);
    expect(isAllowedMediaUrl('/images/../secret')).toBe(false);
  });
});
