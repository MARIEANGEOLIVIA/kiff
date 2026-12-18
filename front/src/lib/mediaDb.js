import { useEffect, useState } from 'react'

/*
 * Stockage des vidéos importées (Loops) dans IndexedDB : localStorage est limité à ~5 Mo
 * et n'accepte que du texte. Les fichiers restent dans ce navigateur uniquement.
 */
const DB_NAME = 'kiff-media'
const STORE = 'files'

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function run(mode, fn) {
  const db = await open()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode)
    const req = fn(tx.objectStore(STORE))
    tx.oncomplete = () => resolve(req?.result)
    tx.onerror = () => reject(tx.error ?? new Error('Stockage de la vidéo impossible.'))
    tx.onabort = () => reject(tx.error ?? new Error('Espace de stockage insuffisant pour cette vidéo.'))
  })
}

export const putMedia = (id, blob) => run('readwrite', (s) => s.put(blob, id))
export const getMedia = (id) => run('readonly', (s) => s.get(id))
export const deleteMedia = (id) => run('readwrite', (s) => s.delete(id)).catch(() => {})
export const clearMedia = () => run('readwrite', (s) => s.clear()).catch(() => {})

/** URL locale (blob:) d'un média stocké, libérée automatiquement. null pendant le chargement. */
export function useMediaUrl(id) {
  const [entry, setEntry] = useState({ id: null, url: null })
  useEffect(() => {
    if (!id) return undefined
    let url = null
    let alive = true
    getMedia(id)
      .then((blob) => {
        if (!alive || !blob) return
        url = URL.createObjectURL(blob)
        setEntry({ id, url })
      })
      .catch(() => {})
    return () => {
      alive = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [id])
  return entry.id === id ? entry.url : null
}
