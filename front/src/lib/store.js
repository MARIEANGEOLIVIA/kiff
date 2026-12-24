import { useSyncExternalStore } from 'react'
import { apiDelete, apiGet, apiPatch, apiPost, apiPut, apiUpload } from './api'
import { toast } from './toast'

/*
 * Données de l'application connectée, servies par l'API NestJS (base Neon, fichiers sur Cloudinary).
 * Les composants lisent l'état avec useDemo(selector) et appellent les actions ci-dessous :
 * même interface que l'ancien mode démo, mais chaque action passe par l'API.
 * Les actions rapides (réagir, enregistrer, amis…) sont optimistes : l'écran change tout de suite,
 * et en cas d'erreur un message s'affiche et les données sont rechargées.
 */

export const REACTIONS = [
  { type: 'love', emoji: '❤️', label: 'J’adore' },
  { type: 'fire', emoji: '🔥', label: 'Trop fort' },
  { type: 'haha', emoji: '😂', label: 'Drôle' },
  { type: 'wow', emoji: '😮', label: 'Waouh' },
  { type: 'sad', emoji: '😢', label: 'Triste' },
  { type: 'clap', emoji: '👏', label: 'Bravo' },
]

export const MAX_POST_LENGTH = 2000
export const MAX_COMMENT_LENGTH = 500
export const MAX_PHOTOS = 4
export const MAX_VIDEO_SIZE = 60 * 1024 * 1024
export const MAX_CAPTION_LENGTH = 300
export const HANDLE_RE = /^[a-z0-9._]{3,30}$/

const DAY = 24 * 60 * 60 * 1000
export const DEFAULT_AVATAR = '/images/avatar-default.svg'

/**
 * Identifiant de l'utilisateur connecté (liaison ES « vivante » : sa valeur change après le chargement,
 * et les composants qui comparent `post.author === ME_KEY` voient la nouvelle valeur).
 */
export let ME_KEY = '__me__'

const EMPTY_PROFILE = {
  firstName: '',
  lastName: '',
  handle: '',
  photo: null,
  cover: null,
  bio: '',
  city: '',
  country: '',
  hometown: '',
  birthDate: '',
  gender: '',
  pronouns: '',
  relationship: '',
  jobTitle: '',
  work: '',
  school: '',
  website: '',
  languages: [],
  interests: [],
  visibility: { birthDate: 'friends', gender: 'friends', relationship: 'friends', hometown: 'public' },
}

const initialState = () => ({
  status: 'idle', // idle | loading | ready | error
  people: {},
  profile: EMPTY_PROFILE,
  posts: [],
  stories: [],
  seenStories: [],
  friends: [],
  requests: [],
  sentRequests: [],
  suggestions: [],
  loops: [],
  savedLoops: null, // chargés à l'ouverture de l'onglet « Enregistrés »
  member: null, // profil d'un autre membre : { key, profile, posts, loops }
  events: [],
  album: [],
})

let state = initialState()
const listeners = new Set()

function set(patch) {
  state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) }
  listeners.forEach((l) => l())
}

function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Lecture réactive d'une partie de l'état : useDemo((s) => s.posts). */
export function useDemo(selector) {
  return useSyncExternalStore(subscribe, () => selector(state))
}
export const useStore = useDemo

/* ---------- Normalisation des réponses de l'API ---------- */

const ms = (date) => (date ? new Date(date).getTime() : null)

/** Retient un membre (forme « person » utilisée partout) et renvoie son id. */
function remember(people, p) {
  if (!p) return null
  people[p.id] = { id: p.id, name: p.name, first: p.first, handle: p.handle, photo: p.photo || DEFAULT_AVATAR, city: p.city, country: p.country }
  return p.id
}

/** « En réponse à » d'un commentaire : { id (null si l'original est supprimé), author } ou null. */
const toReplyTo = (people, r) => (r ? { id: r.id, author: remember(people, r.author) } : null)
const toComment = (people, c) => ({
  id: c.id,
  author: remember(people, c.author),
  text: c.text,
  replyTo: toReplyTo(people, c.replyTo),
  createdAt: ms(c.createdAt),
  editedAt: ms(c.editedAt),
})

