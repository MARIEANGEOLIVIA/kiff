import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowLeft, Ban, Check, CheckCheck, Copy, CornerUpLeft, ImagePlus, Pencil, Phone, PhoneIncoming, PhoneMissed, PhoneOff, PhoneOutgoing, Send,
  Info, Sticker as StickerIcon, Trash2, Users, Video, X,
} from 'lucide-react'
import PageHeader, { Empty } from '../components/app/PageHeader'
import Avatar from '../components/ui/Avatar'
import ProfileLink from '../components/ui/ProfileLink'
import KiffLoader from '../components/ui/KiffLoader'
import Lightbox from '../components/ui/Lightbox'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import { useCall } from '../lib/callContext'
import { MAX_MESSAGE_LENGTH, deleteMessage, editMessage, loadConversations, loadThread, sendMessage, setOpenThread, useMessages } from '../lib/messages'
import {
  deleteGroupMessage, editGroupMessage, loadGroup, loadGroupThread, loadGroups, sendGroupMessage, setOpenGroup, useGroups,
} from '../lib/groups'
import GroupInfo, { GroupAvatar } from '../components/messages/GroupInfo'
import MessageActions from '../components/messages/MessageActions'
import { ME_KEY, person, uploadIfNeeded, useDemo } from '../lib/store'
import { ACCEPTED_IMAGES, compressImage } from '../lib/images'
import { apiUpload } from '../lib/api'
import { canRecordVoice, useVoiceRecorder } from '../lib/voice'
import { MicButton, RecordingBar, VoicePlayer } from '../components/messages/VoiceNote'
import { CustomSticker, Sticker, StickerPicker } from '../components/messages/Stickers'
import SharedCard from '../components/messages/SharedCard'
import { isVideoSticker, saveReceivedSticker, stickerById } from '../lib/stickers'
import { timeAgo } from '../lib/format'
import { toast, useNow } from '../lib/toast'

/*
 * Messagerie : /messages liste les conversations, /messages/:userId affiche le fil avec un ami.
 * Messages texte et photo, accusés de lecture, appels audio et vidéo (bouton en haut du fil).
 */

const timeFmt = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' })
const dayFmt = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })

function dayLabel(ts) {
  const d = new Date(ts)
  const today = new Date()
  const yesterday = new Date(Date.now() - 86_400_000)
  if (d.toDateString() === today.toDateString()) return 'Aujourd’hui'
  if (d.toDateString() === yesterday.toDateString()) return 'Hier'
  return dayFmt.format(d)
}

function duration(s) {
  const m = Math.floor(s / 60)
  return m ? `${m} min ${String(s % 60).padStart(2, '0')} s` : `${s} s`
}

/** Texte d'une ligne d'historique d'appel, vue par moi. */
function callText(m) {
  const mine = m.from === ME_KEY
  const kind = m.call.media === 'video' ? 'Appel vidéo' : 'Appel audio'
  if (m.call.status === 'ended') return `${kind} · ${duration(m.call.seconds)}`
  if (m.call.status === 'declined') return mine ? `${kind} refusé` : `${kind} refusé par vous`
  return mine ? `${kind} sans réponse` : `${kind} manqué`
}

const SHARED_LABEL = { post: '↪ Publication partagée', loop: '↪ Loop partagé', story: '↪ Story partagée' }

function preview(m) {
  if (!m) return ''
  const prefix = m.from === ME_KEY ? 'Vous : ' : ''
  if (m.kind === 'call') return callText(m)
  if (m.deleted) return `${prefix}Message supprimé`
  if (m.story) return `${prefix}${m.story.reaction ? `${m.text} à une story` : `Story : ${m.text}`}`
  if (m.shared && !m.text) return `${prefix}${SHARED_LABEL[m.shared.kind]}`
  if (isVideoSticker(m)) return 'Sticker vidéo'
  if (m.sticker) return stickerById(m.sticker) ? `${prefix}Sticker « ${stickerById(m.sticker).label} »` : `${prefix}Sticker`
  if (m.audio && !m.text) return `${prefix}🎤 Note vocale`
  if (m.photo && !m.text) return `${prefix}📷 Photo`
  return prefix + m.text
}

/** Dernier message d'un groupe : « Awa : … », ou le nombre de membres s'il n'y a rien encore. */
function groupPreview(g) {
  const m = g.last
  if (!m) return `${g.members} membre${g.members > 1 ? 's' : ''}`
  if (m.kind === 'system' || m.from === ME_KEY) return preview(m)
  return `${m.author?.first ?? 'Quelqu’un'} : ${preview(m)}`
}

/* ---------- Liste des conversations ---------- */

