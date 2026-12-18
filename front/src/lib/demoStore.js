import { useSyncExternalStore } from 'react'
import { PEOPLE, SCENES } from './people'
import { clearMedia, deleteMedia, putMedia } from './mediaDb'

/*
 * Données de l'application connectée, en attendant l'API.
 * Tout est stocké dans le navigateur (localStorage) : publications, commentaires,
 * réactions, stories, enregistrements, abonnements. Rien n'est envoyé à un serveur.
 * Quand l'API NestJS sera prête, ces actions seront remplacées par des appels HTTP
 * (POST /posts, PATCH /posts/:id, DELETE /posts/:id, POST /posts/:id/reactions, etc.).
 */

const STORAGE_KEY = 'kiff-demo-v1'
const DAY = 24 * 60 * 60 * 1000

/** Clé (dans PEOPLE) de l'utilisateur connecté en démo. */
export const ME_KEY = 'zawadi'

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

const uid = (prefix) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

function seed() {
  const now = Date.now()
  const min = 60 * 1000
  const comment = (author, text, ago) => ({ id: uid('c'), author, text, createdAt: now - ago, editedAt: null })
  return {
    posts: [
      {
        id: 'demo-post-1',
        author: 'yohannes',
        createdAt: now - 12 * min,
        text: 'Road trip entre amis, du Cap au Sahara 🌍',
        photos: [SCENES.friends, SCENES.capeTown, SCENES.savanna],
        reactions: { love: 842, fire: 301, wow: 105 },
        myReaction: null,
        comments: [
          comment('aminata', 'Les photos sont magnifiques 😍', 9 * min),
          comment('serge', 'Vous repartez quand ? Je viens la prochaine fois !', 5 * min),
        ],
        saved: false,
        editedAt: null,
      },
      {
        id: 'demo-post-2',
        author: 'amara',
        createdAt: now - 65 * min,
        text: 'Shooting du jour à Lagos 📸 Qui vient au prochain ?',
        photos: [SCENES.photographer],
        reactions: { love: 210, clap: 102 },
        myReaction: null,
        comments: [comment('kwame', 'Moi ! Préviens-moi 🙌', 40 * min)],
        saved: false,
        editedAt: null,
      },
      {
        id: 'demo-post-3',
        author: 'kwame',
        createdAt: now - 20 * 60 * min,
        text: 'Le concert d’hier soir était incroyable 🔥 #musique',
        photos: [SCENES.concert],
        reactions: { fire: 3120, love: 1270, haha: 200 },
        myReaction: null,
        comments: [
          comment('awa', 'Quelle ambiance !!', 19 * 60 * min),
          comment('didier', 'On remet ça vendredi ?', 18 * 60 * min),
        ],
        saved: false,
        editedAt: null,
      },
    ],
    stories: [
      { id: 's-aminata', author: 'aminata', photo: SCENES.city, createdAt: now - 2 * 60 * min },
      { id: 's-kwame', author: 'kwame', photo: SCENES.concert, createdAt: now - 3 * 60 * min },
      { id: 's-grace', author: 'grace', photo: SCENES.savanna, createdAt: now - 4 * 60 * min },
      { id: 's-moussa', author: 'moussa', photo: SCENES.sahara, createdAt: now - 6 * 60 * min },
      { id: 's-serge', author: 'serge', photo: SCENES.crew, createdAt: now - 8 * 60 * min },
      { id: 's-awa', author: 'awa', photo: SCENES.capeTown, createdAt: now - 10 * 60 * min },
    ],
    seenStories: [],
    // Amis : liens confirmés, demandes reçues, demandes envoyées.
    friends: ['aminata', 'kwame', 'amara', 'yohannes', 'grace', 'moussa'],
    requests: [
      { from: 'serge', createdAt: now - 3 * 60 * min },
      { from: 'thandiwe', createdAt: now - 26 * 60 * min },
    ],
    sentRequests: [],
    // Loops : vidéos courtes (les vidéos importées sont dans IndexedDB, voir mediaDb.js).
    loops: [
      { id: 'loop-1', author: 'kwame', kind: 'image', src: SCENES.concert, caption: 'Quelle soirée 🔥 #concert #loop', sound: 'Son original · Kwame', createdAt: now - 2 * 60 * min, likes: 12800, liked: false, saved: false, views: 98000 },
      { id: 'loop-2', author: 'grace', kind: 'image', src: SCENES.savanna, caption: 'Coucher de soleil sur la savane 🌅', sound: 'Ambiance · Kigali', createdAt: now - 5 * 60 * min, likes: 5400, liked: false, saved: false, views: 41000 },
      { id: 'loop-3', author: 'amara', kind: 'image', src: SCENES.photographer, caption: 'Les coulisses du shooting 📸 #lagos', sound: 'Afrobeat mix', createdAt: now - 9 * 60 * min, likes: 3200, liked: false, saved: false, views: 22000 },
      { id: 'loop-4', author: 'moussa', kind: 'image', src: SCENES.sahara, caption: 'Le désert au lever du jour 🐪', sound: 'Son original · Moussa', createdAt: now - 26 * 60 * min, likes: 8900, liked: false, saved: false, views: 76000 },
    ],
    // Événements : startsAt en millisecondes.
    events: [
      { id: 'ev-1', author: 'kwame', title: 'Concert du vendredi', startsAt: now + 3 * DAY + 20 * 60 * min, place: 'Accra, Ghana', description: 'Live afrobeat avec les artistes de la ville. Entrée libre avant 21 h.', cover: SCENES.concert, going: 47, interested: 120, myRsvp: null },
      { id: 'ev-2', author: 'amara', title: 'Balade photo à Lagos', startsAt: now + 6 * DAY + 9 * 60 * min, place: 'Lagos, Nigeria', description: 'On se retrouve pour une balade photo dans le centre. Tous niveaux, venez avec votre téléphone !', cover: SCENES.photographer, going: 18, interested: 54, myRsvp: null },
      { id: 'ev-3', author: 'moussa', title: 'Nuit sous les étoiles', startsAt: now + 15 * DAY + 18 * 60 * min, place: 'Désert de l’Adrar, Mauritanie', description: 'Week-end en bivouac : thé, musique et ciel étoilé.', cover: SCENES.sahara, going: 12, interested: 89, myRsvp: null },
      { id: 'ev-4', author: 'grace', title: 'Pique-nique entre amis', startsAt: now - 4 * DAY, place: 'Kigali, Rwanda', description: 'Merci à tous d’être venus 💛', cover: SCENES.crew, going: 34, interested: 20, myRsvp: 'going' },
    ],
    // Photos ajoutées directement à l'album (hors publications).
    album: [],
    // Profil de l'utilisateur connecté (modifiable depuis /profil).
    profile: defaultProfile(),
  }
}

