import { useSyncExternalStore } from 'react'
import { apiUpload } from './api'

/*
 * Musique des publications.
 * - Catalogue : recherche iTunes (sans clé, appelée depuis le navigateur), extraits de 30 s.
 * - Mes fichiers : un fichier audio importé (MP3, M4A, OGG, WAV ; 10 Mo maximum).
 * Un seul lecteur pour toute l'app : lancer un morceau arrête le précédent.
 */

export const ACCEPTED_AUDIO = 'audio/mpeg,audio/mp3,audio/mp4,audio/x-m4a,audio/aac,audio/ogg,audio/wav,audio/x-wav,.mp3,.m4a,.ogg,.wav'
export const MAX_AUDIO_MB = 10

/** Recherche de chansons : [{ source: 'catalog', title, artist, url, cover }]. */
export async function searchSongs(query, { signal } = {}) {
  const q = query.trim()
  if (!q) return []
  const params = new URLSearchParams({ term: q, media: 'music', entity: 'song', limit: '25', country: 'FR' })
  const res = await fetch(`https://itunes.apple.com/search?${params}`, { signal })
  if (!res.ok) throw new Error('Recherche de musique indisponible. Réessayez.')
  const data = await res.json()
  return data.results
    .filter((t) => t.previewUrl && t.trackName)
    .map((t) => ({
      id: String(t.trackId),
      source: 'catalog',
      title: t.trackName.slice(0, 120),
      artist: (t.artistName ?? '').slice(0, 120),
      url: t.previewUrl,
      cover: t.artworkUrl100 ?? null,
    }))
}

/** Importe un fichier audio et renvoie la musique correspondante (titre = nom du fichier). */
export async function uploadSong(file) {
  if (file.size > MAX_AUDIO_MB * 1024 * 1024) throw new Error(`Fichier trop lourd (${MAX_AUDIO_MB} Mo maximum).`)
  const { url } = await apiUpload(file, 'audio')
  const title = file.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim().slice(0, 120) || 'Ma musique'
  return { source: 'upload', title, artist: '', url, cover: null }
}

/** Ce qui part à l'API (sans l'id de recherche). */
export const toMusicBody = (m) => (m ? { source: m.source, title: m.title, artist: m.artist ?? '', url: m.url, cover: m.cover ?? null } : null)

/* ---------- Lecteur partagé ---------- */

let audio = null
let state = { url: null, playing: false, progress: 0 }
const listeners = new Set()
const set = (patch) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

export function usePlayer() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )
}

/** Lance ou met en pause un morceau ; un autre morceau en cours s'arrête. */
export function togglePlay(url) {
  if (state.url === url && audio) {
    if (audio.paused) audio.play().catch(() => set({ playing: false }))
    else audio.pause()
    return
  }
  stopMusic()
  audio = new Audio(url)
  audio.preload = 'auto'
  audio.addEventListener('play', () => set({ playing: true }))
  audio.addEventListener('pause', () => set({ playing: false }))
  audio.addEventListener('ended', () => set({ playing: false, progress: 0 }))
  audio.addEventListener('timeupdate', () => audio?.duration && set({ progress: audio.currentTime / audio.duration }))
  set({ url, playing: true, progress: 0 })
  audio.play().catch(() => set({ playing: false }))
}

export function stopMusic() {
  if (audio) {
    audio.pause()
    audio.src = ''
  }
  audio = null
  set({ url: null, playing: false, progress: 0 })
}
