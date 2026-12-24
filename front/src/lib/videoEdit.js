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

/** Sticker vidéo : cadre carré (square) et toujours sans le son. */
export const STICKER_VIDEO_EDIT = { ...EMPTY_VIDEO_EDIT, fill: false, square: true, muted: true }

/** Ce qui part au serveur : rien si la vidéo n'a pas été touchée. `overlay` : URL du calque de stickers déjà importé. */
export function videoEditPayload(edit, duration, overlay) {
  const out = {}
  if (overlay) out.overlay = overlay
  if (edit.start > 0) out.start = Math.round(edit.start * 10) / 10
  if (edit.end != null && duration && edit.end < duration - 0.05) out.end = Math.round(edit.end * 10) / 10
  if (edit.speed !== 1) out.speed = edit.speed
  if (edit.rotate) out.rotate = edit.rotate
  if (edit.flip) out.flip = true
  if (edit.square) out.square = true
  else if (edit.fill) out.fill = true
  if (edit.filter !== 'none') out.filter = edit.filter
  if (edit.muted) out.muted = true
  return Object.keys(out).length ? out : undefined
}
