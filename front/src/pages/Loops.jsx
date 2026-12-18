import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Bookmark, Flag, Heart, Link2, MoreHorizontal, Music2, Pencil, Plus, Trash2, Upload, Volume2, VolumeX } from 'lucide-react'
import KiffLoader from '../components/ui/KiffLoader'
import PageHeader, { Empty } from '../components/app/PageHeader'
import Avatar from '../components/ui/Avatar'
import Menu from '../components/ui/Menu'
import Modal from '../components/ui/Modal'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import {
  MAX_CAPTION_LENGTH, MAX_VIDEO_SIZE, ME_KEY, createLoop, deleteLoop, editLoop, markLoopViewed, person, toggleLoopLike, toggleLoopSave, useDemo,
} from '../lib/store'
import { compressImage } from '../lib/images'
import { formatCount, timeAgo } from '../lib/format'
import { useReport } from '../lib/reportContext'
import { toast, useNow } from '../lib/toast'

const ACCEPTED = 'video/mp4,video/webm,video/quicktime,image/jpeg,image/png,image/webp'

/** Formulaire « Créer un loop » / « Modifier la légende ». Monté à chaque ouverture. */
function LoopForm({ loop, onDone }) {
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null) // { kind, url }
  const [caption, setCaption] = useState(loop?.caption ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const input = useRef(null)

  useEffect(() => () => preview?.kind === 'video' && URL.revokeObjectURL(preview.url), [preview])

  const pick = async (f) => {
    if (!f) return
    setError('')
    if (f.type.startsWith('video/')) {
      if (f.size > MAX_VIDEO_SIZE) return setError('Vidéo trop lourde (60 Mo maximum).')
      setFile(f)
      setPreview({ kind: 'video', url: URL.createObjectURL(f) })
    } else {
      try {
        setBusy(true)
        const url = await compressImage(f, 1080)
        setFile(null)
        setPreview({ kind: 'image', url })
      } catch (err) {
        setError(err.message)
      } finally {
        setBusy(false)
      }
    }
  }

  const submit = async (e) => {
    e.preventDefault()
    if (busy) return
    if (loop) {
      setBusy(true)
      try {
        await editLoop(loop.id, caption)
        toast('Légende modifiée')
        return onDone()
      } catch (err) {
        setBusy(false)
        return setError(err.message || 'Modification impossible.')
      }
    }
    if (!preview) return setError('Choisissez une vidéo ou une photo.')
    setBusy(true)
    try {
      await createLoop({ file: preview.kind === 'video' ? file : null, image: preview.kind === 'image' ? preview.url : null, caption })
      toast('Loop publié 🎬')
      onDone()
    } catch (err) {
      setError(err.message || 'Publication impossible.')
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {!loop && (
        <>
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="relative mx-auto grid aspect-[9/16] w-48 place-items-center overflow-hidden rounded-2xl border-2 border-dashed border-line bg-surface text-sm text-muted transition hover:border-primary"
          >
            {preview?.kind === 'video' && <video src={preview.url} autoPlay muted loop playsInline className="absolute inset-0 h-full w-full object-cover" />}
            {preview?.kind === 'image' && <img src={preview.url} alt="Aperçu" className="absolute inset-0 h-full w-full object-cover" />}
            {!preview && (
              <span className="flex flex-col items-center gap-2 px-4 text-center">
                {busy ? <KiffLoader size={28} /> : <Upload />}
                Choisir une vidéo ou une photo
                <span className="text-[11px]">MP4, WebM, MOV · 60 Mo max</span>
              </span>
            )}
          </button>
          {preview && (
            <button type="button" onClick={() => input.current?.click()} className="mx-auto block text-sm font-medium text-primary hover:underline">
              Changer de fichier
            </button>
          )}
          <input
            ref={input}
            type="file"
            accept={ACCEPTED}
            hidden
            onChange={(e) => {
              pick(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </>
      )}
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-fg">Légende</span>
        <textarea
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          maxLength={MAX_CAPTION_LENGTH}
          rows={3}
          placeholder="Décrivez votre loop… #hashtags"
          className="w-full resize-none rounded-xl bg-surface px-4 py-3 text-sm text-fg outline-none ring-primary/40 placeholder:text-muted/70 focus:ring-2"
        />
        <span className="mt-1 block text-right text-xs text-muted">
          {caption.length}/{MAX_CAPTION_LENGTH}
        </span>
      </label>
      {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
      <button
        type="submit"
        disabled={busy}
        className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-on-primary transition disabled:opacity-60"
      >
        {busy && <KiffLoader size={18} />}
        {loop ? 'Enregistrer' : 'Publier le loop'}
      </button>
    </form>
  )
}

function LoopMedia({ loop, active, muted }) {
  const videoUrl = loop.kind === 'video' ? loop.src : null
  const video = useRef(null)

  useEffect(() => {
    const v = video.current
    if (!v) return
    if (active) {
      v.play().catch(() => {})
      markLoopViewed(loop.id)
    }
    else v.pause()
  }, [active, videoUrl, loop.id])

  if (loop.kind === 'video') {
    return videoUrl ? (
      <video ref={video} src={videoUrl} muted={muted} loop playsInline className="absolute inset-0 h-full w-full object-cover" />
    ) : (
      <div className="absolute inset-0 grid place-items-center bg-black text-white/60">
        <KiffLoader size={28} />
      </div>
    )
  }
  // Loop photo : léger zoom continu (effet « Ken Burns ») quand il est à l'écran.
  return (
    <motion.img
      src={loop.src}
      alt=""
      animate={active ? { scale: [1, 1.12] } : { scale: 1 }}
      transition={active ? { duration: 8, ease: 'linear', repeat: Infinity, repeatType: 'reverse' } : { duration: 0.3 }}
      className="absolute inset-0 h-full w-full object-cover"
    />
  )
}

function LoopItem({ loop, now, muted, onToggleMute, onEdit, onDelete }) {
  const { reportContent } = useReport()
  const root = useRef(null)
  const [active, setActive] = useState(false)
  const [burst, setBurst] = useState(0)
  const author = person(loop.author)
  const mine = loop.author === ME_KEY

  useEffect(() => {
    const io = new IntersectionObserver(([entry]) => setActive(entry.intersectionRatio > 0.6), { threshold: [0, 0.6, 1] })
    io.observe(root.current)
    return () => io.disconnect()
  }, [])

  const like = () => toggleLoopLike(loop.id)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/loops/${loop.id}`)
      toast('Lien copié')
    } catch {
      toast('Impossible de copier le lien.', { tone: 'error' })
    }
  }

  const items = mine
    ? [
        { label: 'Modifier la légende', icon: Pencil, onSelect: onEdit },
        { label: 'Copier le lien', icon: Link2, onSelect: copy },
        { label: 'Supprimer', icon: Trash2, danger: true, onSelect: onDelete },
      ]
    : [
        { label: 'Copier le lien', icon: Link2, onSelect: copy },
        {
          label: 'Signaler ce loop',
          icon: Flag,
          danger: true,
          onSelect: () => reportContent({ type: 'LOOP', id: loop.id, label: `le loop de ${author.first}`, author: { id: author.handle, handle: author.handle } }),
        },
      ]

  const side = 'flex flex-col items-center gap-1 text-xs font-semibold text-white drop-shadow'

  return (
    <section ref={root} className="flex h-[var(--loop-h)] snap-start snap-always items-center justify-center py-2">
      <div
        className="relative h-full max-h-[820px] w-full max-w-[min(100%,calc(var(--loop-h)*0.5625))] overflow-hidden rounded-[1.75rem] bg-black shadow-2xl shadow-black/30"
        onDoubleClick={() => {
          if (!loop.liked) like()
          setBurst((b) => b + 1)
        }}
      >
        <LoopMedia loop={loop} active={active} muted={muted} />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/30 via-transparent to-black/75" />

        {/* Cœur au double-clic */}
        <AnimatePresence>
          {burst > 0 && (
            <motion.span
              key={burst}
              initial={{ scale: 0.3, opacity: 0 }}
              animate={{ scale: [0.3, 1.2, 1], opacity: [0, 1, 0] }}
              transition={{ duration: 0.9 }}
              className="pointer-events-none absolute inset-0 grid place-items-center"
            >
              <Heart size={110} className="fill-red-500 text-red-500 drop-shadow-2xl" />
            </motion.span>
          )}
        </AnimatePresence>

        {loop.kind === 'video' && (
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Activer le son' : 'Couper le son'}
            className="absolute right-3 top-3 grid h-10 w-10 place-items-center rounded-full bg-black/35 text-white backdrop-blur transition hover:bg-black/55"
          >
            {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
        )}

        {/* Actions */}
        <div className="absolute bottom-24 right-3 flex flex-col items-center gap-5">
          <Avatar person={author} size="h-11 w-11" className="rounded-full ring-2 ring-white" />
          <motion.button type="button" whileTap={{ scale: 0.8 }} onClick={like} aria-pressed={loop.liked} aria-label={loop.liked ? 'Je n’aime plus' : 'J’aime'} className={side}>
            <span className="grid h-11 w-11 place-items-center rounded-full bg-black/30 backdrop-blur">
              <Heart size={24} className={loop.liked ? 'fill-red-500 text-red-500' : ''} />
            </span>
            {formatCount(loop.likes)}
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.8 }}
            onClick={() => {
              toggleLoopSave(loop.id)
              toast(loop.saved ? 'Retiré des enregistrements' : 'Loop enregistré')
            }}
            aria-pressed={loop.saved}
            aria-label={loop.saved ? 'Retirer des enregistrements' : 'Enregistrer'}
            className={side}
          >
            <span className="grid h-11 w-11 place-items-center rounded-full bg-black/30 backdrop-blur">
              <Bookmark size={22} className={loop.saved ? 'fill-white' : ''} />
            </span>
            {loop.saved ? 'Enregistré' : 'Garder'}
          </motion.button>
          <div className="rounded-full bg-black/30 backdrop-blur">
            <Menu label={`Options du loop de ${author.first}`} icon={MoreHorizontal} direction="up" buttonClassName="h-11 w-11 text-white! hover:bg-white/10!" items={items} />
          </div>
        </div>

        <div className="absolute inset-x-4 bottom-4 pr-14 text-white">
          <p className="font-semibold drop-shadow">
            {mine ? 'Vous' : author.name} <span className="font-normal opacity-80">· {timeAgo(loop.createdAt, now)}</span>
          </p>
          {loop.caption && <p className="mt-1 line-clamp-3 text-sm drop-shadow">{loop.caption}</p>}
          <p className="mt-2 flex items-center gap-1.5 text-xs opacity-90">
            <Music2 size={13} /> {loop.sound} · {formatCount(loop.views)} vues
          </p>
        </div>
      </div>
    </section>
  )
}

export default function Loops() {
  const loops = useDemo((s) => s.loops)
  const now = useNow()
  const [muted, setMuted] = useState(true)
  const scroller = useRef(null)
  const [form, setForm] = useState(null) // null | { loop?: object }
  const [toDelete, setToDelete] = useState(null)

  useEffect(() => {
    document.title = 'Loops · Kiff'
  }, [])

  return (
    <>
      <PageHeader
        title="Loops"
        subtitle={<span className="hidden sm:inline">Des vidéos courtes, plein écran. Double-cliquez pour aimer.</span>}
        action={
          <button type="button" onClick={() => setForm({})} className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary">
            <Plus size={18} /> Créer un loop
          </button>
        }
      />

      {loops.length === 0 ? (
        <Empty title="Aucun loop" text="Publiez votre première vidéo courte !" />
      ) : (
        // Hauteur d’un loop = écran moins en-tête, titre de page et barre mobile.
        <div
          ref={scroller}
          data-lenis-prevent
          className="no-scrollbar h-[var(--loop-h)] snap-y snap-mandatory overflow-y-auto overscroll-contain rounded-[1.75rem] [--loop-h:calc(100svh-15rem)] lg:[--loop-h:calc(100svh-12rem)]"
        >
          {loops.map((loop) => (
            <LoopItem
              key={loop.id}
              loop={loop}
              now={now}
              muted={muted}
              onToggleMute={() => setMuted((m) => !m)}
              onEdit={() => setForm({ loop })}
              onDelete={() => setToDelete(loop.id)}
            />
          ))}
        </div>
      )}

      <Modal open={form !== null} onClose={() => setForm(null)} title={form?.loop ? 'Modifier le loop' : 'Créer un loop'}>
        <LoopForm
          loop={form?.loop}
          onDone={() => {
            // Nouveau loop : on revient en haut pour le voir tout de suite.
            if (!form?.loop) scroller.current?.scrollTo({ top: 0, behavior: 'smooth' })
            setForm(null)
          }}
        />
      </Modal>
      <ConfirmDialog
        open={toDelete !== null}
        onClose={() => setToDelete(null)}
        title="Supprimer ce loop ?"
        description="La vidéo sera définitivement supprimée."
        onConfirm={() => {
          deleteLoop(toDelete)
          toast('Loop supprimé')
        }}
      />
    </>
  )
}
