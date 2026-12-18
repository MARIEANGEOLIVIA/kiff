import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronLeft, ChevronRight, Download, Trash2, Upload, X } from 'lucide-react'
import KiffLoader from '../components/ui/KiffLoader'
import PageHeader, { Empty, Tabs } from '../components/app/PageHeader'
import Avatar from '../components/ui/Avatar'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import { MAX_PHOTOS, ME_KEY, addAlbumPhotos, deleteAlbumPhoto, person, useDemo } from '../lib/store'
import { ACCEPTED_IMAGES, compressImage } from '../lib/images'
import { timeAgo } from '../lib/format'
import { toast, useNow } from '../lib/toast'

/** Visionneuse plein écran : flèches, Échap, glisser sur mobile. */
function Lightbox({ items, start, now, onClose, onDelete }) {
  const [index, setIndex] = useState(start)
  const item = items[Math.min(index, items.length - 1)]
  const go = (d) => setIndex((i) => (i + d + items.length) % items.length)

  const goRef = useRef(go)
  useEffect(() => {
    goRef.current = go
  })
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight') goRef.current(1)
      if (e.key === 'ArrowLeft') goRef.current(-1)
    }
    document.addEventListener('keydown', onKey)
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  }, [onClose])

  if (!item) return null
  const owner = person(item.author)

  return createPortal(
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Photo"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[85] flex flex-col bg-black/95 text-white"
      data-lenis-prevent
    >
      <div className="flex items-center gap-3 p-3">
        <Avatar person={owner} size="h-9 w-9" />
        <p className="flex-1 text-sm leading-tight">
          <span className="font-semibold">{item.author === ME_KEY ? 'Vous' : owner.name}</span>
          <span className="block text-xs opacity-70">
            {timeAgo(item.createdAt, now)} · {item.source === 'album' ? 'Album' : 'Publication'} · {index + 1}/{items.length}
          </span>
        </p>
        <a href={item.src} download={`kiff-photo-${index + 1}`} aria-label="Télécharger" className="grid h-10 w-10 place-items-center rounded-full hover:bg-white/10">
          <Download size={19} />
        </a>
        {item.source === 'album' && (
          <button type="button" onClick={() => onDelete(item)} aria-label="Supprimer la photo" className="grid h-10 w-10 place-items-center rounded-full hover:bg-white/10">
            <Trash2 size={19} />
          </button>
        )}
        <button type="button" onClick={onClose} aria-label="Fermer" className="grid h-10 w-10 place-items-center rounded-full hover:bg-white/10">
          <X size={21} />
        </button>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center px-2 pb-4 sm:px-16">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.img
            key={item.key}
            src={item.src}
            alt=""
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            drag={items.length > 1 ? 'x' : false}
            dragConstraints={{ left: 0, right: 0 }}
            onDragEnd={(_, info) => Math.abs(info.offset.x) > 80 && go(info.offset.x < 0 ? 1 : -1)}
            className="max-h-full max-w-full rounded-xl object-contain"
          />
        </AnimatePresence>
        {items.length > 1 && (
          <>
            <button type="button" onClick={() => go(-1)} aria-label="Photo précédente" className="absolute left-2 hidden h-12 w-12 place-items-center rounded-full bg-white/10 hover:bg-white/20 sm:grid">
              <ChevronLeft />
            </button>
            <button type="button" onClick={() => go(1)} aria-label="Photo suivante" className="absolute right-2 hidden h-12 w-12 place-items-center rounded-full bg-white/10 hover:bg-white/20 sm:grid">
              <ChevronRight />
            </button>
          </>
        )}
      </div>
      {item.caption && <p className="mx-auto max-w-2xl px-4 pb-5 text-center text-sm opacity-90">{item.caption}</p>}
    </motion.div>,
    document.body,
  )
}

