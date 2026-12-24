/**
 * Filtres vidéo : mêmes noms que côté serveur (VIDEO_FILTERS), où Cloudinary les applique pour de vrai.
 * `css` en donne un aperçu fidèle dans le navigateur (luminosité, contraste, saturation).
 */
export const VIDEO_FILTERS = [
  { id: 'none', label: 'Aucun', css: '' },
  { id: 'vivid', label: 'Éclat', css: 'saturate(1.4) contrast(1.15)' },
  { id: 'bright', label: 'Lumineux', css: 'brightness(1.15) saturate(1.1)' },
  { id: 'fade', label: 'Doux', css: 'contrast(0.75) saturate(0.7) brightness(1.1)' },
  { id: 'drama', label: 'Drame', css: 'contrast(1.4) brightness(0.9)' },
  { id: 'mono', label: 'N&B', css: 'saturate(0) contrast(1.15)' },
]
export const SPEEDS = [0.5, 1, 1.5, 2]
export const MIN_LENGTH = 1 // secondes

/** stickers : posés dans l'éditeur ; overlayImage : leur calque en PNG (data URL), importé à la publication. */
export const EMPTY_VIDEO_EDIT = { start: 0, end: null, speed: 1, rotate: 0, flip: false, fill: true, filter: 'none', muted: false, stickers: [], overlayImage: null }

/**
 * « Rogner » : format du cadre (aspect, largeur / hauteur ; null = celui de la vidéo), zoom (1 = la vidéo
 * couvre juste le cadre) et point de la vidéo au centre du cadre (x, y, de 0 à 1).
 */
export const DEFAULT_CROP = { aspect: 1, zoom: 1, x: 0.5, y: 0.5 }
export const CROP_ASPECTS = [
  { id: 'square', label: 'Carré', aspect: 1 },
  { id: 'original', label: 'Original', aspect: null },
  { id: 'portrait', label: '4:5', aspect: 4 / 5 },
  { id: 'story', label: '9:16', aspect: 9 / 16 },
  { id: 'wide', label: '16:9', aspect: 16 / 9 },
]

/** Sticker vidéo : rognable (carré par défaut) et toujours sans le son. */
export const STICKER_VIDEO_EDIT = { ...EMPTY_VIDEO_EDIT, fill: false, crop: DEFAULT_CROP, muted: true }

/**
 * Ce qui part au serveur : rien si la vidéo n'a pas été touchée. edit.cropRect : zone gardée en pixels,
 * calculée par l'éditeur ; sans elle (vidéo illisible dans ce navigateur), un cadre carré centré.
 * `overlay` : URL du calque de stickers déjà importé.
 */
export function videoEditPayload(edit, duration, overlay) {
  const out = {}
  if (overlay) out.overlay = overlay
  if (edit.start > 0) out.start = Math.round(edit.start * 10) / 10
  if (edit.end != null && duration && edit.end < duration - 0.05) out.end = Math.round(edit.end * 10) / 10
  if (edit.speed !== 1) out.speed = edit.speed
  if (edit.rotate) out.rotate = edit.rotate
  if (edit.flip) out.flip = true
  if (edit.cropRect) out.crop = edit.cropRect
  else if (edit.square || edit.crop?.aspect === 1) out.square = true
  else if (edit.fill) out.fill = true
  if (edit.filter !== 'none') out.filter = edit.filter
  if (edit.muted) out.muted = true
  return Object.keys(out).length ? out : undefined
}