const toPost = (people, p) => ({
  id: p.id,
  author: remember(people, p.author),
  createdAt: ms(p.createdAt),
  editedAt: ms(p.editedAt),
  text: p.text,
  photos: p.photos,
  // Musique : { source, title, artist, url, cover } ou null.
  music: p.music ?? null,
  reactions: p.reactions,
  myReaction: p.myReaction,
  saved: p.saved,
  comments: p.comments.map((c) => toComment(people, c)),
  // Amis identifiés « avec … » (clés de personnes).
  tags: (p.tags ?? []).map((t) => remember(people, t)),
  // Republication : { id, author, text (texte de l'original) } ; text de la publication = mes propres mots.
  repostOf: p.repostOf ? { ...toRepost(people, p.repostOf), text: p.repostOf.text ?? '' } : null,
  canRepost: Boolean(p.canRepost),
  canShare: Boolean(p.canShare),
})

// Republication : repostOf = { id, author (clé) } de l'original ; canRepost : son auteur l'autorise.
// canShare : je peux l'envoyer à un ami en message (c'est le mien, ou son auteur l'autorise).
const toRepost = (people, r) => (r ? { id: r.id, author: remember(people, r.author) } : null)
const toLoop = (people, l) => ({ ...l, author: remember(people, l.author), createdAt: ms(l.createdAt), repostOf: toRepost(people, l.repostOf) })
const toStory = (people, s) => ({
  id: s.id,
  author: remember(people, s.author),
  photo: s.photo,
  createdAt: ms(s.createdAt),
  repostOf: toRepost(people, s.repostOf),
  canRepost: Boolean(s.canRepost),
  canShare: Boolean(s.canShare),
})
const toEvent = (people, e) => ({ ...e, author: remember(people, e.author), startsAt: ms(e.startsAt), createdAt: ms(e.createdAt) })
const toAlbum = (a) => ({ id: a.id, src: a.src, createdAt: ms(a.createdAt) })

/** Applique une réponse qui contient des membres : people est enrichi au passage. */
function withPeople(fn) {
  const people = { ...state.people }
  const patch = fn(people)
  set({ ...patch, people })
}

/* ---------- Chargement ---------- */

let loading = null

/** Charge tout ce que l'application affiche (au démarrage, après une erreur, après un blocage). */
export function loadAll() {
  if (state.status === 'idle' || state.status === 'error') set({ status: 'loading' })
  loading ??= Promise.all([
    apiGet('/users/me'),
    apiGet('/posts?limit=100'),
    apiGet('/stories'),
    apiGet('/friends'),
    apiGet('/friends/suggestions?limit=20'),
    apiGet('/loops?limit=50'),
    apiGet('/events'),
    apiGet('/album'),
  ])
    .then(([me, posts, stories, friends, suggestions, loops, events, album]) => {
      ME_KEY = me.id
      withPeople((people) => ({
        status: 'ready',
        profile: { ...EMPTY_PROFILE, ...me },
        posts: posts.items.map((p) => toPost(people, p)),
        stories: stories.map((s) => toStory(people, s)),
        seenStories: stories.filter((s) => s.seen).map((s) => s.id),
        friends: friends.friends.map((f) => remember(people, f)),
        requests: friends.requests.map((r) => ({ from: remember(people, r.from), createdAt: ms(r.createdAt) })),
        sentRequests: friends.sent.map((r) => remember(people, r.to)),
        suggestions: suggestions.map((p) => remember(people, p)),
        loops: loops.items.map((l) => toLoop(people, l)),
        events: events.map((e) => toEvent(people, e)),
        album: album.map(toAlbum),
      }))
    })
    .catch((err) => {
      set({ status: 'error' })
      throw err
    })
    .finally(() => {
      loading = null
    })
  return loading
}

/** Vide tout (déconnexion). */
export function clearStore() {
  ME_KEY = '__me__'
  meCache = { profile: null, person: null }
  state = initialState()
  listeners.forEach((l) => l())
}

/** Erreur d'une action optimiste : message, puis on recharge l'état réel. */
function failed(err) {
  toast(err?.message || 'Action impossible. Réessayez.', { tone: 'error' })
  loadAll().catch(() => {})
}

/* ---------- Membres ---------- */

let meCache = { profile: null, person: null }
function mePerson() {
  const p = state.profile
  if (meCache.profile !== p) {
    meCache = {
      profile: p,
      person: { id: ME_KEY, name: `${p.firstName} ${p.lastName}`.trim(), first: p.firstName, handle: p.handle, photo: p.photo || DEFAULT_AVATAR, city: p.city, country: p.country },
    }
  }
  return meCache.person
}

