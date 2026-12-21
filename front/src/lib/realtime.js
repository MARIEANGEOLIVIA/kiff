import { API_URL } from './env'
import { getAccessToken, refreshSession } from './session'

/*
 * Flux temps réel de l'API (Server-Sent Events sur GET /realtime) : nouveaux messages, accusés de lecture,
 * signaux d'appel. Ouvert avec fetch() pour envoyer l'en-tête Authorization (EventSource ne le permet pas),
 * et rouvert automatiquement avec un access token neuf quand il se coupe (réseau, mise en veille de l'API).
 */

const listeners = new Map() // type -> Set<fn>
const statusListeners = new Set()
let controller = null
let running = false
let connected = false
let retry = 0

function emit(type, data) {
  listeners.get(type)?.forEach((fn) => {
    try {
      fn(data)
    } catch (e) {
      console.error(e)
    }
  })
}

function setConnected(value) {
  if (connected === value) return
  connected = value
  statusListeners.forEach((fn) => fn(value))
}

/** Abonnement à un type d'événement ('message', 'read', 'call'). Renvoie la fonction de désabonnement. */
export function onRealtime(type, fn) {
  if (!listeners.has(type)) listeners.set(type, new Set())
  listeners.get(type).add(fn)
  return () => listeners.get(type)?.delete(fn)
}

export function onRealtimeStatus(fn) {
  statusListeners.add(fn)
  fn(connected)
  return () => statusListeners.delete(fn)
}

export const isRealtimeConnected = () => connected

const wait = (ms) => new Promise((r) => setTimeout(r, ms))

/** Lit le flux « event: x / data: y » ligne par ligne. */
async function readStream(body) {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  let event = 'message'
  let data = []
  for (;;) {
    const { value, done } = await reader.read()
    if (done) return
    buffer += value
    let nl
    while ((nl = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, nl).replace(/\r$/, '')
      buffer = buffer.slice(nl + 1)
      if (line === '') {
        if (data.length) {
          const raw = data.join('\n')
          let parsed = raw
          try {
            parsed = JSON.parse(raw)
          } catch {
            /* texte brut */
          }
          if (event !== 'ping') emit(event, parsed)
        }
        event = 'message'
        data = []
      } else if (line.startsWith('event:')) event = line.slice(6).trim()
      else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''))
    }
  }
}

async function loop() {
  while (running) {
    controller = new AbortController()
    try {
      let token = getAccessToken() ?? (await refreshSession())?.accessToken
      if (!token) throw new Error('no session')
      let res = await fetch(`${API_URL}/realtime`, { headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' }, signal: controller.signal })
      if (res.status === 401) {
        token = (await refreshSession())?.accessToken
        if (!token) throw new Error('no session')
        res = await fetch(`${API_URL}/realtime`, { headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' }, signal: controller.signal })
      }
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`)
      setConnected(true)
      retry = 0
      emit('open', null)
      await readStream(res.body)
    } catch {
      /* coupure : on réessaie */
    }
    setConnected(false)
    if (!running) return
    retry = Math.min(retry + 1, 6)
    await wait(Math.min(1000 * 2 ** retry, 30_000))
  }
}

/** Démarre le flux (une seule fois, même si appelé plusieurs fois). */
export function startRealtime() {
  if (running) return
  running = true
  loop()
}

export function stopRealtime() {
  running = false
  controller?.abort()
  setConnected(false)
}
