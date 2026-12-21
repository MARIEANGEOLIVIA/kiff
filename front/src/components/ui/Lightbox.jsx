import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronLeft, ChevronRight, Download, Trash2, X } from 'lucide-react'
import Avatar from './Avatar'
import { ME_KEY, person } from '../../lib/store'

/**
 * Visionneuse plein écran, partagée par le fil, l'album, le profil et les messages : flèches, Échap, glisser sur mobile.
 * items : [{ key, src, author?, subtitle?, caption?, deletable? }]. author = id d'un membre (avatar et nom en en-tête).
 */
export default function Lightbox({ items, start = 0, onClose, onDelete }) {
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
  const owner = item.author ? person(item.author) : null
  const position = items.length > 1 ? `${index + 1}/${items.length}` : ''
  const subtitle = [item.subtitle, position].filter(Boolean).join(' · ')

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
        {owner && <Avatar person={owner} size="h-9 w-9" />}
        <p className="flex-1 text-sm leading-tight">
          {owner && <span className="font-semibold">{item.author === ME_KEY ? 'Vous' : owner.name}</span>}
          {subtitle && <span className="block text-xs opacity-70">{subtitle}</span>}
        </p>
        <a href={item.src} download={`kiff-photo-${index + 1}`} target="_blank" rel="noreferrer" aria-label="Télécharger" className="grid h-10 w-10 place-items-center rounded-full hover:bg-white/10">
          <Download size={19} />
        </a>
        {item.deletable && onDelete && (
          <button type="button" onClick={() => onDelete(item)} aria-label="Supprimer la photo" className="grid h-10 w-10 place-items-center rounded-full hover:bg-white/10">
            <Trash2 size={19} />
          </button>
        )}
        <button type="button" onClick={onClose} aria-label="Fermer" className="grid h-10 w-10 place-items-center rounded-full hover:bg-white/10">
          <X size={21} />
        </button>
      </div>

      {/* Un clic sur le fond (hors de la photo) ferme la visionneuse. */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-2 pb-4 sm:px-16" onClick={(e) => e.target === e.currentTarget && onClose()}>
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
            <button type="button" onClick={() => go(-1)} aria-label="Photo précédente" className="absolute left-2 grid h-11 w-11 place-items-center rounded-full bg-white/10 hover:bg-white/20 sm:h-12 sm:w-12">
              <ChevronLeft />
            </button>
            <button type="button" onClick={() => go(1)} aria-label="Photo suivante" className="absolute right-2 grid h-11 w-11 place-items-center rounded-full bg-white/10 hover:bg-white/20 sm:h-12 sm:w-12">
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