const UNKNOWN = { id: null, name: 'Membre Kiff', first: 'Membre', handle: '', photo: DEFAULT_AVATAR, city: '', country: '' }

export function person(key) {
  if (key === ME_KEY) return mePerson()
  return state.people[key] ?? UNKNOWN
}

/* ---------- Fichiers ---------- */

async function dataUrlToBlob(dataUrl) {
  return (await fetch(dataUrl)).blob()
}

/** Les images choisies sont des data URL (aperçu local) : on les envoie au stockage avant de publier. */
export async function uploadIfNeeded(src) {
  if (!src || !src.startsWith('data:')) return src
  const { url } = await apiUpload(await dataUrlToBlob(src), 'image')
  return url
}

const uploadAll = (srcs) => Promise.all(srcs.map(uploadIfNeeded))

/* ---------- Profil ---------- */

/** Le serveur vérifie l'unicité du nom d'utilisateur (erreur « déjà pris » à l'enregistrement). */
export function handleTaken() {
  return false
}

export async function updateProfile(patch) {
  const body = { ...patch }
  if ('photo' in body) body.photo = await uploadIfNeeded(body.photo)
  if ('cover' in body) body.cover = await uploadIfNeeded(body.cover)
  const me = await apiPatch('/users/me', body)
  set({ profile: { ...EMPTY_PROFILE, ...me } })
}

/** Étapes de complétion du profil (affichées sous forme de liste à cocher). */
export function profileChecklist(p) {
  return [
    { id: 'photo', label: 'Photo de profil', done: Boolean(p.photo) },
    { id: 'cover', label: 'Photo de couverture', done: Boolean(p.cover) },
    { id: 'bio', label: 'Bio', done: p.bio.trim().length > 0 },
    { id: 'location', label: 'Ville et pays', done: Boolean(p.city && p.country) },
    { id: 'birthDate', label: 'Date de naissance', done: Boolean(p.birthDate) },
    { id: 'work', label: 'Travail ou études', done: Boolean(p.work || p.school) },
    { id: 'interests', label: '3 centres d’intérêt', done: p.interests.length >= 3 },
    { id: 'languages', label: 'Langues parlées', done: p.languages.length > 0 },
  ]
}

/* ---------- Publications ---------- */

/** Une publication peut être dans le fil et/ou sur le profil d'un membre : on met à jour les deux listes. */
function mapPosts(s, fn) {
  return { posts: s.posts.map(fn), member: s.member && { ...s.member, posts: s.member.posts.map(fn) } }
}
const findPost = (id) => state.posts.find((p) => p.id === id) ?? state.member?.posts.find((p) => p.id === id)
const replacePost = (post) => withPeople((people) => mapPosts(state, (p) => (p.id === post.id ? toPost(people, post) : p)))
const updatePost = (id, fn) => set((s) => mapPosts(s, (p) => (p.id === id ? fn(p) : p)))

export async function createPost({ text, photos, tags = [], music = null }) {
  const post = await apiPost('/posts', { text: text.trim(), photos: await uploadAll(photos), tags, music })
  withPeople((people) => ({ posts: [toPost(people, post), ...state.posts] }))
  return post
}

/** Republie la publication d'un membre (s'il l'autorise) dans mon fil, avec mes propres mots. */
export async function repostPost(id, text = '') {
  const post = await apiPost(`/posts/${id}/repost`, { text: text.trim() })
  withPeople((people) => ({ posts: [toPost(people, post), ...state.posts] }))
  return post
}

export async function editPost(id, { text, photos, tags, music }) {
  replacePost(
    await apiPatch(`/posts/${id}`, { text: text.trim(), photos: await uploadAll(photos), ...(tags ? { tags } : {}), ...(music !== undefined ? { music } : {}) }),
  )
}

/** Retire son identification d'une publication d'un ami. */
export async function untagMe(postId) {
  replacePost(await apiDelete(`/posts/${postId}/tags/me`))
}

export async function deletePost(id) {
  set((s) => ({ posts: s.posts.filter((p) => p.id !== id) }))
  await apiDelete(`/posts/${id}`).catch(failed)
}

export async function toggleSave(id) {
  const post = findPost(id)
  if (!post) return
  updatePost(id, (p) => ({ ...p, saved: !p.saved }))
  await (post.saved ? apiDelete(`/posts/${id}/save`) : apiPut(`/posts/${id}/save`)).catch(failed)
}

