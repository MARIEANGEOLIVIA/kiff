import { useSyncExternalStore } from 'react'
import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from './api'
import { onRealtime } from './realtime'
import { DEFAULT_AVATAR, ME_KEY } from './store'

/*
 * Messagerie : conversations, fils de discussion et compteur de non-lus.
 * Les nouveaux messages et les accusés de lecture arrivent en direct par le flux temps réel (lib/realtime.js).
 */

export const MAX_MESSAGE_LENGTH = 2000

let state = {
  conversations: [], // [{ person, last, unread, online }]
  loaded: false,
  unread: 0,
  threads: {}, // userId -> { person, online, canMessage, items (anciens -> récents), nextCursor, loading }
  openWith: null, // fil affiché à l'écran : ses messages sont lus aussitôt
}
const listeners = new Set()

function set(patch) {
  state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) }
  listeners.forEach((l) => l())
}

export function useMessages(selector) {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => selector(state),
  )
}

const toPerson = (p) => (p ? { ...p, photo: p.photo || DEFAULT_AVATAR } : p)
const toMessage = (m) => ({
  ...m,
  createdAt: new Date(m.createdAt).getTime(),
  readAt: m.readAt ? new Date(m.readAt).getTime() : null,
  editedAt: m.editedAt ? new Date(m.editedAt).getTime() : null,
})
const otherOf = (m) => (m.from === ME_KEY ? m.to : m.from)
const totalUnread = (conversations) => conversations.reduce((n, c) => n + c.unread, 0)

export async function loadConversations() {
  const list = await apiGet('/messages')
  const conversations = list.map((c) => ({ ...c, person: toPerson(c.person), last: toMessage(c.last) }))
  set({ conversations, loaded: true, unread: totalUnread(conversations) })
}

export async function refreshUnread() {
  const { count } = await apiGet('/messages/unread')
  set({ unread: count })
}

/** Charge le fil avec un membre (ou la page précédente avec more = true). */
export async function loadThread(userId, { more = false } = {}) {
  const current = state.threads[userId]
  if (current?.loading || (more && !current?.nextCursor)) return
  set((s) => ({ threads: { ...s.threads, [userId]: { items: [], ...current, loading: true } } }))
  try {
    const cursor = more ? `&cursor=${encodeURIComponent(current.nextCursor)}` : ''
    const res = await apiGet(`/messages/${userId}?limit=40${cursor}`)
    const page = res.items.map(toMessage).reverse()
    set((s) => {
      const prev = s.threads[userId]
      const items = more ? [...page, ...(prev?.items ?? [])] : mergeItems(prev?.items ?? [], page)
      return {
        threads: {
          ...s.threads,
          [userId]: { person: toPerson(res.person), online: res.online, canMessage: res.canMessage, items, nextCursor: res.nextCursor, loading: false },
        },
      }
    })
  } catch (e) {
    set((s) => ({ threads: { ...s.threads, [userId]: { ...s.threads[userId], loading: false, error: e.message } } }))
    throw e
  }
}

/** Fusionne sans doublons (un message déjà reçu en direct peut revenir dans la page chargée). */
function mergeItems(a, b) {
  const byId = new Map([...a, ...b].map((m) => [m.id, m]))
  return [...byId.values()].sort((x, y) => x.createdAt - y.createdAt)
}

/** `replyToId` : message de la conversation auquel on répond. */
export async function sendMessage(userId, { text = '', photo = null, audio = null, audioSeconds = null, sticker = null, customStickerId = null, replyToId = null }) {
  const body = customStickerId ? { customStickerId } : sticker ? { sticker } : { text, photo, audio, audioSeconds }
  const message = await apiPost(`/messages/${userId}`, { ...body, replyToId })
  receive(message)
  return message
}

/** « Partager » : envoie une publication, un loop ou une story (kind) à un ami, avec un mot facultatif. */
export async function shareTo(userId, { kind, id, text = '' }) {
  const message = await apiPost(`/messages/${userId}/share`, { kind, id, text: text.trim() })
  receive(message)
  return message
}

/** Réponse ou réaction à la story d'un ami : elle part dans sa messagerie, avec la photo de la story. */
export async function replyToStory(storyId, { text, reaction }) {
  const message = await apiPost(`/stories/${storyId}/reply`, reaction ? { reaction } : { text })
  receive(message)
  return message
}

/** Modifie le texte d'un de ses messages. */
export async function editMessage(id, text) {
  applyUpdate(await apiPatch(`/messages/item/${id}`, { text }))
}

