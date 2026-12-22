import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowLeft, Check, CheckCheck, ImagePlus, Phone, PhoneIncoming, PhoneMissed, PhoneOff, PhoneOutgoing, Send, Sticker as StickerIcon, Video, X,
} from 'lucide-react'
import PageHeader, { Empty } from '../components/app/PageHeader'
import Avatar from '../components/ui/Avatar'
import ProfileLink from '../components/ui/ProfileLink'
import KiffLoader from '../components/ui/KiffLoader'
import Lightbox from '../components/ui/Lightbox'
import { useCall } from '../lib/callContext'
import { MAX_MESSAGE_LENGTH, loadConversations, loadThread, sendMessage, setOpenThread, useMessages } from '../lib/messages'
import { ME_KEY, person, uploadIfNeeded, useDemo } from '../lib/store'
import { ACCEPTED_IMAGES, compressImage } from '../lib/images'
import { apiUpload } from '../lib/api'
import { canRecordVoice, useVoiceRecorder } from '../lib/voice'
import { MicButton, RecordingBar, VoicePlayer } from '../components/messages/VoiceNote'
import { CustomSticker, Sticker, StickerPicker } from '../components/messages/Stickers'
import { saveReceivedSticker, stickerById } from '../lib/stickers'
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

function preview(m) {
  if (!m) return ''
  const prefix = m.from === ME_KEY ? 'Vous : ' : ''
  if (m.kind === 'call') return callText(m)
  if (m.story) return `${prefix}${m.story.reaction ? `${m.text} à une story` : `Story : ${m.text}`}`
  if (m.sticker) return stickerById(m.sticker) ? `${prefix}Sticker « ${stickerById(m.sticker).label} »` : `${prefix}Sticker`
  if (m.audio && !m.text) return `${prefix}🎤 Note vocale`
  if (m.photo && !m.text) return `${prefix}📷 Photo`
  return prefix + m.text
}

/* ---------- Liste des conversations ---------- */

