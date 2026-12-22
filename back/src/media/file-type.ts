/** Detects the real type of an upload from its first bytes: the client's Content-Type is not trusted. */
export type DetectedType = { mime: string; ext: string; kind: 'image' | 'video' | 'audio' };

export function detectFileType(buf: Buffer): DetectedType | null {
  if (buf.length < 12) return null;
  const ascii = (start: number, end: number) => buf.subarray(start, end).toString('latin1');
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg', kind: 'image' };
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: 'image/png', ext: 'png', kind: 'image' };
  if (ascii(0, 6) === 'GIF87a' || ascii(0, 6) === 'GIF89a') return { mime: 'image/gif', ext: 'gif', kind: 'image' };
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return { mime: 'image/webp', ext: 'webp', kind: 'image' };
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WAVE') return { mime: 'audio/wav', ext: 'wav', kind: 'audio' };
  if (ascii(0, 4) === 'OggS') return { mime: 'audio/ogg', ext: 'ogg', kind: 'audio' };
  if (ascii(0, 3) === 'ID3' || (buf[0] === 0xff && (buf[1]! & 0xe0) === 0xe0)) return { mime: 'audio/mpeg', ext: 'mp3', kind: 'audio' };
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return { mime: 'video/webm', ext: 'webm', kind: 'video' };
  if (ascii(4, 8) === 'ftyp') {
    const brand = ascii(8, 12);
    if (brand === 'qt  ') return { mime: 'video/quicktime', ext: 'mov', kind: 'video' };
    // HEIC/AVIF photos are also ISO-BMFF files: refuse them rather than store them as videos.
    if (/^(heic|heix|hevc|mif1|msf1|avif|avis)$/.test(brand)) return null;
    return { mime: 'video/mp4', ext: 'mp4', kind: 'video' };
  }
  return null;
}

/**
 * Voice notes: browsers record into the same containers as videos (WebM with Opus on Chrome/Firefox,
 * MP4 with AAC on Safari). When an audio file is expected, those containers are read as audio.
 */
export function asAudio(type: DetectedType | null): DetectedType | null {
  if (!type) return null;
  if (type.kind === 'audio') return type;
  if (type.mime === 'video/webm') return { mime: 'audio/webm', ext: 'webm', kind: 'audio' };
  if (type.mime === 'video/mp4') return { mime: 'audio/mp4', ext: 'm4a', kind: 'audio' };
  return null;
}
