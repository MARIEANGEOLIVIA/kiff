import { useSyncExternalStore } from 'react'
import { apiGet, apiPut } from './api'
import { DEFAULT_AVATAR } from './store'

/*
 * Notifications : demandes d'ami, réactions, commentaires, likes de loops, participations aux événements.
 * Rechargées à l'ouverture du panneau et toutes les 60 s tant que l'application est ouverte.
 */

const POLL_MS = 60_000

let state = { items: [], unread: 0, loaded: false }
const listeners = new Set()
let timer = null

function set(patch) {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

export function useNotifications(selector) {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => selector(state),
  )
}

export async function loadNotifications() {
  const data = await apiGet('/notifications')
  set({
    items: data.items.map((n) => ({ ...n, actor: { ...n.actor, photo: n.actor.photo || DEFAULT_AVATAR }, at: new Date(n.at).getTime() })),
    unread: data.unread,
    loaded: true,
  })
}

/** Panneau ouvert : le compteur passe à zéro, les éléments restent marqués « nouveaux » jusqu'au prochain chargement. */
export async function markNotificationsSeen() {
  if (!state.unread) return
  set({ unread: 0 })
  await apiPut('/notifications/seen').catch(() => {})
}

export function startNotifications() {
  loadNotifications().catch(() => {})
  clearInterval(timer)
  timer = setInterval(() => {
    if (document.visibilityState === 'visible') loadNotifications().catch(() => {})
  }, POLL_MS)
}

export function stopNotifications() {
  clearInterval(timer)
  timer = null
  set({ items: [], unread: 0, loaded: false })
}

const REACTIONS = { love: '❤️', fire: '🔥', haha: '😂', wow: '😮', sad: '😢', clap: '👏' }

/** Texte et destination de chaque notification. */
export function describe(n) {
  const who = n.actor.first || n.actor.name
  switch (n.type) {
    case 'friend_request':
      return { text: `${who} vous a envoyé une demande d'ami`, to: '/amis' }
    case 'friend_accept':
      return { text: `${who} a accepté votre demande d'ami`, to: `/profil/${n.actor.handle}` }
    case 'post_reaction':
      return { text: `${who} a réagi ${REACTIONS[n.extra] ?? ''} à votre publication`, to: `/home?vue=mes-publications&post=${n.targetId}` }
    case 'post_comment':
      return { text: `${who} a commenté : « ${n.extra} »`, to: `/home?vue=mes-publications&post=${n.targetId}&commentaires=1` }
    case 'loop_like':
      return { text: `${who} a aimé votre loop`, to: `/loops?loop=${n.targetId}` }
    case 'loop_comment':
      return { text: `${who} a commenté votre loop : « ${n.extra} »`, to: `/loops?loop=${n.targetId}` }
    case 'event_rsvp': {
      const [status, ...title] = (n.extra ?? '').split(' · ')
      const verb = status === 'going' ? 'participe à' : 'est intéressé·e par'
      return { text: `${who} ${verb} « ${title.join(' · ')} »`, to: '/evenements' }
    }
    default:
      return { text: who, to: '/home' }
  }
}
