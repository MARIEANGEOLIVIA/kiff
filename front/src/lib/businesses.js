import { useSyncExternalStore } from 'react'
import {
  Bike, Coffee, Croissant, Dumbbell, Hotel, IceCreamCone, Landmark, MoreHorizontal, Palette, Scissors, ShoppingBag, Stethoscope,
  UtensilsCrossed, Wine, Wrench,
} from 'lucide-react'
import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from './api'
import { onRealtime } from './realtime'
import { DEFAULT_AVATAR, uploadIfNeeded } from './store'

/*
 * Pages entreprises et services (onglet Découvrir) : suggestions selon les envies et centres d’intérêt,
 * pages suivies (carte), prestations, et discussion avec la page (menus à cocher, commandes).
 */

/** Catégories (mêmes identifiants que l’API) ; elles servent aussi d’« envies » au membre. */
export const CATEGORIES = [
  { id: 'restaurant', label: 'Restaurant', wish: 'Bien manger', icon: UtensilsCrossed },
  { id: 'maquis', label: 'Maquis & bar', wish: 'Sortir le soir', icon: Wine },
  { id: 'glacier', label: 'Glacier', wish: 'Une glace', icon: IceCreamCone },
  { id: 'cafe', label: 'Café', wish: 'Un bon café', icon: Coffee },
  { id: 'patisserie', label: 'Boulangerie & pâtisserie', wish: 'Des douceurs', icon: Croissant },
  { id: 'hotel', label: 'Hôtel & hébergement', wish: 'Dormir ailleurs', icon: Hotel },
  { id: 'tourisme', label: 'Site touristique', wish: 'Découvrir des lieux', icon: Landmark },
  { id: 'loisirs', label: 'Loisirs & activités', wish: 'M’amuser', icon: Bike },
  { id: 'culture', label: 'Culture & art', wish: 'Culture', icon: Palette },
  { id: 'sport', label: 'Sport & bien-être', wish: 'Bouger', icon: Dumbbell },
  { id: 'beaute', label: 'Beauté & coiffure', wish: 'Prendre soin de moi', icon: Scissors },
  { id: 'sante', label: 'Santé', wish: 'Ma santé', icon: Stethoscope },
  { id: 'boutique', label: 'Boutique', wish: 'Shopping', icon: ShoppingBag },
  { id: 'service', label: 'Services', wish: 'Un service', icon: Wrench },
  { id: 'autre', label: 'Autre', wish: 'Autre chose', icon: MoreHorizontal },
]
export const categoryOf = (id) => CATEGORIES.find((c) => c.id === id) ?? CATEGORIES.at(-1)

export const CURRENCIES = ['XOF', 'XAF', 'EUR', 'USD', 'GBP', 'CAD', 'MAD', 'NGN', 'GHS', 'KES', 'CDF', 'GNF', 'RWF', 'ZAR']

/** Les prix sont stockés dans la plus petite unité de la devise (centimes d’euro, francs CFA). */
const digits = (currency) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits
export const fromMinor = (amount, currency) => amount / 10 ** digits(currency)
export const toMinor = (value, currency) => Math.round(Number(value) * 10 ** digits(currency))
export const formatPrice = (amount, currency) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency }).format(fromMinor(amount, currency))

export const formatDistance = (km) => (km == null ? '' : km < 1 ? `${Math.round(km * 1000)} m` : `${km < 10 ? km.toFixed(1).replace('.', ',') : Math.round(km)} km`)

/** Distance à vol d’oiseau, en km. */
export function distanceKm(a, b) {
  const rad = (d) => (d * Math.PI) / 180
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Position de l’appareil (le navigateur demande l’autorisation). */
export function getPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('La localisation n’est pas disponible sur cet appareil.'))
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      (e) => reject(new Error(e.code === 1 ? 'Autorisez la localisation pour voir les distances.' : 'Position introuvable pour le moment.')),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    )
  })
}

const withPerson = (p) => (p ? { ...p, photo: p.photo || DEFAULT_AVATAR } : p)
const toBusiness = (b) => ({ ...b, owner: withPerson(b.owner) })
export const toBusinessMessage = (m) => ({ ...m, createdAt: new Date(m.createdAt).getTime() })

