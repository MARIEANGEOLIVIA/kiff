import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronLeft, ChevronRight, Plus, Trash2, X } from 'lucide-react'
import KiffLoader from '../ui/KiffLoader'
import Avatar from '../ui/Avatar'
import ConfirmDialog from '../ui/ConfirmDialog'
import { ME_KEY, activeStories, addStory, deleteStory, markStorySeen, person, useDemo } from '../../lib/store'
import { ACCEPTED_IMAGES, compressImage } from '../../lib/images'
import { timeAgo } from '../../lib/format'
import { toast } from '../../lib/toast'

const STORY_MS = 5000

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
    if (!story || paused || confirm) return undefined
    const t = setTimeout(next, STORY_MS)
    return () => clearTimeout(t)
  }, [story, paused, confirm, next])

  const nextRef = useRef(next)
  const prevRef = useRef(prev)
  useEffect(() => {
    nextRef.current = next
    prevRef.current = prev
  })
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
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
                      ? { animation: `story-progress ${STORY_MS}ms linear forwards`, animationPlayState: paused || confirm ? 'paused' : 'running' }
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
            <span className="block text-xs opacity-80">{timeAgo(story.createdAt, now)}</span>
          </p>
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

        {/* Zones de navigation */}
        <button type="button" aria-label="Story précédente" onClick={prev} className="absolute bottom-0 left-0 top-20 w-1/3 outline-none">
          <ChevronLeft className="ml-2 hidden text-white/70 sm:block" />
        </button>
        <button type="button" aria-label="Story suivante" onClick={next} className="absolute bottom-0 right-0 top-20 flex w-1/3 justify-end outline-none">
          <ChevronRight className="mr-2 hidden self-center text-white/70 sm:block" />
        </button>
      </div>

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

  const onFile = async (file) => {
    if (!file) return
    setBusy(true)
    try {
      await addStory(await compressImage(file, 1080))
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
              onFile(e.target.files?.[0])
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
    </>
  )
}