/** Pose, change ou retire (même réaction) la réaction de l'utilisateur. */
export async function react(id, type) {
  const post = findPost(id)
  if (!post) return
  const next = post.myReaction === type ? null : type
  updatePost(id, (p) => {
    const reactions = { ...p.reactions }
    if (p.myReaction) reactions[p.myReaction] = Math.max(0, (reactions[p.myReaction] ?? 1) - 1)
    if (next) reactions[next] = (reactions[next] ?? 0) + 1
    return { ...p, reactions, myReaction: next }
  })
  try {
    const res = next ? await apiPut(`/posts/${id}/reaction`, { type: next }) : await apiDelete(`/posts/${id}/reaction`)
    updatePost(id, (p) => ({ ...p, reactions: res.reactions, myReaction: res.myReaction }))
  } catch (err) {
    failed(err)
  }
}

/* ---------- Commentaires ---------- */

/** `replyToId` : commentaire auquel on répond (même publication). */
export async function addComment(postId, text, replyToId = null) {
  try {
    const c = await apiPost(`/posts/${postId}/comments`, { text: text.trim(), replyToId })
    withPeople((people) => mapPosts(state, (p) => (p.id === postId ? { ...p, comments: [...p.comments, toComment(people, c)] } : p)))
  } catch (err) {
    failed(err)
  }
}

export async function editComment(postId, commentId, text) {
  updatePost(postId, (p) => ({ ...p, comments: p.comments.map((c) => (c.id === commentId ? { ...c, text: text.trim(), editedAt: Date.now() } : c)) }))
  await apiPatch(`/posts/${postId}/comments/${commentId}`, { text: text.trim() }).catch(failed)
}

export async function deleteComment(postId, commentId) {
  updatePost(postId, (p) => ({ ...p, comments: p.comments.filter((c) => c.id !== commentId) }))
  await apiDelete(`/posts/${postId}/comments/${commentId}`).catch(failed)
}

/* ---------- Stories (visibles 24 h) ---------- */

export function activeStories(stories, now = Date.now()) {
  const limit = now - DAY
  return stories.filter((s) => s.createdAt > limit)
}

export async function addStory(photo) {
  const s = await apiPost('/stories', { photo: await uploadIfNeeded(photo) })
  withPeople((people) => ({ stories: [...state.stories, toStory(people, s)] }))
}

/** Republie la story d'un ami (s'il l'autorise) dans mes stories. */
export async function repostStory(id) {
  const s = await apiPost(`/stories/${id}/repost`)
  withPeople((people) => ({ stories: [...state.stories, toStory(people, s)] }))
}

export async function deleteStory(id) {
  set((s) => ({ stories: s.stories.filter((x) => x.id !== id) }))
  await apiDelete(`/stories/${id}`).catch(failed)
}

export function markStorySeen(id) {
  if (state.seenStories.includes(id)) return
  set((s) => ({ seenStories: [...s.seenStories, id] }))
  apiPut(`/stories/${id}/view`).catch(() => {})
}

/* ---------- Amis ---------- */

/** Personnes proposées : ni amies, ni en demande (reçue ou envoyée), ni moi. */
export function suggestionsFrom(s) {
  const taken = new Set([ME_KEY, ...s.friends, ...s.requests.map((r) => r.from), ...s.sentRequests])
  return state.suggestions.filter((k) => !taken.has(k))
}

export async function acceptRequest(key) {
  set((s) => ({ friends: [...s.friends, key], requests: s.requests.filter((r) => r.from !== key) }))
  try {
    await apiPost(`/friends/requests/${key}/accept`)
    // Ses stories deviennent visibles.
    loadAll().catch(() => {})
  } catch (err) {
    failed(err)
  }
}

export async function declineRequest(key) {
  set((s) => ({ requests: s.requests.filter((r) => r.from !== key) }))
  await apiPost(`/friends/requests/${key}/decline`).catch(failed)
}

export async function sendRequest(key) {
  if (state.sentRequests.includes(key)) return
  set((s) => ({ sentRequests: [...s.sentRequests, key] }))
  try {
    const res = await apiPost('/friends/requests', { userId: key })
    // Demande croisée : acceptée directement.
    if (res?.status === 'accepted') loadAll().catch(() => {})
  } catch (err) {
    failed(err)
  }
}

