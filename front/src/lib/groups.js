import { useSyncExternalStore } from 'react'
import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from './api'
import { onRealtime } from './realtime'
import { DEFAULT_AVATAR, ME_KEY, uploadIfNeeded } from './store'
import { refreshUnread } from './messages'

/*
 * Discussions de groupe : liste de ses groupes, fil de chaque groupe et membres.
 * Les messages, modifications et changements de membres arrivent en direct (group_message, group_message_update,
 * group_update, group_removed).
 */

let state = {
  groups: [], // [{ id, name, photo, role, members, unread, last, activity }]
  loaded: false,
  threads: {}, // groupId -> { items (anciens -> récents), nextCursor, loading }
  details: {}, // groupId -> { id, name, photo, role, members: [{ person, role }] }
  openGroup: null, // groupe affiché : ses messages sont lus aussitôt
}
const listeners = new Set()

function set(patch) {
  state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) }
  listeners.forEach((l) => l())
}

export function useGroups(selector) {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => selector(state),
  )
}

const ms = (d) => (d ? new Date(d).getTime() : null)
const toPerson = (p) => (p ? { ...p, photo: p.photo || DEFAULT_AVATAR } : p)
const toMessage = (m) => ({ ...m, createdAt: ms(m.createdAt), editedAt: ms(m.editedAt), author: m.author ? toPerson(m.author) : undefined })
const toGroup = (g) => ({ ...g, activity: ms(g.activity), last: g.last ? toMessage(g.last) : null })
const toDetail = (d) => ({ ...d, members: d.members.map((m) => ({ ...m, person: toPerson(m.person) })) })

export async function loadGroups() {
  const list = await apiGet('/groups')
  set({ groups: list.map(toGroup), loaded: true })
}

export async function loadGroup(id) {
  const detail = toDetail(await apiGet(`/groups/${id}`))
  set((s) => ({ details: { ...s.details, [id]: detail } }))
  return detail
}

/** Charge le fil d'un groupe (ou la page précédente avec more = true). */
export async function loadGroupThread(id, { more = false } = {}) {
  const current = state.threads[id]
  if (current?.loading || (more && !current?.nextCursor)) return
  set((s) => ({ threads: { ...s.threads, [id]: { items: [], ...current, loading: true } } }))
  try {
    const cursor = more ? `&cursor=${encodeURIComponent(current.nextCursor)}` : ''
    const res = await apiGet(`/groups/${id}/messages?limit=40${cursor}`)
    const page = res.items.map(toMessage).reverse()
    set((s) => {
      const prev = s.threads[id]
      const items = more ? [...page, ...(prev?.items ?? [])] : merge(prev?.items ?? [], page)
      return { threads: { ...s.threads, [id]: { items, nextCursor: res.nextCursor, loading: false } } }
    })
  } catch (e) {
    set((s) => ({ threads: { ...s.threads, [id]: { ...s.threads[id], loading: false, error: e.message } } }))
    throw e
  }
}

function merge(a, b) {
  const byId = new Map([...a, ...b].map((m) => [m.id, m]))
  return [...byId.values()].sort((x, y) => x.createdAt - y.createdAt)
}

/** { name, photo (data URL ou null), memberIds } */
export async function createGroup({ name, photo, memberIds }) {
  const group = await apiPost('/groups', { name, photo: photo ? await uploadIfNeeded(photo) : null, memberIds })
  set((s) => ({ details: { ...s.details, [group.id]: toDetail(group) } }))
  loadGroups().catch(() => {})
  return group
}

export async function updateGroup(id, { name, photo }) {
  const body = {}
  if (name !== undefined) body.name = name
  if (photo !== undefined) body.photo = photo ? await uploadIfNeeded(photo) : null
  const detail = toDetail(await apiPatch(`/groups/${id}`, body))
  set((s) => ({ details: { ...s.details, [id]: detail }, groups: s.groups.map((g) => (g.id === id ? { ...g, name: detail.name, photo: detail.photo } : g)) }))
}

export async function addGroupMembers(id, userIds) {
  const detail = toDetail(await apiPost(`/groups/${id}/members`, { userIds }))
  set((s) => ({ details: { ...s.details, [id]: detail } }))
}