function defaultProfile() {
  const p = PEOPLE[ME_KEY]
  const [firstName, ...rest] = p.name.split(' ')
  return {
    firstName,
    lastName: rest.join(' '),
    handle: p.handle,
    photo: p.photo,
    cover: SCENES.savanna,
    bio: '',
    city: p.city,
    country: p.country,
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
    // Qui peut voir les infos sensibles : public | friends | me.
    visibility: { birthDate: 'friends', gender: 'friends', relationship: 'friends', hometown: 'public' },
  }
}

function load() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw) {
      // Données d'une version précédente : les sections ajoutées depuis reprennent les valeurs de démo.
      const saved = { ...seed(), ...JSON.parse(raw) }
      // Les stories de démonstration des autres membres sont « rafraîchies » pour ne jamais expirer.
      const now = Date.now()
      saved.stories = saved.stories.map((s, i) =>
        s.author !== ME_KEY && now - s.createdAt > DAY - 60 * 60 * 1000 ? { ...s, createdAt: now - (i + 1) * 60 * 60 * 1000 } : s,
      )
      return saved
    }
  } catch {
    // Données illisibles : on repart des données de démonstration.
  }
  return seed()
}

let state = load()
const listeners = new Set()

/** Erreur levée quand le navigateur n'a plus de place (photos trop lourdes). */
export class StorageFullError extends Error {
  constructor() {
    super('Espace de stockage du navigateur plein. Supprimez des photos ou réinitialisez la démo.')
  }
}

function commit(next) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    throw new StorageFullError()
  }
  state = next
  listeners.forEach((l) => l())
}

