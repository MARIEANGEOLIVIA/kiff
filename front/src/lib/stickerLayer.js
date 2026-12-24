/*
 * Stickers posés sur une photo ou une vidéo avant publication, par exemple pour cacher un visage, une plaque
 * ou une adresse. Ils sont incrustés dans le fichier publié (photo) ou dans la vidéo par Cloudinary :
 * personne ne peut les retirer pour voir ce qu'il y a dessous.
 *
 * Un sticker : { id, kind: 'emoji' | 'block', emoji, x, y, size }. x et y : centre, en fraction du cadre ;
 * size : largeur en fraction de la largeur du cadre.
 */

export const STICKER_EMOJIS = ['😎', '😂', '😍', '🥳', '🔥', '❤️', '✨', '⭐', '🌸', '🎉', '👑', '🙈', '🤫', '🫣', '👀', '💯', '🍀', '🌈', '🐱', '🦋']
export const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'
/** Hauteur d'un cache (rectangle noir), en fraction de sa largeur. */
export const BLOCK_RATIO = 0.45
export const MAX_STICKERS = 20

export const clamp = (v, min, max) => Math.min(max, Math.max(min, v))

export function newSticker(kind, emoji) {
  return { id: crypto.randomUUID(), kind, emoji: emoji ?? null, x: 0.5, y: 0.5, size: kind === 'block' ? 0.4 : 0.22 }
}

/** Dessine les stickers dans un canvas w×h (même rendu que l'aperçu). */
export function drawStickers(ctx, w, h, stickers) {
  for (const s of stickers) {
    const sw = s.size * w
    const x = s.x * w
    const y = s.y * h
    ctx.save()
    if (s.kind === 'block') {
      const sh = sw * BLOCK_RATIO
      ctx.fillStyle = '#000'
      ctx.beginPath()
      ctx.roundRect(x - sw / 2, y - sh / 2, sw, sh, sh * 0.2)
      ctx.fill()
    } else {
      ctx.font = `${Math.round(sw)}px ${EMOJI_FONT}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(s.emoji, x, y)
    }
    ctx.restore()
  }
}

/** Calque transparent des stickers, aux proportions du cadre (ratio = largeur / hauteur), en PNG. */
export function renderStickerLayer(stickers, ratio, longest = 1080) {
  const w = ratio >= 1 ? longest : Math.round(longest * ratio)
  const h = ratio >= 1 ? Math.round(longest / ratio) : longest
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  drawStickers(c.getContext('2d'), w, h, stickers)
  return c.toDataURL('image/png')
}
