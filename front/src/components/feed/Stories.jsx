import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronLeft, ChevronRight, Plus, Repeat2, Send, SendHorizontal, Trash2, X } from 'lucide-react'
import KiffLoader from '../ui/KiffLoader'
import Avatar from '../ui/Avatar'
import ConfirmDialog from '../ui/ConfirmDialog'
import MediaEditor from '../ui/MediaEditor'
import ShareDialog from './ShareDialog'
import { ME_KEY, activeStories, addStory, deleteStory, markStorySeen, person, repostStory, useDemo } from '../../lib/store'
import { ACCEPTED_IMAGES } from '../../lib/images'
import { timeAgo } from '../../lib/format'
import { toast } from '../../lib/toast'
import { replyToStory } from '../../lib/messages'

const STORY_MS = 5000
const REACTIONS = ['❤️', '🔥', '😂', '😮', '😢', '👏']

/**
 * Bas d'une story d'ami : réactions rapides et réponse écrite, envoyées dans sa messagerie.
 * Tant qu'on écrit, la story est en pause.
 */
function ReplyBar({ story, author, onComposing }) {
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [burst, setBurst] = useState(null) // emoji qui s'envole après une réaction

  const send = async (body) => {
    if (sending) return
    setSending(true)
    try {
      await replyToStory(story.id, body)
      if (body.reaction) setBurst((b) => ({ emoji: body.reaction, key: (b?.key ?? 0) + 1 }))
      else {
        setText('')
        onComposing(false)
        document.activeElement?.blur?.()
        toast(`Réponse envoyée à ${author.first ?? author.name}`)
      }
    } catch (err) {
      toast(err.message || 'Envoi impossible.', { tone: 'error' })
    } finally {
      setSending(false)
    }
  }

  return (
    <div
      className="absolute inset-x-0 bottom-0 z-20 space-y-2.5 bg-gradient-to-t from-black/70 to-transparent px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-10"
      onPointerDown={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
    >
      <AnimatePresence>
        {burst && (
          <motion.span
            key={burst.key}
            initial={{ y: 0, opacity: 1, scale: 1 }}
            animate={{ y: -220, opacity: 0, scale: 2.4 }}
            transition={{ duration: 1.1, ease: 'easeOut' }}
            onAnimationComplete={() => setBurst(null)}
            className="pointer-events-none absolute bottom-24 left-1/2 -translate-x-1/2 text-4xl"
            aria-hidden="true"
          >
            {burst.emoji}
          </motion.span>
        )}
      </AnimatePresence>
      <div className="flex justify-around" role="group" aria-label="Réagir à la story">
        {REACTIONS.map((emoji) => (
          <motion.button
            key={emoji}
            type="button"
            whileTap={{ scale: 1.4 }}
            disabled={sending}
            onClick={() => send({ reaction: emoji })}
            aria-label={`Réagir ${emoji}`}
            className="grid h-11 w-11 place-items-center rounded-full text-2xl transition hover:bg-white/15 disabled:opacity-50"
          >
            {emoji}
          </motion.button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (text.trim()) send({ text: text.trim() })
        }}
        className="flex items-center gap-2"
      >
        <label htmlFor={`story-reply-${story.id}`} className="sr-only">Répondre à {author.name}</label>
        <input
          id={`story-reply-${story.id}`}
          value={text}
          maxLength={2000}
          onChange={(e) => setText(e.target.value)}
          onFocus={() => onComposing(true)}
          onBlur={() => !text.trim() && onComposing(false)}
          placeholder={`Répondre à ${author.first ?? author.name}…`}
          className="min-w-0 flex-1 rounded-full border border-white/40 bg-black/30 px-4 py-2.5 text-[15px] text-white outline-none backdrop-blur placeholder:text-white/70 focus:border-white"
        />
        <button
          type="submit"
          disabled={sending || !text.trim()}
          aria-label="Envoyer la réponse"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary text-on-primary disabled:opacity-40"
        >
          {sending ? <KiffLoader size={16} /> : <SendHorizontal size={19} />}
        </button>
      </form>
    </div>
  )
}

/** Regroupe les stories par auteur : les miennes d'abord, puis non vues, puis vues. */
function groupStories(stories, seen) {
  const groups = new Map()
  for (const s of stories) {
    if (!groups.has(s.author)) groups.set(s.author, [])
    groups.get(s.author).push(s)
  }
  return [...groups.entries()]
    .map(([author, items]) => ({ author, items: items.sort((a, b) => a.createdAt - b.createdAt), unseen: items.some((s) => !seen.includes(s.id)) }))
    .sort((a, b) => (a.author === ME_KEY ? -1 : b.author === ME_KEY ? 1 : Number(b.unseen) - Number(a.unseen)))
}

function Viewer({ groups, start, now, onClose }) {
  const [g, setG] = useState(start)
  const [i, setI] = useState(0)
  const [paused, setPaused] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [composing, setComposing] = useState(false)
  const group = groups[g]
  const story = group?.items[i]

  const next = useCallback(() => {
    if (!group) return onClose()
    if (i < group.items.length - 1) setI(i + 1)
    else if (g < groups.length - 1) {
      setG(g + 1)
      setI(0)
    } else onClose()
  }, [g, i, group, groups.length, onClose])

  const prev = () => {
    if (i > 0) setI(i - 1)
    else if (g > 0) {
      setG(g - 1)
      setI(groups[g - 1].items.length - 1)
    }
  }

  useEffect(() => {
    if (story) markStorySeen(story.id)
  }, [story])

  useEffect(() => {
    if (!story || paused || confirm || sharing || composing) return undefined
    const t = setTimeout(next, STORY_MS)
    return () => clearTimeout(t)
  }, [story, paused, confirm, sharing, composing, next])

  const nextRef = useRef(next)
  const prevRef = useRef(prev)
  useEffect(() => {
    nextRef.current = next
    prevRef.current = prev
  })
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
      // Pendant la saisie d'une réponse, les flèches déplacent le curseur, pas la story.
      if (e.target instanceof HTMLInputElement) return
      if (e.key === 'ArrowRight') nextRef.current()
      if (e.key === 'ArrowLeft') prevRef.current()
    }
    document.addEventListener('keydown', onKey)
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  }, [onClose])

  if (!story) return null
  const author = person(group.author)
  const mine = group.author === ME_KEY

  return createPortal(
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={`Story de ${author.name}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[85] grid place-items-center bg-black/90 backdrop-blur"
      data-lenis-prevent
    >
      <div
        className="relative h-full w-full overflow-hidden bg-black sm:h-[min(92svh,820px)] sm:w-auto sm:aspect-[9/16] sm:rounded-3xl"
        onPointerDown={() => setPaused(true)}
        onPointerUp={() => setPaused(false)}
        onPointerLeave={() => setPaused(false)}
      >
        <AnimatePresence mode="popLayout">
          <motion.img
            key={story.id}
            src={story.photo}
            alt=""
            initial={{ opacity: 0, scale: 1.04 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 h-full w-full object-cover"
          />
        </AnimatePresence>
        <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/60 to-transparent" />

        {/* Barres de progression */}
        <div className="absolute inset-x-3 top-3 flex gap-1">
          {group.items.map((s, j) => (
            <span key={s.id} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30">
              <span
                key={j === i ? `${s.id}-run` : s.id}
                className="block h-full origin-left bg-white"
                style={
                  j < i
                    ? { transform: 'scaleX(1)' }
                    : j === i
                      ? { animation: `story-progress ${STORY_MS}ms linear forwards`, animationPlayState: paused || confirm || sharing ? 'paused' : 'running' }
                      : { transform: 'scaleX(0)' }
                }
              />
            </span>
          ))}
        </div>

        <div className="absolute inset-x-3 top-7 flex items-center gap-2.5 text-white">
          <Avatar person={author} size="h-9 w-9" />
          <p className="flex-1 text-sm leading-tight">
            <span className="font-semibold">{mine ? 'Votre story' : author.name}</span>
            <span className="block text-xs opacity-80">
              {timeAgo(story.createdAt, now)}
              {story.repostOf && <> · Republiée de {person(story.repostOf.author).name}</>}
            </span>
          </p>
          {story.canShare && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => setSharing(true)}
              aria-label="Partager à un ami"
              title="Partager à un ami"
              className="grid h-10 w-10 place-items-center rounded-full bg-black/30 transition hover:bg-black/50"
            >
              <Send size={18} />
            </button>
          )}
          {!mine && story.canRepost && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => repostStory(story.id).then(() => toast('Story republiée dans vos stories'), (e) => toast(e.message, { tone: 'error' }))}
              aria-label="Republier dans mes stories"
              title="Republier dans mes stories"
              className="grid h-10 w-10 place-items-center rounded-full bg-black/30 transition hover:bg-black/50"
            >
              <Repeat2 size={18} />
            </button>
          )}
          {mine && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => setConfirm(true)}
              aria-label="Supprimer cette story"
              className="grid h-10 w-10 place-items-center rounded-full bg-black/30 transition hover:bg-black/50"
            >
              <Trash2 size={18} />
            </button>
          )}
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={onClose}
            aria-label="Fermer"
            className="grid h-10 w-10 place-items-center rounded-full bg-black/30 transition hover:bg-black/50"
          >
            <X size={20} />
          </button>
        </div>

        {/* Zones de navigation (au-dessus de la barre de réponse pour une story d'ami) */}
        <button type="button" aria-label="Story précédente" onClick={prev} className={`absolute left-0 top-20 w-1/3 outline-none ${mine ? 'bottom-0' : 'bottom-36'}`}>
          <ChevronLeft className="ml-2 hidden text-white/70 sm:block" />
        </button>
        <button type="button" aria-label="Story suivante" onClick={next} className={`absolute right-0 top-20 flex w-1/3 justify-end outline-none ${mine ? 'bottom-0' : 'bottom-36'}`}>
          <ChevronRight className="mr-2 hidden self-center text-white/70 sm:block" />
        </button>

        {!mine && <ReplyBar key={story.id} story={story} author={author} onComposing={setComposing} />}
      </div>

      {story.canShare && <ShareDialog open={sharing} onClose={() => setSharing(false)} kind="story" id={story.repostOf?.id ?? story.id} />}
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Supprimer cette story ?"
        description="Elle ne sera plus visible par vos amis."
        onConfirm={() => {
          deleteStory(story.id)
          toast('Story supprimée')
          onClose()
        }}
      />
    </motion.div>,
    document.body,
  )
}

export default function Stories({ now }) {
  const allStories = useDemo((s) => s.stories)
  const seen = useDemo((s) => s.seenStories)
  const groups = groupStories(activeStories(allStories, now), seen)
  const mineGroup = groups.find((gr) => gr.author === ME_KEY)
  // L'ordre est figé à l'ouverture : marquer une story « vue » ne doit pas réordonner le lecteur.
  const [viewing, setViewing] = useState(null)
  const openAt = (index) => setViewing({ groups, start: index })
  const close = useCallback(() => setViewing(null), [])
  const [busy, setBusy] = useState(false)
  const fileInput = useRef(null)
  const me = person(ME_KEY)

  const [editing, setEditing] = useState(null) // photo choisie, en cours de retouche avant publication
  const cancelEdit = useCallback(() => setEditing(null), [])

  const publish = async (photo) => {
    setEditing(null)
    setBusy(true)
    try {
      await addStory(photo)
      toast('Story publiée pour 24 h')
    } catch (err) {
      toast(err.message, { tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {/* p-1 : l'anneau (ring + offset) déborde de 4 px, sinon le défilement horizontal le coupe. */}
      <div className="no-scrollbar -m-1 flex gap-3 overflow-x-auto p-1 pb-2">
        <div className="relative w-16 shrink-0">
          <button
            type="button"
            onClick={() => (mineGroup ? openAt(0) : fileInput.current?.click())}
            className="flex w-16 flex-col items-center gap-1.5 text-xs text-muted"
            aria-label={mineGroup ? 'Voir votre story' : 'Ajouter une story'}
          >
            {mineGroup ? (
              <Avatar person={me} size="h-16 w-16" ring className="rounded-full" />
            ) : (
              <span className="grid h-16 w-16 place-items-center rounded-full border-2 border-dashed border-primary text-primary">
                {busy ? <KiffLoader size={20} /> : <Plus size={20} />}
              </span>
            )}
            <span className="w-full truncate text-center">Votre story</span>
          </button>
          {mineGroup && (
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              aria-label="Ajouter une autre story"
              className="absolute left-11 top-11 grid h-6 w-6 place-items-center rounded-full border-2 border-bg bg-primary text-on-primary"
            >
              {busy ? <KiffLoader size={12} /> : <Plus size={14} />}
            </button>
          )}
          <input
            ref={fileInput}
            type="file"
            accept={ACCEPTED_IMAGES}
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) setEditing(file)
              e.target.value = ''
            }}
          />
        </div>
        {groups
          .filter((gr) => gr.author !== ME_KEY)
          .map((gr) => {
            const p = person(gr.author)
            return (
              <button
                key={gr.author}
                type="button"
                onClick={() => openAt(groups.indexOf(gr))}
                className={`flex w-16 shrink-0 flex-col items-center gap-1.5 text-xs ${gr.unseen ? 'text-fg' : 'text-muted'}`}
                aria-label={`Voir la story de ${p.first}${gr.unseen ? '' : ' (déjà vue)'}`}
              >
                <Avatar person={p} size="h-16 w-16" ring={gr.unseen} className={`rounded-full ${gr.unseen ? '' : 'opacity-70'}`} />
                <span className="w-full truncate">{p.first}</span>
              </button>
            )
          })}
      </div>
      <AnimatePresence>{viewing && <Viewer groups={viewing.groups} start={viewing.start} now={now} onClose={close} />}</AnimatePresence>
      <AnimatePresence>
        {editing && <MediaEditor file={editing} defaultRatio="9:16" title="Votre story" confirmLabel="Publier" onDone={publish} onCancel={cancelEdit} />}
      </AnimatePresence>
    </>
  )
}