export async function removeGroupMember(id, userId) {
  const res = await apiDelete(`/groups/${id}/members/${userId}`)
  if (userId === ME_KEY || res.left) return forget(id)
  set((s) => ({ details: { ...s.details, [id]: toDetail(res) } }))
}

export async function setGroupRole(id, userId, role) {
  const detail = toDetail(await apiPut(`/groups/${id}/members/${userId}/role`, { role }))
  set((s) => ({ details: { ...s.details, [id]: detail } }))
}

export async function sendGroupMessage(id, body) {
  receive(await apiPost(`/groups/${id}/messages`, body))
}

export async function editGroupMessage(id, messageId, text) {
  applyUpdate(await apiPatch(`/groups/${id}/messages/${messageId}`, { text }))
}

export async function deleteGroupMessage(id, messageId) {
  applyUpdate(await apiDelete(`/groups/${id}/messages/${messageId}`))
}

export async function markGroupRead(id) {
  const g = state.groups.find((x) => x.id === id)
  if (g?.unread) set((s) => ({ groups: s.groups.map((x) => (x.id === id ? { ...x, unread: 0 } : x)) }))
  await apiPut(`/groups/${id}/read`).catch(() => {})
  refreshUnread().catch(() => {})
}

export function setOpenGroup(id) {
  set({ openGroup: id })
  if (id) markGroupRead(id)
}

/** Nouveau message (envoyé ou reçu) : ajouté au fil, le groupe remonte en tête de liste. */
function receive(raw) {
  const m = toMessage(raw)
  const viewing = state.openGroup === m.groupId && document.visibilityState === 'visible'
  const incoming = m.from !== ME_KEY && m.kind === 'text'
  set((s) => {
    const thread = s.threads[m.groupId]
    const threads = thread ? { ...s.threads, [m.groupId]: { ...thread, items: merge(thread.items, [m]) } } : s.threads
    const g = s.groups.find((x) => x.id === m.groupId)
    const groups = g
      ? [{ ...g, last: m, activity: m.createdAt, unread: g.unread + (incoming && !viewing ? 1 : 0) }, ...s.groups.filter((x) => x !== g)]
      : s.groups
    return { threads, groups }
  })
  if (!state.groups.some((x) => x.id === m.groupId)) loadGroups().catch(() => {})
  if (incoming && viewing) markGroupRead(m.groupId)
  else if (incoming) refreshUnread().catch(() => {})
}

function applyUpdate(raw) {
  const m = toMessage(raw)
  set((s) => {
    const thread = s.threads[m.groupId]
    const items = thread?.items.map((x) => {
      if (x.id === m.id) return m
      if (x.replyTo?.id === m.id) {
        const quote = m.deleted ? { ...x.replyTo, text: '', photo: null, audio: false, sticker: null, stickerUrl: null, deleted: true } : { ...x.replyTo, text: m.text.slice(0, 140) }
        return { ...x, replyTo: quote }
      }
      return x
    })
    return {
      threads: thread ? { ...s.threads, [m.groupId]: { ...thread, items } } : s.threads,
      groups: s.groups.map((g) => (g.last?.id === m.id ? { ...g, last: { ...m, author: g.last.author } } : g)),
    }
  })
}

/** Groupe quitté, ou membre retiré : il disparaît de la liste. */
function forget(id) {
  set((s) => {
    const threads = { ...s.threads }
    const details = { ...s.details }
    delete threads[id]
    delete details[id]
    return { groups: s.groups.filter((g) => g.id !== id), threads, details }
  })
}

onRealtime('group_message', receive)
onRealtime('group_message_update', applyUpdate)
onRealtime('group_update', ({ id }) => {
  loadGroups().catch(() => {})
  if (state.details[id]) loadGroup(id).catch(() => {})
})
onRealtime('group_removed', ({ id }) => forget(id))
onRealtime('open', () => {
  if (state.loaded) loadGroups().catch(() => {})
  if (state.openGroup) loadGroupThread(state.openGroup).catch(() => {})
})

export function resetGroups() {
  set({ groups: [], loaded: false, threads: {}, details: {}, openGroup: null })
}