export default function Photos() {
  const now = useNow()
  const posts = useDemo((s) => s.posts)
  const album = useDemo((s) => s.album)
  const friends = useDemo((s) => s.friends)
  const [tab, setTab] = useState('mine')
  const [viewing, setViewing] = useState(null)
  const [toDelete, setToDelete] = useState(null)
  const [busy, setBusy] = useState(false)
  const input = useRef(null)

  useEffect(() => {
    document.title = 'Photos · Kiff'
  }, [])

  // Photos des publications, aplaties : une entrée par image.
  const fromPosts = (filter) =>
    posts.filter(filter).flatMap((p) => p.photos.map((src, i) => ({ key: `${p.id}-${i}`, src, author: p.author, createdAt: p.createdAt, caption: p.text, source: 'post' })))

  const mine = [
    ...album.map((a) => ({ key: a.id, id: a.id, src: a.src, author: ME_KEY, createdAt: a.createdAt, source: 'album' })),
    ...fromPosts((p) => p.author === ME_KEY),
  ].sort((a, b) => b.createdAt - a.createdAt)
  const ofFriends = fromPosts((p) => friends.includes(p.author)).sort((a, b) => b.createdAt - a.createdAt)
  const items = tab === 'mine' ? mine : ofFriends

  const upload = async (files) => {
    const list = [...files].slice(0, 10)
    if (!list.length) return
    setBusy(true)
    try {
      const srcs = await Promise.all(list.map((f) => compressImage(f, 1280)))
      await addAlbumPhotos(srcs)
      setTab('mine')
      toast(srcs.length > 1 ? `${srcs.length} photos ajoutées` : 'Photo ajoutée')
    } catch (err) {
      toast(err.message, { tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Photos"
        subtitle="Votre album et les photos partagées par vos amis."
        action={
          <button
            type="button"
            onClick={() => input.current?.click()}
            disabled={busy}
            className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary disabled:opacity-60"
          >
            {busy ? <KiffLoader size={18} /> : <Upload size={18} />} Ajouter des photos
          </button>
        }
      />
      <input
        ref={input}
        type="file"
        accept={ACCEPTED_IMAGES}
        multiple
        hidden
        onChange={(e) => {
          upload(e.target.files)
          e.target.value = ''
        }}
      />
      <Tabs
        label="Albums"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'mine', label: 'Mes photos', count: mine.length },
          { id: 'friends', label: 'Photos de mes amis', count: ofFriends.length },
        ]}
      />

      {items.length === 0 ? (
        <Empty
          title={tab === 'mine' ? 'Votre album est vide' : 'Aucune photo d’amis'}
          text={tab === 'mine' ? `Ajoutez des photos ici ou publiez-en dans le fil (${MAX_PHOTOS} par publication).` : 'Les photos publiées par vos amis apparaîtront ici.'}
        />
      ) : (
        <ul className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          <AnimatePresence mode="popLayout">
            {items.map((it, i) => (
              <motion.li
                key={it.key}
                layout
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1, transition: { delay: Math.min(i, 12) * 0.025 } }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="group relative aspect-square overflow-hidden rounded-xl bg-surface-strong"
              >
                <button type="button" onClick={() => setViewing({ items, start: i })} aria-label={`Ouvrir la photo ${i + 1}`} className="absolute inset-0">
                  <img src={it.src} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                </button>
                {tab === 'friends' && (
                  <span className="pointer-events-none absolute bottom-1.5 left-1.5">
                    <Avatar person={person(it.author)} size="h-7 w-7" className="rounded-full ring-2 ring-white/80" />
                  </span>
                )}
                {it.source === 'album' && (
                  <button
                    type="button"
                    onClick={() => setToDelete(it)}
                    aria-label="Supprimer la photo"
                    className="absolute right-1.5 top-1.5 grid h-8 w-8 place-items-center rounded-full bg-black/55 text-white opacity-100 backdrop-blur transition hover:bg-black/75 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}

      <AnimatePresence>
        {viewing && (
          <Lightbox
            items={viewing.items}
            start={viewing.start}
            now={now}
            onClose={() => setViewing(null)}
            onDelete={(it) => setToDelete(it)}
          />
        )}
      </AnimatePresence>
      <ConfirmDialog
        open={toDelete !== null}
        onClose={() => setToDelete(null)}
        title="Supprimer cette photo ?"
        description="Elle sera retirée de votre album."
        onConfirm={() => {
          deleteAlbumPhoto(toDelete.id)
          setViewing(null)
          toast('Photo supprimée')
        }}
      />
    </>
  )
}