function ConversationList() {
  const now = useNow()
  const conversations = useMessages((s) => s.conversations)
  const loaded = useMessages((s) => s.loaded)
  const friendIds = useDemo((s) => s.friends)
  const groups = useGroups((s) => s.groups)
  const [error, setError] = useState('')

  useEffect(() => {
    setOpenThread(null)
    loadConversations().catch((e) => setError(e.message))
    loadGroups().catch((e) => setError(e.message))
  }, [])

  // Conversations privées et groupes, les plus récents en tête.
  const rows = [
    ...conversations.map((c) => ({ key: c.person.id, at: c.last?.createdAt ?? 0, c })),
    ...groups.map((g) => ({ key: `g-${g.id}`, at: g.activity ?? 0, g })),
  ].sort((a, b) => b.at - a.at)

  const talked = new Set(conversations.map((c) => c.person.id))
  const others = friendIds.filter((id) => !talked.has(id))

  return (
    <div className="space-y-5">
      <PageHeader title="Messages" subtitle="Discutez et appelez vos amis en audio ou en vidéo." />

      <Link to="/amis?onglet=groupes" className="flex items-center gap-3 rounded-[1.5rem] border border-line bg-surface px-4 py-3 text-sm font-semibold text-fg transition hover:bg-surface-strong">
        <span className="grid h-10 w-10 place-items-center rounded-full bg-primary/15 text-primary"><Users size={18} /></span>
        Créer un groupe
      </Link>

      {friendIds.length > 0 && (
        <section aria-label="Écrire à un ami" className="rounded-[1.5rem] border border-line bg-surface p-4">
          <h2 className="mb-3 text-sm font-semibold text-muted">Écrire à un ami</h2>
          <ul className="flex gap-4 overflow-x-auto pb-1" data-lenis-prevent>
            {[...others, ...[...talked].filter((id) => friendIds.includes(id))].map((id) => {
              const p = person(id)
              return (
                <li key={id} className="shrink-0">
                  <Link to={`/messages/${id}`} className="flex w-16 flex-col items-center gap-1 text-center">
                    <Avatar person={p} size="h-14 w-14" />
                    <span className="w-full truncate text-xs text-fg">{p.first}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {error && <p className="rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-600">{error}</p>}

      {!loaded && !error ? (
        <div className="grid place-items-center py-16">
          <KiffLoader />
        </div>
      ) : rows.length ? (
        <ul className="overflow-hidden rounded-[1.5rem] border border-line bg-surface">
          {rows.map(({ key, c, g }) => g ? (
            <li key={key} className="border-b border-line last:border-0">
              <Link to={`/messages/groupe/${g.id}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-surface-strong">
                <GroupAvatar group={g} size="h-12 w-12" />
                <div className="min-w-0 flex-1">
                  <p className="flex items-baseline gap-2">
                    <span className={`truncate ${g.unread ? 'font-bold' : 'font-semibold'} text-fg`}>{g.name}</span>
                    <span className="ml-auto shrink-0 text-xs text-muted">{timeAgo(g.activity, now)}</span>
                  </p>
                  <p className={`truncate text-sm ${g.unread ? 'font-semibold text-fg' : 'text-muted'}`}>{groupPreview(g)}</p>
                </div>
                {g.unread > 0 && (
                  <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[11px] font-bold text-on-primary">{g.unread}</span>
                )}
              </Link>
            </li>
          ) : (
            <li key={key} className="border-b border-line last:border-0">
              <Link to={`/messages/${c.person.id}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-surface-strong">
                <Avatar person={c.person} size="h-12 w-12" online={c.online} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-baseline gap-2">
                    <span className={`truncate ${c.unread ? 'font-bold' : 'font-semibold'} text-fg`}>{c.person.name}</span>
                    <span className="ml-auto shrink-0 text-xs text-muted">{timeAgo(c.last.createdAt, now)}</span>
                  </p>
                  <p className={`truncate text-sm ${c.unread ? 'font-semibold text-fg' : 'text-muted'}`}>{preview(c.last)}</p>
                </div>
                {c.unread > 0 && (
                  <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[11px] font-bold text-on-primary">{c.unread}</span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Empty
          title="Aucune conversation"
          text={friendIds.length ? 'Choisissez un ami ci-dessus pour lui écrire.' : 'Ajoutez des amis pour pouvoir leur écrire et les appeler.'}
        >
          {!friendIds.length && (
            <Link to="/amis" className="mt-5 inline-block rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary">
              Trouver des amis
            </Link>
          )}
        </Empty>
      )}
    </div>
  )
}

/* ---------- Fil de discussion ---------- */

/** Accusé de lecture : une coche = envoyé, double coche en couleur = lu. */
function Receipt({ read }) {
  return read ? <CheckCheck size={15} strokeWidth={2.5} className="text-primary" aria-label="Lu" /> : <Check size={15} aria-label="Envoyé" />
}

/** Story à laquelle le message répond : vignette + légende (la photo peut avoir disparu avec la story). */
function StoryRef({ story, mine }) {
  const [broken, setBroken] = useState(false)
  const label = story.reaction ? (mine ? 'Vous avez réagi à sa story' : 'A réagi à votre story') : mine ? 'Vous avez répondu à sa story' : 'A répondu à votre story'
  return (
    <div className={`mb-1 flex max-w-[80%] flex-col gap-1 ${mine ? 'items-end' : 'items-start'}`}>
      <span className="px-1 text-[11px] text-muted">{label}</span>
      {broken ? (
        <span className="rounded-xl border border-dashed border-line px-3 py-2 text-xs text-muted">Story expirée</span>
      ) : (
        <img src={story.photo} alt="Story" loading="lazy" onError={() => setBroken(true)} className="h-36 w-24 rounded-xl border border-line object-cover opacity-90" />
      )}
    </div>
  )
}

/** Aperçu court d'un message (citation d'une réponse, bandeau « Réponse à »). */
function snippet(m) {
  if (m.deleted) return 'Message supprimé'
  if (m.text) return m.text
  if (m.shared) return SHARED_LABEL[m.shared.kind]
  if (m.photo) return '📷 Photo'
  if (m.audio) return '🎤 Note vocale'
  if (m.sticker) return stickerById(m.sticker) ? `Sticker « ${stickerById(m.sticker).label} »` : 'Sticker'
  return 'Message'
}


/** Fait défiler jusqu'au message cité et le met en évidence un instant. */
function jumpToMessage(id) {
  const el = id && document.getElementById(`msg-${id}`)
  if (!el) return toast('Ce message n’est plus chargé dans le fil.')
  el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  el.animate([{ backgroundColor: 'color-mix(in oklab, var(--color-primary) 18%, transparent)' }, { backgroundColor: 'transparent' }], { duration: 1600, easing: 'ease-out' })
}

/**
 * Appui long (tactile) : ouvre les options du message comme sur les messageries mobiles.
 * Le clic qui suit l'appui est absorbé, pour ne pas ouvrir aussi la photo ou lancer la note vocale.
 */
function useLongPress(onLongPress, delay = 450) {
  const timer = useRef(null)
  const start = useRef(null)
  const fired = useRef(false)
  const clear = () => {
    clearTimeout(timer.current)
    timer.current = null
  }
  return {
    onPointerDown: (e) => {
      if (e.pointerType === 'mouse') return
      fired.current = false
      start.current = { x: e.clientX, y: e.clientY }
      clear()
      timer.current = setTimeout(() => {
        fired.current = true
        navigator.vibrate?.(12)
        onLongPress()
      }, delay)
    },
    onPointerMove: (e) => {
      if (timer.current && start.current && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 10) clear()
    },
    onPointerUp: clear,
    onPointerCancel: clear,
    onPointerLeave: clear,
    onContextMenu: (e) => {
      e.preventDefault()
      if (!fired.current) onLongPress()
    },
    onClickCapture: (e) => {
      if (!fired.current) return
      fired.current = false
      e.stopPropagation()
      e.preventDefault()
    },
  }
}

/** Citation du message auquel celui-ci répond (en haut de la bulle). */
function ReplyQuote({ quote, mine, nameOf }) {
  return (
    <button
      type="button"
      onClick={() => jumpToMessage(quote.id)}
      className={`mb-1 flex w-full max-w-full items-stretch gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs ${mine ? 'bg-black/15 text-on-primary' : 'bg-black/5 text-fg dark:bg-white/10'}`}
    >
      <span className={`w-0.5 shrink-0 rounded-full ${mine ? 'bg-on-primary/70' : 'bg-primary'}`} />
      <span className="min-w-0">
        <span className="block font-semibold">{nameOf(quote.from)}</span>
        <span className={`line-clamp-2 break-words opacity-80 ${quote.deleted ? 'italic' : ''}`}>{snippet(quote)}</span>
      </span>
      {quote.photo && <img src={quote.photo} alt="" className="ml-auto h-10 w-10 shrink-0 rounded-md object-cover" />}
    </button>
  )
}

/**
 * Un message du fil. `nameOf(from)` donne le nom d'un auteur ; `group` ({ admin, author }) : message de groupe,
 * avec le nom et la photo de l'auteur au-dessus des messages des autres, sans « Supprimer pour moi » ni accusé de lecture.
 */
function Bubble({ m, mine, nameOf, group = null, onPhoto, onReply, onEdit, onDelete }) {
  const [menu, setMenu] = useState(false)
  const press = useLongPress(() => setMenu(true))
  const closeMenu = useCallback(() => setMenu(false), [])
  if (m.kind === 'system') {
    return (
      <li className="flex justify-center py-1">
        <span className="rounded-full bg-surface-strong px-3 py-1 text-center text-xs text-muted">{m.text}</span>
      </li>
    )
  }
  if (m.kind === 'call') {
    const missed = m.call.status !== 'ended'
    const Icon = missed ? (mine ? PhoneOff : PhoneMissed) : mine ? PhoneOutgoing : PhoneIncoming
    return (
      <li className="flex justify-center py-1">
        <span className={`flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-xs ${missed && !mine ? 'text-red-500' : 'text-muted'}`}>
          {m.call.media === 'video' ? <Video size={14} /> : <Icon size={14} />} {callText(m)} · {timeFmt.format(m.createdAt)}
        </span>
      </li>
    )
  }
  const editable = mine && !m.deleted && !m.audio && !m.sticker && !m.story?.reaction
  const canDeleteAll = mine || group?.admin
  const actions = m.deleted
    ? group
      ? []
      : [{ label: 'Supprimer pour moi', icon: Trash2, danger: true, onSelect: () => onDelete(m, 'me') }]
    : [
        { label: 'Répondre', icon: CornerUpLeft, onSelect: () => onReply(m) },
        m.text && !m.story?.reaction && {
          label: 'Copier le texte',
          icon: Copy,
          onSelect: () => navigator.clipboard?.writeText(m.text).then(() => toast('Texte copié'), () => {}),
        },
        editable && { label: 'Modifier', icon: Pencil, onSelect: () => onEdit(m) },
        canDeleteAll && { label: 'Supprimer pour tout le monde', icon: Trash2, danger: true, onSelect: () => onDelete(m, 'all') },
        !group && { label: 'Supprimer pour moi', icon: Trash2, danger: true, onSelect: () => onDelete(m, 'me') },
      ].filter(Boolean)
  return (
    <li id={`msg-${m.id}`} className={`group flex flex-col rounded-xl ${mine ? 'items-end' : 'items-start'}`}>
      {m.story && <StoryRef story={m.story} mine={mine} />}
      {group && !mine && group.author && <span className="mb-0.5 ml-10 text-xs font-semibold text-muted">{nameOf(m.from)}</span>}
      <div className={`flex max-w-full items-center gap-1 ${mine ? 'flex-row-reverse' : ''}`}>
      {group && !mine && (
        <span className="w-8 shrink-0 self-end">{group.author && <Avatar person={group.author} size="h-8 w-8" />}</span>
      )}
      <div
        {...(actions.length ? press : {})}
        onClick={(e) => {
          if (!actions.length || e.target.closest('button, a, input, audio')) return
          setMenu(true)
        }}
        onKeyDown={(e) => {
          if (actions.length && e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault()
            setMenu(true)
          }
        }}
        role={actions.length ? 'button' : undefined}
        tabIndex={actions.length ? 0 : undefined}
        aria-haspopup={actions.length ? 'dialog' : undefined}
        aria-label={actions.length ? 'Options du message' : undefined}
        className={`min-w-0 rounded-2xl outline-none transition-transform duration-150 focus-visible:ring-2 focus-visible:ring-primary/50 [-webkit-touch-callout:none] [@media(hover:none)]:select-none ${
          actions.length ? 'cursor-pointer' : ''
        } ${menu ? 'scale-[0.97]' : ''}`}
      >
      {m.deleted ? (
        <div className="flex items-center gap-1.5 rounded-2xl border border-line px-3.5 py-2 text-sm italic text-muted">
          <Ban size={14} /> {mine ? 'Vous avez supprimé ce message' : 'Message supprimé'}
        </div>
      ) : m.sticker ? (
        // Sticker : affiché seul, sans bulle, avec un petit rebond à l'arrivée.
        <motion.span initial={{ scale: 0.6, rotate: mine ? 8 : -8 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 16 }} className="block px-1 py-1">
          {m.replyTo && <ReplyQuote quote={m.replyTo} mine={false} nameOf={nameOf} />}
          {m.stickerUrl ? <CustomSticker src={m.stickerUrl} size={128} video={isVideoSticker(m)} /> : <Sticker id={m.sticker} size={128} />}
        </motion.span>
      ) : m.story?.reaction ? (
        // Réaction à une story : grand emoji, sans bulle.
        <span className="px-1 text-5xl leading-none" role="img" aria-label={`Réaction ${m.text}`}>{m.text}</span>
      ) : (
      <div
        className={`max-w-[min(80vw,28rem)] overflow-hidden rounded-2xl text-[15px] leading-snug ${
          mine ? 'rounded-br-md bg-primary text-on-primary' : 'rounded-bl-md bg-surface-strong text-fg'
        } ${m.replyTo ? 'p-1' : ''}`}
      >
        {m.replyTo && <ReplyQuote quote={m.replyTo} mine={mine} nameOf={nameOf} />}
        {m.shared && (
          <div className="p-1">
            <SharedCard shared={m.shared} />
          </div>
        )}
        {m.photo && (
          <button type="button" onClick={() => onPhoto(m)} aria-label="Voir la photo en grand" className="block cursor-zoom-in">
            <img src={m.photo} alt="" loading="lazy" className="max-h-72 w-full object-cover" />
          </button>
        )}
        {m.audio && <VoicePlayer src={m.audio} seconds={m.audioSeconds} mine={mine} />}
        {m.text && <p className={`whitespace-pre-wrap break-words py-2 ${m.replyTo ? 'px-2.5' : 'px-3.5'}`}>{m.text}</p>}
      </div>
      )}
      </div>
      </div>
      <MessageActions open={menu} onClose={closeMenu} preview={snippet(m)} time={timeFmt.format(m.createdAt)} mine={mine} actions={actions} />
      <span className={`mt-0.5 flex items-center gap-1 px-1 text-[11px] text-muted ${group && !mine ? 'ml-9' : ''}`}>
        {timeFmt.format(m.createdAt)}
        {m.editedAt && !m.deleted && ' · modifié'}
        {mine && !group && <Receipt read={!!m.readAt} />}
        {!mine && m.stickerUrl && !m.deleted && (
          <button
            type="button"
            onClick={() =>
              saveReceivedSticker(m.id)
                .then(() => toast('Ajouté à vos stickers'))
                .catch((err) => toast(err.message || 'Impossible d’ajouter ce sticker.', { tone: 'error' }))
            }
            className="ml-1 font-semibold text-primary hover:underline"
          >
            Ajouter à mes stickers
          </button>
        )}
      </span>
    </li>
  )
}

/** Fil de discussion : avec un ami (userId) ou d'un groupe (groupId). */
function Thread({ userId, groupId }) {
  const navigate = useNavigate()
  const { startCall, inCall } = useCall()
  const dmThread = useMessages((s) => (userId ? s.threads[userId] : null))
  const groupThread = useGroups((s) => (groupId ? s.threads[groupId] : null))
  const group = useGroups((s) => (groupId ? s.details[groupId] : null))
  const thread = groupId ? groupThread : dmThread
  const [infoOpen, setInfoOpen] = useState(false)
  const [text, setText] = useState('')
  const [photo, setPhoto] = useState(null) // data URL d'aperçu
  const [replyTo, setReplyTo] = useState(null) // message auquel on répond
  const [editing, setEditing] = useState(null) // message en cours de modification
  const [toDelete, setToDelete] = useState(null) // { m, scope } : demande de confirmation
  const inputRef = useRef(null)
  const [sending, setSending] = useState(false)
  const [viewer, setViewer] = useState(null)
  const [error, setError] = useState('')
  const listRef = useRef(null)
  const fileRef = useRef(null)
  const stickToBottom = useRef(true)
  // 3 minutes atteintes : la note part toute seule.
  // Mobile : la page derrière le fil plein écran ne défile pas.
  useEffect(() => {
    if (window.matchMedia('(min-width: 1024px)').matches) return undefined
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = before
    }
  }, [])
  const voice = useVoiceRecorder({ onLimit: () => sendVoice() })

  useEffect(() => {
    const open = groupId ? setOpenGroup : setOpenThread
    const key = groupId ?? userId
    open(key)
    if (groupId) {
      loadGroup(groupId).catch((e) => setError(e.message))
      loadGroupThread(groupId).catch((e) => setError(e.message))
    } else loadThread(userId).catch((e) => setError(e.message))
    const onVisible = () => document.visibilityState === 'visible' && open(key)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      open(null)
    }
  }, [userId, groupId])

  // Envoi, modification, suppression : vers la conversation privée ou le groupe.
  const post = (body) => (groupId ? sendGroupMessage(groupId, body) : sendMessage(userId, body))
  const edit = (id, value) => (groupId ? editGroupMessage(groupId, id, value) : editMessage(id, value))
  const remove = (id, scope) => (groupId ? deleteGroupMessage(groupId, id) : deleteMessage(id, scope))

  const items = thread?.items ?? []
  const p = groupId ? { name: group?.name ?? 'Groupe', first: group?.name ?? 'le groupe' } : (thread?.person ?? person(userId))
  // Membres du groupe (encore là ou non) : nom et photo des auteurs.
  const members = new Map((group?.members ?? []).map((m) => [m.person.id, m.person]))
  const nameOf = (from) => {
    if (from === ME_KEY) return 'Vous'
    if (groupId) return members.get(from)?.first ?? person(from)?.first ?? 'Ancien membre'
    return p.first ?? p.name ?? ''
  }
  const authorOf = (from) => members.get(from) ?? (from ? person(from) : null)

  // Nouveau message : on descend en bas, sauf si l'utilisateur lit plus haut.
  useLayoutEffect(() => {
    const el = listRef.current
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight
  }, [items.length])

  const onScroll = () => {
    const el = listRef.current
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120
  }

  const loadOlder = async () => {
    const el = listRef.current
    const before = el.scrollHeight
    stickToBottom.current = false
    await (groupId ? loadGroupThread(groupId, { more: true }) : loadThread(userId, { more: true })).catch((e) => toast(e.message, { tone: 'error' }))
    requestAnimationFrame(() => (el.scrollTop = el.scrollHeight - before))
  }

  const pickPhoto = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      setPhoto(await compressImage(file, 1600))
    } catch (err) {
      toast(err.message, { tone: 'error' })
    }
  }

  const startReply = (m) => {
    setEditing(null)
    setReplyTo(m)
    inputRef.current?.focus()
  }
  const startEdit = (m) => {
    setReplyTo(null)
    setPhoto(null)
    setEditing(m)
    setText(m.text)
    requestAnimationFrame(() => inputRef.current?.focus())
  }
  const cancelCompose = () => {
    if (editing) setText('')
    setEditing(null)
    setReplyTo(null)
  }
  const replyToId = replyTo && !replyTo.deleted ? replyTo.id : null

  const send = async (e) => {
    e?.preventDefault()
    const body = text.trim()
    if (editing) {
      if ((!body && !editing.photo) || sending) return
      setSending(true)
      try {
        if (body !== editing.text) await edit(editing.id, body)
        setEditing(null)
        setText('')
      } catch (err) {
        toast(err.message || 'Modification impossible.', { tone: 'error' })
      } finally {
        setSending(false)
      }
      return
    }
    if ((!body && !photo) || sending) return
    setSending(true)
    stickToBottom.current = true
    try {
      const url = photo ? await uploadIfNeeded(photo) : null
      await post({ text: body, photo: url, replyToId })
      setText('')
      setPhoto(null)
      setReplyTo(null)
    } catch (err) {
      toast(err.message, { tone: 'error' })
    } finally {
      setSending(false)
    }
  }

  const [stickers, setStickers] = useState(false)
  const closeStickers = useCallback(() => setStickers(false), [setStickers])
  const sendSticker = async (id) => {
    if (sending) return
    setStickers(false)
    setSending(true)
    stickToBottom.current = true
    try {
      await post({ ...(typeof id === 'string' ? { sticker: id } : { customStickerId: id.custom }), replyToId })
      setReplyTo(null)
    } catch (err) {
      toast(err.message || 'Envoi du sticker impossible.', { tone: 'error' })
    } finally {
      setSending(false)
    }
  }

  const startVoice = async () => {
    try {
      await voice.start()
    } catch (err) {
      toast(err?.name === 'NotAllowedError' ? 'Autorisez le micro pour enregistrer une note vocale.' : 'Micro indisponible sur cet appareil.', { tone: 'error' })
    }
  }

  const sendVoice = async () => {
    if (sending) return
    setSending(true)
    stickToBottom.current = true
    try {
      const note = await voice.stop()
      if (!note) return
      const { url } = await apiUpload(note.file, 'audio')
      await post({ audio: url, audioSeconds: note.seconds, replyToId })
      setReplyTo(null)
    } catch (err) {
      toast(err.message || 'Envoi de la note vocale impossible.', { tone: 'error' })
    } finally {
      setSending(false)
    }
  }

  const photos = items.filter((m) => m.photo)
  const canMessage = groupId ? true : thread?.canMessage !== false

  return (
    // Mobile : plein écran comme WhatsApp / Messenger (par-dessus l'en-tête et la barre du bas).
    // Ordinateur : carte dans la colonne centrale.
    <div className="fixed inset-x-0 top-0 z-40 flex h-dvh flex-col bg-bg lg:static lg:z-auto lg:h-[calc(100svh-7rem)] lg:overflow-hidden lg:rounded-[1.5rem] lg:border lg:border-line lg:bg-surface">
      <header className="app-bar flex items-center gap-2 border-b px-2 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] lg:gap-3 lg:px-3 lg:py-2.5">
        <button type="button" onClick={() => navigate('/messages')} aria-label="Retour aux conversations" className="grid h-10 w-10 place-items-center rounded-full hover:bg-surface-strong">
          <ArrowLeft size={20} />
        </button>
        {groupId ? (
          <button type="button" onClick={() => setInfoOpen(true)} className="flex min-w-0 flex-1 items-center gap-2 text-left lg:gap-3">
            <GroupAvatar group={group} size="h-10 w-10" />
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate font-semibold text-fg">{group?.name ?? '…'}</span>
              <span className="block truncate text-xs text-muted">
                {group ? group.members.map((m) => (m.person.id === ME_KEY ? 'Vous' : m.person.first)).join(', ') : ''}
              </span>
            </span>
          </button>
        ) : (
          <>
            <ProfileLink person={p} aria-label={`Profil de ${p.name}`}>
              <Avatar person={p} size="h-10 w-10" online={thread?.online} />
            </ProfileLink>
            <div className="min-w-0 flex-1 leading-tight">
              <ProfileLink person={p} className="block truncate font-semibold text-fg hover:underline">{p.name}</ProfileLink>
              <p className="truncate text-xs text-muted">{thread?.online ? 'En ligne' : p.handle ? `@${p.handle}` : ''}</p>
            </div>
          </>
        )}
        {groupId && (
          <button type="button" onClick={() => setInfoOpen(true)} aria-label="Infos du groupe" title="Infos du groupe" className="grid h-10 w-10 place-items-center rounded-full text-primary transition hover:bg-primary/10">
            <Info size={20} />
          </button>
        )}
        {!groupId && canMessage && (
          <>
            <button
              type="button"
              disabled={inCall}
              onClick={() => startCall(p, 'audio')}
              aria-label={`Appeler ${p.first ?? p.name}`}
              title="Appel audio"
              className="grid h-10 w-10 place-items-center rounded-full text-primary transition hover:bg-primary/10 disabled:opacity-40"
            >
              <Phone size={20} />
            </button>
            <button
              type="button"
              disabled={inCall}
              onClick={() => startCall(p, 'video')}
              aria-label={`Appel vidéo avec ${p.first ?? p.name}`}
              title="Appel vidéo"
              className="grid h-10 w-10 place-items-center rounded-full text-primary transition hover:bg-primary/10 disabled:opacity-40"
            >
              <Video size={21} />
            </button>
          </>
        )}
      </header>

      <div ref={listRef} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto px-3 py-4" data-lenis-prevent>
        {error ? (
          <p className="py-10 text-center text-sm text-muted">{error}</p>
        ) : !thread || (thread.loading && !items.length) ? (
          <div className="grid h-full place-items-center">
            <KiffLoader />
          </div>
        ) : (
          <>
            {thread.nextCursor && (
              <div className="mb-3 text-center">
                <button type="button" onClick={loadOlder} disabled={thread.loading} className="rounded-full border border-line px-4 py-1.5 text-xs font-medium text-muted hover:text-fg">
                  {thread.loading ? 'Chargement…' : 'Messages précédents'}
                </button>
              </div>
            )}
            {!items.length && (
              <div className="grid h-full place-items-center text-center">
                <div>
                  {groupId ? <GroupAvatar group={group} size="h-20 w-20" /> : <Avatar person={p} size="h-20 w-20" />}
                  <p className="mt-3 font-semibold text-fg">{p.name}</p>
                  <p className="mt-1 text-sm text-muted">{groupId ? 'Écrivez le premier message du groupe.' : `Envoyez le premier message, ou appelez ${p.first ?? ''}.`}</p>
                </div>
              </div>
            )}
            <ul className="space-y-2">
              {items.map((m, i) => {
                const prev = items[i - 1]
                const newDay = !prev || new Date(prev.createdAt).toDateString() !== new Date(m.createdAt).toDateString()
                return [
                  newDay && (
                    <li key={`d-${m.id}`} className="py-2 text-center text-xs font-medium capitalize text-muted">
                      {dayLabel(m.createdAt)}
                    </li>
                  ),
                  <Bubble
                    key={m.id}
                    m={m}
                    mine={m.from === ME_KEY}
                    nameOf={nameOf}
                    group={groupId ? { admin: group?.role === 'admin', author: m.from !== items[i + 1]?.from || items[i + 1]?.kind === 'system' ? authorOf(m.from) : null } : null}
                    onPhoto={(msg) => setViewer(photos.findIndex((x) => x.id === msg.id))}
                    onReply={startReply}
                    onEdit={startEdit}
                    onDelete={(msg, scope) => setToDelete({ m: msg, scope })}
                  />,
                ]
              })}
            </ul>
          </>
        )}
      </div>

      {canMessage ? (
        <form onSubmit={send} className="border-t border-line p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:p-2.5">
          {photo && (
            <div className="relative mb-2 inline-block">
              <img src={photo} alt="Photo à envoyer" className="h-20 rounded-xl object-cover" />
              <button type="button" onClick={() => setPhoto(null)} aria-label="Retirer la photo" className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full bg-black/70 text-white">
                <X size={14} />
              </button>
            </div>
          )}
          {(replyTo || editing) && !voice.recording && (
            <div className="mb-2 flex items-center gap-2 rounded-xl bg-primary/10 px-3 py-1.5 text-xs text-fg">
              {editing ? <Pencil size={14} className="shrink-0 text-primary" /> : <CornerUpLeft size={14} className="shrink-0 text-primary" />}
              <span className="min-w-0 flex-1 truncate">
                {editing ? (
                  <strong>Modifier le message</strong>
                ) : (
                  <>
                    Réponse à <strong>{replyTo.from === ME_KEY ? 'vous-même' : nameOf(replyTo.from)}</strong> : <span className="text-muted">{snippet(replyTo)}</span>
                  </>
                )}
              </span>
              <button type="button" onClick={cancelCompose} aria-label={editing ? 'Annuler la modification' : 'Annuler la réponse'} className="grid h-6 w-6 shrink-0 place-items-center rounded-full hover:bg-primary/15">
                <X size={14} />
              </button>
            </div>
          )}
          <AnimatePresence>{stickers && !voice.recording && !editing && <StickerPicker onPick={sendSticker} onPickCustom={(custom) => sendSticker({ custom })} onClose={closeStickers} disabled={sending} />}</AnimatePresence>
          {voice.recording ? (
            <RecordingBar seconds={voice.seconds} sending={sending} onCancel={voice.cancel} onSend={sendVoice} />
          ) : (
          <div className="flex items-end gap-2">
            <input ref={fileRef} type="file" accept={ACCEPTED_IMAGES} onChange={pickPhoto} className="hidden" />
            {!editing && (
              <>
                <button type="button" onClick={() => fileRef.current?.click()} aria-label="Ajouter une photo" className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-primary hover:bg-primary/10">
                  <ImagePlus size={21} />
                </button>
                <button
                  type="button"
                  data-sticker-toggle
                  onClick={() => setStickers((v) => !v)}
                  aria-label="Stickers"
                  aria-expanded={stickers}
                  className={`-ml-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-primary hover:bg-primary/10 ${stickers ? 'bg-primary/10' : ''}`}
                >
                  <StickerIcon size={21} />
                </button>
              </>
            )}
            <label className="sr-only" htmlFor="message-input">Votre message</label>
            <textarea
              id="message-input"
              rows={1}
              value={text}
              maxLength={MAX_MESSAGE_LENGTH}
              onChange={(e) => setText(e.target.value)}
              ref={inputRef}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) send(e)
                if (e.key === 'Escape' && (replyTo || editing)) cancelCompose()
              }}
              placeholder={editing ? 'Modifier le message…' : replyTo ? 'Votre réponse…' : 'Écrire un message…'}
              className="max-h-32 min-h-11 min-w-0 flex-1 resize-none rounded-2xl border border-line bg-bg px-4 py-2.5 text-[15px] text-fg outline-none focus:border-primary"
            />
            {/* Rien à envoyer : le bouton devient le micro (note vocale). */}
            {!editing && !text.trim() && !photo && !sending && canRecordVoice() ? (
              <MicButton onClick={startVoice} />
            ) : (
              <motion.button
                type="submit"
                whileTap={{ scale: 0.9 }}
                disabled={sending || (!text.trim() && !photo && !editing?.photo)}
                aria-label="Envoyer"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary text-on-primary disabled:opacity-40"
              >
                {sending ? <KiffLoader size={18} /> : <Send size={18} />}
              </motion.button>
            )}
          </div>
          )}
        </form>
      ) : (
        <p className="border-t border-line px-4 py-3 text-center text-sm text-muted">Vous n’êtes plus amis : vous ne pouvez plus vous écrire.</p>
      )}

      <ConfirmDialog
        open={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        title={toDelete?.scope === 'all' ? 'Supprimer pour tout le monde ?' : 'Supprimer pour vous ?'}
        description={
          toDelete?.scope === 'all'
            ? groupId
              ? 'Le message disparaît pour tous les membres : « Message supprimé » s’affiche à sa place.'
              : `Le message disparaît aussi chez ${p?.first ?? 'votre ami'} : « Message supprimé » s’affiche à sa place.`
            : `Le message disparaît de votre conversation seulement. ${p?.first ?? 'Votre ami'} le garde.`
        }
        onConfirm={() => {
          const { m, scope } = toDelete
          if (editing?.id === m.id || replyTo?.id === m.id) cancelCompose()
          remove(m.id, scope).catch((err) => toast(err.message || 'Suppression impossible.', { tone: 'error' }))
        }}
      />

      {groupId && group && <GroupInfo open={infoOpen} onClose={() => setInfoOpen(false)} group={group} onLeft={() => navigate('/messages')} />}

      <AnimatePresence>
        {viewer !== null && viewer >= 0 && (
          <Lightbox
            items={photos.map((m) => ({ key: m.id, src: m.photo, author: m.from, caption: m.text, subtitle: timeFmt.format(m.createdAt) }))}
            start={viewer}
            onClose={() => setViewer(null)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

export default function Messages() {
  const { userId, groupId } = useParams()
  if (groupId) return <Thread key={`g-${groupId}`} groupId={groupId} />
  return userId ? <Thread key={userId} userId={userId} /> : <ConversationList />
}