/* ---------- Pages ---------- */

export async function discover({ category, q, position } = {}) {
  const params = new URLSearchParams()
  if (category) params.set('category', category)
  if (q) params.set('q', q)
  if (position) {
    params.set('lat', String(position.lat))
    params.set('lng', String(position.lng))
  }
  return (await apiGet(`/businesses/discover?${params}`)).map(toBusiness)
}

export const following = async () => (await apiGet('/businesses/following')).map(toBusiness)
export const myBusinesses = async () => (await apiGet('/businesses/mine')).map(toBusiness)
export const loadBusiness = async (id) => toBusiness(await apiGet(`/businesses/${id}`))

async function withUploads(data) {
  const body = { ...data }
  if ('photo' in body) body.photo = await uploadIfNeeded(body.photo)
  if ('cover' in body) body.cover = await uploadIfNeeded(body.cover)
  return body
}

export const createBusiness = async (data) => toBusiness(await apiPost('/businesses', await withUploads(data)))
export const updateBusiness = async (id, data) => toBusiness(await apiPatch(`/businesses/${id}`, await withUploads(data)))
export const deleteBusiness = (id) => apiDelete(`/businesses/${id}`)
export const followBusiness = async (id, on) => toBusiness(await (on ? apiPut(`/businesses/${id}/follow`) : apiDelete(`/businesses/${id}/follow`)))

/* ---------- Prestations ---------- */

export async function saveOffer(businessId, offerId, data) {
  const body = { ...data }
  if ('photo' in body) body.photo = await uploadIfNeeded(body.photo)
  return offerId ? apiPatch(`/businesses/${businessId}/offers/${offerId}`, body) : apiPost(`/businesses/${businessId}/offers`, body)
}
export const deleteOffer = (businessId, offerId) => apiDelete(`/businesses/${businessId}/offers/${offerId}`)

/* ---------- Discussions ---------- */

const q = (customerId) => (customerId ? `?customerId=${customerId}` : '')

export const loadInbox = async () =>
  (await apiGet('/businesses/inbox')).map((c) => ({ ...c, business: toBusiness(c.business), last: toBusinessMessage(c.last) }))
export const loadConversations = async (businessId) =>
  (await apiGet(`/businesses/${businessId}/conversations`)).map((c) => ({ ...c, customer: withPerson(c.customer), last: toBusinessMessage(c.last) }))
export const loadThread = async (businessId, customerId) => (await apiGet(`/businesses/${businessId}/messages${q(customerId)}`)).map(toBusinessMessage)
export const sendText = async (businessId, text, customerId) => toBusinessMessage(await apiPost(`/businesses/${businessId}/messages`, { text, customerId }))
export const sendMenu = async (businessId, customerId, menu) => toBusinessMessage(await apiPost(`/businesses/${businessId}/menus`, { customerId, ...menu }))
export const sendOrder = async (businessId, menuId, items, note) => toBusinessMessage(await apiPost(`/businesses/${businessId}/menus/${menuId}/order`, { items, note }))
export const answerOrder = async (businessId, messageId, status) => toBusinessMessage(await apiPatch(`/businesses/${businessId}/orders/${messageId}`, { status }))

export async function markRead(businessId, customerId) {
  await apiPut(`/businesses/${businessId}/read${q(customerId)}`)
  refreshBusinessUnread().catch(() => {})
}

/* ---------- Non-lus (pastille de l’onglet Découvrir) ---------- */

let unread = { customer: 0, business: 0 }
const listeners = new Set()
const setUnread = (next) => {
  unread = next
  listeners.forEach((l) => l())
}

export function useBusinessUnread() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => unread.customer + unread.business,
  )
}

export async function refreshBusinessUnread() {
  setUnread(await apiGet('/businesses/unread'))
}

/** Un nouveau message d’une page (ou d’un client) : le compteur est relu. Renvoie le désabonnement. */
export function watchBusinessUnread() {
  return onRealtime('business_message', () => refreshBusinessUnread().catch(() => {}))
}
