import { apiDelete, apiGet, apiPost, apiUpload } from './api'
import { uploadIfNeeded } from './store'

/**
 * Stickers intégrés de Kiff : des petits personnages dessinés en SVG (components/messages/Stickers.jsx).
 * Le serveur ne stocke que l'`id` : ne jamais renommer un id déjà utilisé, les anciens messages le gardent.
 */
export const STICKERS = [
  { id: 'love', label: 'Je kiffe', color: '#ff6b9a', eyes: 'heart', mouth: 'smile', extras: ['blush', 'hearts'] },
  { id: 'lol', label: 'MDR', color: '#ffc93c', eyes: 'laugh', mouth: 'grin', extras: ['tears'] },
  { id: 'wow', label: 'Waouh', color: '#4cc9f0', eyes: 'wide', mouth: 'o', extras: ['sparkles'] },
  { id: 'sad', label: 'Snif', color: '#7aa2ff', eyes: 'sad', mouth: 'frown', extras: ['tear'] },
  { id: 'angry', label: 'Grrr', color: '#ff5a4e', eyes: 'angry', mouth: 'frown', extras: ['anger'] },
  { id: 'cool', label: 'Trop stylé', color: '#9b5de5', eyes: 'shades', mouth: 'smile', extras: ['sparkles'] },
  { id: 'sleepy', label: 'Dodo', color: '#b8b5ff', eyes: 'closed', mouth: 'small', extras: ['zzz'] },
  { id: 'party', label: 'Fête !', color: '#ff9f1c', eyes: 'laugh', mouth: 'grin', extras: ['confetti'] },
  { id: 'thanks', label: 'Merci', color: '#2ec4b6', eyes: 'laugh', mouth: 'smile', extras: ['blush', 'sparkles'] },
  { id: 'kiss', label: 'Bisous', color: '#ff7aa8', eyes: 'wink', mouth: 'kiss', extras: ['hearts'] },
  { id: 'ok', label: 'Ça marche', color: '#8ac926', eyes: 'dot', mouth: 'smile', extras: ['check'] },
  { id: 'oops', label: 'Oups', color: '#56cfe1', eyes: 'wide', mouth: 'wavy', extras: ['sweat'] },
  { id: 'hello', label: 'Coucou', color: '#ffb703', eyes: 'dot', mouth: 'grin', extras: ['wave'] },
  { id: 'hug', label: 'Câlin', color: '#ffadad', eyes: 'closed-happy', mouth: 'smile', extras: ['blush', 'hearts'] },
  { id: 'shock', label: 'Quoi ?!', color: '#ffd6a5', eyes: 'wide', mouth: 'big-o', extras: ['sweat', 'sparkles'] },
  { id: 'fire', label: 'Au top', color: '#ff6d00', eyes: 'star', mouth: 'grin', extras: ['flames'] },
]

const byId = new Map(STICKERS.map((s) => [s.id, s]))
export const stickerById = (id) => byId.get(id) ?? null

/* ---------- Mes stickers : faits par le membre à partir de ses photos ---------- */

export const fetchMyStickers = () => apiGet('/stickers')

/** `image` : data URL sortie de l'éditeur ; envoyée au stockage puis ajoutée à « Mes stickers ». */
export async function createSticker(image) {
  return apiPost('/stickers', { image: await uploadIfNeeded(image) })
}

/* Stickers vidéo : une courte vidéo, lue en boucle et sans le son dans la conversation. */
export const MAX_VIDEO_STICKER_SECONDS = 10
export const MAX_VIDEO_STICKER_BYTES = 10 * 1024 * 1024

/** Durée d'une vidéo choisie, en secondes. */
function videoSeconds(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const v = document.createElement('video')
    v.preload = 'metadata'
    v.onloadedmetadata = () => {
      URL.revokeObjectURL(url)
      resolve(v.duration)
    }
    v.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Vidéo illisible.'))
    }
    v.src = url
  })
}

/** Vérifie la vidéo (10 s, 10 Mo), l'envoie au stockage et l'ajoute à « Mes stickers ». */
export async function createVideoSticker(file) {
  if (file.size > MAX_VIDEO_STICKER_BYTES) throw new Error('Vidéo trop lourde pour un sticker (10 Mo maximum).')
  const seconds = await videoSeconds(file)
  if (seconds > MAX_VIDEO_STICKER_SECONDS + 0.5) throw new Error(`Vidéo trop longue : ${MAX_VIDEO_STICKER_SECONDS} secondes maximum pour un sticker.`)
  const { url } = await apiUpload(file, 'video')
  return apiPost('/stickers', { video: url })
}

/** Valeur de `sticker` d'un message qui porte un sticker vidéo. */
export const isVideoSticker = (m) => m?.sticker === 'custom-video'

/** Garde un sticker reçu dans une conversation. */
export const saveReceivedSticker = (messageId) => apiPost('/stickers', { fromMessageId: messageId })

export const deleteSticker = (id) => apiDelete(`/stickers/${id}`)
