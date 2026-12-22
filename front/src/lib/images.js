export const ACCEPTED_IMAGES = 'image/jpeg,image/png,image/webp,image/gif'
const MAX_FILE_SIZE = 10 * 1024 * 1024

/** Vérifie le type et le poids d'une image choisie, puis la décode (ImageBitmap). */
export async function loadImage(file) {
  if (!file.type.startsWith('image/')) throw new Error('Ce fichier n’est pas une image.')
  if (file.size > MAX_FILE_SIZE) throw new Error('Image trop lourde (10 Mo maximum).')
  return createImageBitmap(file).catch(() => {
    throw new Error('Impossible de lire cette image.')
  })
}

/**
 * Lit une image choisie par l'utilisateur et la réduit (côté le plus long ≤ maxSide, WebP/JPEG)
 * pour qu'elle tienne dans le stockage du navigateur. Renvoie une data URL.
 */
export async function compressImage(file, maxSide = 1280, quality = 0.8) {
  const bitmap = await loadImage(file)
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close?.()

  const webp = canvas.toDataURL('image/webp', quality)
  return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', quality)
}