function ConversationList() {
  const now = useNow()
  const conversations = useMessages((s) => s.conversations)
  const loaded = useMessages((s) => s.loaded)
  const friendIds = useDemo((s) => s.friends)
  const [error, setError] = useState('')

  useEffect(() => {
    setOpenThread(null)
    loadConversations().catch((e) => setError(e.message))
  }, [])

  const talked = new Set(conversations.map((c) => c.person.id))
  const others = friendIds.filter((id) => !talked.has(id))

  return (
    <div className="space-y-5">
      <PageHeader title="Messages" subtitle="Discutez et appelez vos amis en audio ou en vidéo." />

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
      ) : conversations.length ? (
        <ul className="overflow-hidden rounded-[1.5rem] border border-line bg-surface">
          {conversations.map((c) => (
            <li key={c.person.id} className="border-b border-line last:border-0">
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

function Bubble({ m, mine, onPhoto }) {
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
  return (
    <li className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
      {m.story && <StoryRef story={m.story} mine={mine} />}
      {m.sticker ? (
        // Sticker : affiché seul, sans bulle, avec un petit rebond à l'arrivée.
        <motion.span initial={{ scale: 0.6, rotate: mine ? 8 : -8 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 16 }} className="block px-1 py-1">
          {m.stickerUrl ? <CustomSticker src={m.stickerUrl} size={128} /> : <Sticker id={m.sticker} size={128} />}
        </motion.span>
      ) : m.story?.reaction ? (
        // Réaction à une story : grand emoji, sans bulle.
        <span className="px-1 text-5xl leading-none" role="img" aria-label={`Réaction ${m.text}`}>{m.text}</span>
      ) : (
      <div
        className={`max-w-[80%] overflow-hidden rounded-2xl text-[15px] leading-snug ${
          mine ? 'rounded-br-md bg-primary text-on-primary' : 'rounded-bl-md bg-surface-strong text-fg'
        }`}
      >
        {m.photo && (
          <button type="button" onClick={() => onPhoto(m)} aria-label="Voir la photo en grand" className="block cursor-zoom-in">
            <img src={m.photo} alt="" loading="lazy" className="max-h-72 w-full object-cover" />
          </button>
        )}
        {m.audio && <VoicePlayer src={m.audio} seconds={m.audioSeconds} mine={mine} />}
        {m.text && <p className="whitespace-pre-wrap break-words px-3.5 py-2">{m.text}</p>}
      </div>
      )}
      <span className="mt-0.5 flex items-center gap-1 px-1 text-[11px] text-muted">
        {timeFmt.format(m.createdAt)}
        {mine && <Receipt read={!!m.readAt} />}
        {!mine && m.stickerUrl && (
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

function Thread({ userId }) {
  const navigate = useNavigate()
  const { startCall, inCall } = useCall()
  const thread = useMessages((s) => s.threads[userId])
  const [text, setText] = useState('')
  const [photo, setPhoto] = useState(null) // data URL d'aperçu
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
    setOpenThread(userId)
    loadThread(userId).catch((e) => setError(e.message))
    const onVisible = () => document.visibilityState === 'visible' && setOpenThread(userId)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      setOpenThread(null)
    }
  }, [userId])

  const items = thread?.items ?? []
  const p = thread?.person ?? person(userId)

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
    await loadThread(userId, { more: true }).catch((e) => toast(e.message, { tone: 'error' }))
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

  const send = async (e) => {
    e?.preventDefault()
    const body = text.trim()
    if ((!body && !photo) || sending) return
    setSending(true)
    stickToBottom.current = true
    try {
      const url = photo ? await uploadIfNeeded(photo) : null
      await sendMessage(userId, { text: body, photo: url })
      setText('')
      setPhoto(null)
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
      await sendMessage(userId, typeof id === 'string' ? { sticker: id } : { customStickerId: id.custom })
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
      await sendMessage(userId, { audio: url, audioSeconds: note.seconds })
    } catch (err) {
      toast(err.message || 'Envoi de la note vocale impossible.', { tone: 'error' })
    } finally {
      setSending(false)
    }
  }

  const photos = items.filter((m) => m.photo)
  const canMessage = thread?.canMessage !== false

  return (
    // Mobile : plein écran comme WhatsApp / Messenger (par-dessus l'en-tête et la barre du bas).
    // Ordinateur : carte dans la colonne centrale.
    <div className="fixed inset-x-0 top-0 z-40 flex h-dvh flex-col bg-bg lg:static lg:z-auto lg:h-[calc(100svh-7rem)] lg:overflow-hidden lg:rounded-[1.5rem] lg:border lg:border-line lg:bg-surface">
      <header className="app-bar flex items-center gap-2 border-b px-2 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] lg:gap-3 lg:px-3 lg:py-2.5">
        <button type="button" onClick={() => navigate('/messages')} aria-label="Retour aux conversations" className="grid h-10 w-10 place-items-center rounded-full hover:bg-surface-strong">
          <ArrowLeft size={20} />
        </button>
        <ProfileLink person={p} aria-label={`Profil de ${p.name}`}>
          <Avatar person={p} size="h-10 w-10" online={thread?.online} />
        </ProfileLink>
        <div className="min-w-0 flex-1 leading-tight">
          <ProfileLink person={p} className="block truncate font-semibold text-fg hover:underline">{p.name}</ProfileLink>
          <p className="truncate text-xs text-muted">{thread?.online ? 'En ligne' : p.handle ? `@${p.handle}` : ''}</p>
        </div>
        {canMessage && (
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
                  <Avatar person={p} size="h-20 w-20" />
                  <p className="mt-3 font-semibold text-fg">{p.name}</p>
                  <p className="mt-1 text-sm text-muted">Envoyez le premier message, ou appelez {p.first ?? ''}.</p>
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
                    onPhoto={(msg) => setViewer(photos.findIndex((x) => x.id === msg.id))}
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
          <AnimatePresence>{stickers && !voice.recording && <StickerPicker onPick={sendSticker} onPickCustom={(custom) => sendSticker({ custom })} onClose={closeStickers} disabled={sending} />}</AnimatePresence>
          {voice.recording ? (
            <RecordingBar seconds={voice.seconds} sending={sending} onCancel={voice.cancel} onSend={sendVoice} />
          ) : (
          <div className="flex items-end gap-2">
            <input ref={fileRef} type="file" accept={ACCEPTED_IMAGES} onChange={pickPhoto} className="hidden" />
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
            <label className="sr-only" htmlFor="message-input">Votre message</label>
            <textarea
              id="message-input"
              rows={1}
              value={text}
              maxLength={MAX_MESSAGE_LENGTH}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) send(e)
              }}
              placeholder="Écrire un message…"
              className="max-h-32 min-h-11 min-w-0 flex-1 resize-none rounded-2xl border border-line bg-bg px-4 py-2.5 text-[15px] text-fg outline-none focus:border-primary"
            />
            {/* Rien à envoyer : le bouton devient le micro (note vocale). */}
            {!text.trim() && !photo && !sending && canRecordVoice() ? (
              <MicButton onClick={startVoice} />
            ) : (
              <motion.button
                type="submit"
                whileTap={{ scale: 0.9 }}
                disabled={sending || (!text.trim() && !photo)}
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
  const { userId } = useParams()
  return userId ? <Thread key={userId} userId={userId} /> : <ConversationList />
}