const updatePost = (id, fn) => commit({ ...state, posts: state.posts.map((p) => (p.id === id ? fn(p) : p)) })

function subscribe(listener) {
  listeners.add(listener)
  // Synchronise les onglets ouverts en même temps.
  const onStorage = (e) => {
    if (e.key === STORAGE_KEY) {
      state = load()
      listener()
    }
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

/** Lecture réactive d'une partie de l'état : useDemo((s) => s.posts). */
export function useDemo(selector) {
  return useSyncExternalStore(subscribe, () => selector(state))
}

/* Mon profil vu comme une « personne » (même forme que PEOPLE), recalculé seulement s'il change. */
let meCache = { profile: null, person: null }
function mePerson() {
  const p = state.profile
  if (meCache.profile !== p) {
    meCache = {
      profile: p,
      person: { ...PEOPLE[ME_KEY], name: `${p.firstName} ${p.lastName}`.trim(), first: p.firstName, handle: p.handle, photo: p.photo, city: p.city, country: p.country },
    }
  }
  return meCache.person
}

export function person(key) {
  if (key === ME_KEY) return mePerson()
  return PEOPLE[key] ?? mePerson()
}

/* ---------- Profil ---------- */

export const HANDLE_RE = /^[a-z0-9._]{3,30}$/

/** Nom d'utilisateur déjà pris par un autre membre (démo : les personnes connues). */
export function handleTaken(handle) {
  return Object.entries(PEOPLE).some(([k, p]) => k !== ME_KEY && p.handle === handle)
}

export function updateProfile(patch) {
  commit({ ...state, profile: { ...state.profile, ...patch } })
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

export function createPost({ text, photos }) {
  const post = {
    id: uid('post'),
    author: ME_KEY,
    createdAt: Date.now(),
    text: text.trim(),
    photos,
    reactions: {},
    myReaction: null,
    comments: [],
    saved: false,
    editedAt: null,
  }
  commit({ ...state, posts: [post, ...state.posts] })
  return post
}

export function editPost(id, { text, photos }) {
  updatePost(id, (p) => ({ ...p, text: text.trim(), photos, editedAt: Date.now() }))
}

export function deletePost(id) {
  commit({ ...state, posts: state.posts.filter((p) => p.id !== id) })
}

export function toggleSave(id) {
  updatePost(id, (p) => ({ ...p, saved: !p.saved }))
}

/** Pose, change ou retire (même réaction) la réaction de l'utilisateur. */
export function react(id, type) {
  updatePost(id, (p) => {
    const reactions = { ...p.reactions }
    if (p.myReaction) reactions[p.myReaction] = Math.max(0, (reactions[p.myReaction] ?? 1) - 1)
    const next = p.myReaction === type ? null : type
    if (next) reactions[next] = (reactions[next] ?? 0) + 1
    return { ...p, reactions, myReaction: next }
  })
}

/* ---------- Commentaires ---------- */

export function addComment(postId, text) {
  const c = { id: uid('c'), author: ME_KEY, text: text.trim(), createdAt: Date.now(), editedAt: null }
  updatePost(postId, (p) => ({ ...p, comments: [...p.comments, c] }))
}

export function editComment(postId, commentId, text) {
  updatePost(postId, (p) => ({
    ...p,
    comments: p.comments.map((c) => (c.id === commentId ? { ...c, text: text.trim(), editedAt: Date.now() } : c)),
  }))
}

export function deleteComment(postId, commentId) {
  updatePost(postId, (p) => ({ ...p, comments: p.comments.filter((c) => c.id !== commentId) }))
}

/* ---------- Stories (visibles 24 h) ---------- */

export function activeStories(stories, now = Date.now()) {
  const limit = now - DAY
  return stories.filter((s) => s.createdAt > limit)
}

export function addStory(photo) {
  const story = { id: uid('story'), author: ME_KEY, photo, createdAt: Date.now() }
  commit({ ...state, stories: [...state.stories, story] })
}

export function deleteStory(id) {
  commit({ ...state, stories: state.stories.filter((s) => s.id !== id) })
}

export function markStorySeen(id) {
  if (state.seenStories.includes(id)) return
  commit({ ...state, seenStories: [...state.seenStories, id] })
}

/* ---------- Amis ---------- */

/** Personnes proposées : ni amies, ni en demande (reçue ou envoyée), ni moi. */
export function suggestionsFrom(s) {
  const taken = new Set([ME_KEY, ...s.friends, ...s.requests.map((r) => r.from), ...s.sentRequests])
  return Object.keys(PEOPLE).filter((k) => !taken.has(k))
}

export function acceptRequest(key) {
  commit({ ...state, friends: [...state.friends, key], requests: state.requests.filter((r) => r.from !== key) })
}

export function declineRequest(key) {
  commit({ ...state, requests: state.requests.filter((r) => r.from !== key) })
}

export function sendRequest(key) {
  if (state.sentRequests.includes(key)) return
  commit({ ...state, sentRequests: [...state.sentRequests, key] })
}

export function cancelRequest(key) {
  commit({ ...state, sentRequests: state.sentRequests.filter((k) => k !== key) })
}

export function removeFriend(key) {
  commit({ ...state, friends: state.friends.filter((k) => k !== key) })
}

/* ---------- Loops ---------- */

export const MAX_VIDEO_SIZE = 60 * 1024 * 1024
export const MAX_CAPTION_LENGTH = 300

const updateLoop = (id, fn) => commit({ ...state, loops: state.loops.map((l) => (l.id === id ? fn(l) : l)) })

/** Publie un loop : vidéo (fichier stocké dans IndexedDB) ou photo (data URL). */
export async function createLoop({ file, image, caption }) {
  const id = uid('loop')
  const base = { id, author: ME_KEY, caption: caption.trim(), sound: `Son original · ${person(ME_KEY).first}`, createdAt: Date.now(), likes: 0, liked: false, saved: false, views: 0 }
  if (file) {
    await putMedia(id, file)
    commit({ ...state, loops: [{ ...base, kind: 'video', mediaId: id }, ...state.loops] })
  } else {
    commit({ ...state, loops: [{ ...base, kind: 'image', src: image }, ...state.loops] })
  }
}

export function editLoop(id, caption) {
  updateLoop(id, (l) => ({ ...l, caption: caption.trim() }))
}

export function deleteLoop(id) {
  const loop = state.loops.find((l) => l.id === id)
  commit({ ...state, loops: state.loops.filter((l) => l.id !== id) })
  if (loop?.mediaId) deleteMedia(loop.mediaId)
}

export function toggleLoopLike(id) {
  updateLoop(id, (l) => ({ ...l, liked: !l.liked, likes: l.likes + (l.liked ? -1 : 1) }))
}

export function toggleLoopSave(id) {
  updateLoop(id, (l) => ({ ...l, saved: !l.saved }))
}

/* ---------- Événements ---------- */

const updateEvent = (id, fn) => commit({ ...state, events: state.events.map((e) => (e.id === id ? fn(e) : e)) })

export function createEvent(data) {
  const ev = { id: uid('ev'), author: ME_KEY, going: 1, interested: 0, myRsvp: 'going', ...data }
  commit({ ...state, events: [...state.events, ev] })
  return ev
}

export function editEvent(id, data) {
  updateEvent(id, (e) => ({ ...e, ...data }))
}

export function deleteEvent(id) {
  commit({ ...state, events: state.events.filter((e) => e.id !== id) })
}

/** Réponse à une invitation : « going » | « interested » ; la même réponse l'annule. */
export function rsvp(id, answer) {
  updateEvent(id, (e) => {
    const next = { ...e }
    if (e.myRsvp) next[e.myRsvp] = Math.max(0, next[e.myRsvp] - 1)
    next.myRsvp = e.myRsvp === answer ? null : answer
    if (next.myRsvp) next[next.myRsvp] += 1
    return next
  })
}

/* ---------- Album photo ---------- */

export function addAlbumPhotos(srcs) {
  const items = srcs.map((src) => ({ id: uid('ph'), src, createdAt: Date.now() }))
  commit({ ...state, album: [...items, ...state.album] })
}

export function deleteAlbumPhoto(id) {
  commit({ ...state, album: state.album.filter((p) => p.id !== id) })
}

/** Remet les données de démonstration d'origine (et efface les vidéos importées). */
export function resetDemo() {
  commit(seed())
  clearMedia()
}