export async function cancelRequest(key) {
  set((s) => ({ sentRequests: s.sentRequests.filter((k) => k !== key) }))
  await apiDelete(`/friends/requests/${key}`).catch(failed)
}

export async function removeFriend(key) {
  set((s) => ({ friends: s.friends.filter((k) => k !== key) }))
  await apiDelete(`/friends/${key}`).catch(failed)
}

/* ---------- Loops ---------- */

/** Un loop peut être dans le fil, les enregistrés et/ou le profil d'un membre. */
function mapLoops(s, fn) {
  return {
    loops: s.loops.map(fn),
    savedLoops: s.savedLoops && s.savedLoops.map(fn),
    member: s.member && { ...s.member, loops: s.member.loops.map(fn) },
  }
}
const findLoop = (id) => state.loops.find((l) => l.id === id) ?? state.savedLoops?.find((l) => l.id === id) ?? state.member?.loops.find((l) => l.id === id)
const updateLoop = (id, fn) => set((s) => mapLoops(s, (l) => (l.id === id ? fn(l) : l)))

/** Publie un loop : vidéo (fichier envoyé au stockage) ou photo (data URL). */
/** `edit` : retouches d'une vidéo (coupe, vitesse, filtre…), appliquées par le serveur à la publication. */
/** `overlayImage` : calque des stickers (data URL), importé puis incrusté dans la vidéo ; `music` : corps toMusicBody(). */
export async function createLoop({ file, image, caption, edit, overlayImage = null, music = null }) {
  const kind = file ? 'video' : 'image'
  const overlay = file && overlayImage ? await uploadIfNeeded(overlayImage) : undefined
  const src = file ? (await apiUpload(file, 'video')).url : await uploadIfNeeded(image)
  const fullEdit = file && (edit || overlay) ? { ...edit, ...(overlay ? { overlay } : {}) } : null
  const loop = await apiPost('/loops', { kind, src, caption: caption.trim(), ...(fullEdit ? { edit: fullEdit } : {}), ...(music ? { music } : {}) })
  withPeople((people) => ({ loops: [toLoop(people, loop), ...state.loops] }))
}

/** Republie le loop d'un membre (s'il l'autorise) dans mes loops, avec ma légende. */
export async function repostLoop(id, caption = '') {
  const loop = await apiPost(`/loops/${id}/repost`, { caption: caption.trim() })
  withPeople((people) => ({ loops: [toLoop(people, loop), ...state.loops] }))
  return loop
}

export async function editLoop(id, caption) {
  const loop = await apiPatch(`/loops/${id}`, { caption: caption.trim() })
  withPeople((people) => mapLoops(state, (l) => (l.id === id ? toLoop(people, loop) : l)))
}

export async function deleteLoop(id) {
  set((s) => ({ loops: s.loops.filter((l) => l.id !== id), savedLoops: s.savedLoops && s.savedLoops.filter((l) => l.id !== id) }))
  await apiDelete(`/loops/${id}`).catch(failed)
}

export async function toggleLoopLike(id) {
  const loop = findLoop(id)
  if (!loop) return
  updateLoop(id, (l) => ({ ...l, liked: !l.liked, likes: l.likes + (l.liked ? -1 : 1) }))
  try {
    const res = loop.liked ? await apiDelete(`/loops/${id}/like`) : await apiPut(`/loops/${id}/like`)
    updateLoop(id, (l) => ({ ...l, ...res }))
  } catch (err) {
    failed(err)
  }
}

export async function toggleLoopSave(id) {
  const loop = findLoop(id)
  if (!loop) return
  updateLoop(id, (l) => ({ ...l, saved: !l.saved }))
  // Nouvel enregistrement : il apparaît en tête de l'onglet « Enregistrés » (s'il est déjà chargé).
  if (!loop.saved && state.savedLoops && !state.savedLoops.some((l) => l.id === id)) {
    set((s) => ({ savedLoops: [{ ...loop, saved: true }, ...s.savedLoops] }))
  }
  await (loop.saved ? apiDelete(`/loops/${id}/save`) : apiPut(`/loops/${id}/save`)).catch(failed)
}

/** Loops enregistrés par l'utilisateur (onglet « Enregistrés »). */
export async function loadSavedLoops() {
  const res = await apiGet('/loops?view=saved&limit=50')
  withPeople((people) => ({ savedLoops: res.items.map((l) => toLoop(people, l)) }))
}

