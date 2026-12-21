import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Trash2, Upload } from 'lucide-react'
import KiffLoader from '../components/ui/KiffLoader'
import PageHeader, { Empty, Tabs } from '../components/app/PageHeader'
import Avatar from '../components/ui/Avatar'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import Lightbox from '../components/ui/Lightbox'
import { MAX_PHOTOS, ME_KEY, addAlbumPhotos, deleteAlbumPhoto, person, useDemo } from '../lib/store'
import { ACCEPTED_IMAGES, compressImage } from '../lib/images'
import { timeAgo } from '../lib/format'
import { toast, useNow } from '../lib/toast'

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
            items={viewing.items.map((it) => ({
              ...it,
              subtitle: `${timeAgo(it.createdAt, now)} · ${it.source === 'album' ? 'Album' : 'Publication'}`,
              deletable: it.source === 'album',
            }))}
            start={viewing.start}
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
