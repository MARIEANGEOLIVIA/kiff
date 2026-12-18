import { detectFileType } from './file-type.js';

const withHeader = (...parts: (number[] | string)[]) =>
  Buffer.concat([...parts.map((p) => (typeof p === 'string' ? Buffer.from(p, 'latin1') : Buffer.from(p))), Buffer.alloc(16)]);

describe('detectFileType', () => {
  it.each([
    ['jpeg', withHeader([0xff, 0xd8, 0xff, 0xe0]), 'image/jpeg'],
    ['png', withHeader([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), 'image/png'],
    ['gif', withHeader('GIF89a'), 'image/gif'],
    ['webp', withHeader('RIFF', [0, 0, 0, 0], 'WEBP'), 'image/webp'],
    ['webm', withHeader([0x1a, 0x45, 0xdf, 0xa3]), 'video/webm'],
    ['mp4', withHeader([0, 0, 0, 0x18], 'ftypisom'), 'video/mp4'],
    ['mov', withHeader([0, 0, 0, 0x14], 'ftypqt  '), 'video/quicktime'],
  ])('recognises %s', (_, buf, mime) => {
    expect(detectFileType(buf)?.mime).toBe(mime);
  });

  it('refuses HEIC, text, SVG and tiny files', () => {
    expect(detectFileType(withHeader([0, 0, 0, 0x18], 'ftypheic'))).toBeNull();
    expect(detectFileType(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull();
    expect(detectFileType(Buffer.from('hello world, not a file'))).toBeNull();
    expect(detectFileType(Buffer.from([0xff, 0xd8]))).toBeNull();
  });
});