/** scope 'all' : « Supprimer pour tout le monde » (ses messages) ; 'me' : « Supprimer pour moi ». */
export async function deleteMessage(id, scope) {
  if (scope === 'all') return applyUpdate(await apiDelete(`/messages/item/${id}?scope=all`))
  const m = Object.values(state.threads)
    .flatMap((t) => t.items)
    .find((x) => x.id === id)
  await apiDelete(`/messages/item/${id}?scope=me`)
  if (m) removeLocal(id, otherOf(m))
}

/** Message modifié ou supprimé pour tous : remplacé dans le fil, dans les réponses qui le citent et dans la liste. */
function applyUpdate(raw) {
  const m = toMessage(raw)
  const other = otherOf(m)
  set((s) => {
    const thread = s.threads[other]
    const items = thread?.items.map((x) => {
      if (x.id === m.id) return m
      if (x.replyTo?.id === m.id) {
        const quote = m.deleted ? { ...x.replyTo, text: '', photo: null, audio: false, sticker: null, stickerUrl: null, deleted: true } : { ...x.replyTo, text: m.text.slice(0, 140) }
        return { ...x, replyTo: quote }
      }
      return x
    })
    return {
      threads: thread ? { ...s.threads, [other]: { ...thread, items } } : s.threads,
      conversations: s.conversations.map((c) => (c.last?.id === m.id ? { ...c, last: m } : c)),
    }
  })
}

/** Message supprimé pour moi : retiré du fil ; la liste des conversations est rechargée (dernier message). */
function removeLocal(id, other) {
  set((s) => {
    const thread = s.threads[other]
    return thread ? { threads: { ...s.threads, [other]: { ...thread, items: thread.items.filter((x) => x.id !== id) } } } : {}
  })
  if (state.conversations.some((c) => c.last?.id === id)) loadConversations().catch(() => {})
}

export async function markRead(userId) {
  const conv = state.conversations.find((c) => c.person.id === userId)
  const thread = state.threads[userId]
  const hasUnread = conv?.unread || thread?.items.some((m) => m.from === userId && !m.readAt)
  if (!hasUnread) return
  set((s) => {
    const conversations = s.conversations.map((c) => (c.person.id === userId ? { ...c, unread: 0 } : c))
    return { conversations, unread: totalUnread(conversations) }
  })
  await apiPut(`/messages/${userId}/read`).catch(() => {})
}

export function setOpenThread(userId) {
  set({ openWith: userId })
  if (userId) markRead(userId)
}

/** Un message (envoyé ou reçu, en direct ou par l'API) : ajouté au fil et en tête des conversations. */
function receive(raw) {
  const m = toMessage(raw)
  const other = otherOf(m)
  const incoming = m.from !== ME_KEY
  const viewing = state.openWith === other && document.visibilityState === 'visible'
  set((s) => {
    const thread = s.threads[other]
    const threads = thread ? { ...s.threads, [other]: { ...thread, items: mergeItems(thread.items, [m]) } } : s.threads
    const existing = s.conversations.find((c) => c.person.id === other)
    const unreadAdd = incoming && !viewing ? 1 : 0
    let conversations
    if (existing) {
      conversations = [{ ...existing, last: m, unread: existing.unread + unreadAdd }, ...s.conversations.filter((c) => c !== existing)]
    } else {
      const person = thread?.person
      conversations = person ? [{ person, last: m, unread: unreadAdd, online: true }, ...s.conversations] : s.conversations
      if (!person) loadConversations().catch(() => {})
    }
    return { threads, conversations, unread: s.unread + unreadAdd }
  })
  if (incoming && viewing) markRead(other)
}

// Abonnements au flux temps réel (une fois, au chargement du module).
onRealtime('message', receive)
onRealtime('message_update', applyUpdate)
onRealtime('message_remove', ({ id, with: other }) => removeLocal(id, other))
onRealtime('read', ({ by }) => {
  set((s) => {
    const thread = s.threads[by]
    if (!thread) return {}
    const now = Date.now()
    return { threads: { ...s.threads, [by]: { ...thread, items: thread.items.map((m) => (m.to === by && !m.readAt ? { ...m, readAt: now } : m)) } } }
  })
})
// Après une coupure du flux, on recharge ce qui a pu arriver entre-temps.
onRealtime('open', () => {
  refreshUnread().catch(() => {})
  if (state.loaded) loadConversations().catch(() => {})
  if (state.openWith) loadThread(state.openWith).catch(() => {})
})

/** Remise à zéro (déconnexion). */
export function resetMessages() {
  set({ conversations: [], loaded: false, unread: 0, threads: {}, openWith: null })
}
