import { useEffect, useState, useSyncExternalStore } from 'react'

/* Petites notifications éphémères (« Publication supprimée », « Lien copié »…). */
let toasts = []
const listeners = new Set()
const emit = () => listeners.forEach((l) => l())

export function toast(message, { tone = 'default', duration = 2600 } = {}) {
  const id = Math.random().toString(36).slice(2)
  toasts = [...toasts, { id, message, tone }]
  emit()
  setTimeout(() => {
    toasts = toasts.filter((t) => t.id !== id)
    emit()
  }, duration)
}

export function useToasts() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => toasts,
  )
}

/** Heure courante rafraîchie chaque minute (pour « il y a 5 minutes »). */
export function useNow(interval = 60_000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), interval)
    return () => clearInterval(t)
  }, [interval])
  return now
}