/* Messages sous un loop : chargés à l'ouverture du panneau, gardés dans le composant. */
export async function fetchLoopComments(id) {
  const list = await apiGet(`/loops/${id}/comments`)
  const people = { ...state.people }
  const comments = list.map((c) => ({ id: c.id, author: remember(people, c.author), text: c.text, replyTo: toReplyTo(people, c.replyTo), createdAt: ms(c.createdAt) }))
  set({ people })
  return comments
}

export async function addLoopComment(id, text, replyToId = null) {
  const c = await apiPost(`/loops/${id}/comments`, { text: text.trim(), replyToId })
  const people = { ...state.people }
  const comment = { id: c.id, author: remember(people, c.author), text: c.text, replyTo: toReplyTo(people, c.replyTo), createdAt: ms(c.createdAt) }
  set({ people })
  updateLoop(id, (l) => ({ ...l, comments: (l.comments ?? 0) + 1 }))
  return comment
}

export async function deleteLoopComment(id, commentId) {
  await apiDelete(`/loops/${id}/comments/${commentId}`)
  updateLoop(id, (l) => ({ ...l, comments: Math.max(0, (l.comments ?? 1) - 1) }))
}

/** Compte une vue (une fois par loop et par visite). */
const viewed = new Set()
export function markLoopViewed(id) {
  if (viewed.has(id)) return
  viewed.add(id)
  apiPost(`/loops/${id}/view`).catch(() => {})
}

/* ---------- Profil d'un autre membre ---------- */

/**
 * Charge le profil public d'un membre (par @handle ou id) avec ses publications et ses loops.
 * Le serveur ne renvoie que les informations que ce membre autorise à voir.
 */
export async function loadMember(handle) {
  const profile = await apiGet(`/users/${encodeURIComponent(handle)}`)
  const [posts, loops] = await Promise.all([
    apiGet(`/posts?view=user&userId=${profile.id}&limit=50`),
    apiGet(`/loops?view=user&userId=${profile.id}&limit=50`),
  ])
  withPeople((people) => {
    remember(people, profile)
    return {
      member: {
        key: profile.id,
        profile,
        posts: posts.items.map((p) => toPost(people, p)),
        loops: loops.items.map((l) => toLoop(people, l)),
      },
    }
  })
  return profile
}

/* ---------- Événements ---------- */

const replaceEvent = (ev) => withPeople((people) => ({ events: state.events.map((e) => (e.id === ev.id ? toEvent(people, ev) : e)) }))

export async function createEvent(data) {
  const ev = await apiPost('/events', { ...data, cover: (await uploadIfNeeded(data.cover)) || null })
  withPeople((people) => ({ events: [...state.events, toEvent(people, ev)] }))
  return ev
}

export async function editEvent(id, data) {
  const body = { ...data }
  if ('cover' in body) body.cover = (await uploadIfNeeded(body.cover)) || null
  replaceEvent(await apiPatch(`/events/${id}`, body))
}

export async function deleteEvent(id) {
  set((s) => ({ events: s.events.filter((e) => e.id !== id) }))
  await apiDelete(`/events/${id}`).catch(failed)
}

/** Réponse à une invitation : « going » | « interested » ; la même réponse l'annule. */
export async function rsvp(id, answer) {
  const ev = state.events.find((e) => e.id === id)
  if (!ev) return
  const cancel = ev.myRsvp === answer
  set((s) => ({
    events: s.events.map((e) => {
      if (e.id !== id) return e
      const next = { ...e }
      if (e.myRsvp) next[e.myRsvp] = Math.max(0, next[e.myRsvp] - 1)
      next.myRsvp = cancel ? null : answer
      if (next.myRsvp) next[next.myRsvp] += 1
      return next
    }),
  }))
  try {
    replaceEvent(cancel ? await apiDelete(`/events/${id}/rsvp`) : await apiPut(`/events/${id}/rsvp`, { status: answer }))
  } catch (err) {
    failed(err)
  }
}

/* ---------- Album photo ---------- */

export async function addAlbumPhotos(srcs) {
  const items = await apiPost('/album', { srcs: await uploadAll(srcs) })
  set((s) => ({ album: [...items.map(toAlbum), ...s.album] }))
}

export async function deleteAlbumPhoto(id) {
  set((s) => ({ album: s.album.filter((p) => p.id !== id) }))
  await apiDelete(`/album/${id}`).catch(failed)
}
