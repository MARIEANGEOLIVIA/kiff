import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Bookmark, Flag, Heart, Link2, MessageCircle, MoreHorizontal, Pencil, Repeat2, Send, SmilePlus, Trash2, UserMinus, UserX } from 'lucide-react'
import Avatar from '../ui/Avatar'
import ExpandableText from '../ui/ExpandableText'
import ProfileLink from '../ui/ProfileLink'
import Menu from '../ui/Menu'
import ConfirmDialog from '../ui/ConfirmDialog'
import Modal from '../ui/Modal'
import ShareDialog from './ShareDialog'
import Lightbox from '../ui/Lightbox'
import Composer from './Composer'
import Comments from './Comments'
import { TaggedLine } from './PostTags'
import { ME_KEY, REACTIONS, deletePost, person, react, repostPost, toggleSave, untagMe } from '../../lib/store'
import { formatCount, timeAgo } from '../../lib/format'
import { useReport } from '../../lib/reportContext'
import { toast } from '../../lib/toast'
import { PostMusic } from './PostMusic'
import ReactionsDialog from './ReactionsDialog'

const byType = Object.fromEntries(REACTIONS.map((r) => [r.type, r]))

/** Bouton « J'adore » + palette de réactions (survol, appui long ou bouton dédié). */
function ReactionBar({ post }) {
  const [open, setOpen] = useState(false)
  const timer = useRef(null)
  const root = useRef(null)
  const current = post.myReaction ? byType[post.myReaction] : null

  useEffect(() => {
    if (!open) return undefined
    const onDown = (e) => !root.current?.contains(e.target) && setOpen(false)
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  useEffect(() => () => clearTimeout(timer.current), [])

  const pick = (type) => {
    react(post.id, type)
    setOpen(false)
  }
  const openSoon = () => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setOpen(true), 450)
  }
  const cancel = () => clearTimeout(timer.current)
  // Petit délai avant fermeture : la souris peut traverser l'espace entre le bouton et la barre.
  const closeSoon = () => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setOpen(false), 250)
  }

  return (
    <div ref={root} className="relative flex items-center" onMouseEnter={openSoon} onMouseLeave={closeSoon}>
      <motion.button
        type="button"
        whileTap={{ scale: 0.85 }}
        onClick={() => pick(current ? current.type : 'love')}
        onTouchStart={openSoon}
        onTouchEnd={cancel}
        aria-pressed={Boolean(current)}
        aria-label={current ? `Retirer la réaction ${current.label}` : 'J’adore'}
        className={`flex items-center gap-1.5 rounded-full px-3 py-2 font-medium transition hover:bg-surface-strong ${current ? 'text-primary' : ''}`}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={current?.type ?? 'none'}
            initial={{ scale: 0.3, rotate: -30 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 500, damping: 15 }}
            className="grid h-5 w-5 place-items-center text-[17px] leading-none"
          >
            {current ? current.emoji : <Heart size={19} />}
          </motion.span>
        </AnimatePresence>
        <span className="hidden sm:inline">{current ? current.label : 'J’adore'}</span>
      </motion.button>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Choisir une réaction"
        aria-expanded={open}
        className="grid h-9 w-8 place-items-center rounded-full transition hover:bg-surface-strong"
      >
        <SmilePlus size={17} />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="toolbar"
            aria-label="Réactions"
            initial={{ opacity: 0, y: 10, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.95 }}
            className="absolute bottom-11 left-0 z-20 flex gap-1 rounded-full border border-line bg-bg p-1.5 shadow-2xl shadow-black/20 after:absolute after:inset-x-0 after:-bottom-3 after:h-3 after:content-['']"
          >
            {REACTIONS.map((r, i) => (
              <motion.button
                key={r.type}
                type="button"
                onClick={() => pick(r.type)}
                aria-label={r.label}
                title={r.label}
                aria-pressed={post.myReaction === r.type}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0, transition: { delay: i * 0.03 } }}
                whileHover={{ scale: 1.35, y: -4 }}
                whileTap={{ scale: 0.9 }}
                className={`grid h-10 w-10 place-items-center rounded-full text-2xl ${post.myReaction === r.type ? 'bg-primary/15' : ''}`}
              >
                {r.emoji}
              </motion.button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/** Photos d'une publication : un appui ouvre la visionneuse plein écran. */
function Photos({ post }) {
  const [open, setOpen] = useState(null)
  const { photos } = post
  if (!photos.length) return null
  const n = photos.length
  const layout = n === 1 ? 'max-h-[30rem]' : n === 2 ? 'h-72 grid-cols-2' : 'h-80 grid-cols-2 grid-rows-2'
  return (
    <>
      <div className={`mt-3 grid gap-1.5 overflow-hidden rounded-2xl ${layout}`}>
        {photos.map((src, i) => (
          <button
            type="button"
            key={`${i}-${src.slice(-24)}`}
            onClick={() => setOpen(i)}
            aria-label={`Voir la photo ${i + 1} en grand`}
            className={`relative block cursor-zoom-in overflow-hidden bg-surface-strong ${n === 3 && i === 0 ? 'row-span-2' : ''}`}
          >
            {n === 1 ? (
              <img src={src} alt="" loading="lazy" decoding="async" className="max-h-[30rem] w-full object-cover" />
            ) : (
              <img src={src} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
            )}
          </button>
        ))}
      </div>
      <AnimatePresence>
        {open !== null && (
          <Lightbox
            items={photos.map((src, i) => ({ key: `${post.id}-${i}`, src, author: post.author, caption: post.text }))}
            start={open}
            onClose={() => setOpen(null)}
          />
        )}
      </AnimatePresence>
    </>
  )
}

/** « Republier » : la publication d'un membre (qui l'autorise) dans mon fil, avec mes propres mots au-dessus. */
function RepostDialog({ open, onClose, post }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    setBusy(true)
    try {
      await repostPost(post.repostOf?.id ?? post.id, text)
      toast('Publication republiée dans votre fil')
      setText('')
      onClose()
    } catch (e) {
      toast(e.message, { tone: 'error' })
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal open={open} onClose={onClose} title="Republier" description={`La publication de ${person(post.repostOf?.author ?? post.author).first} apparaîtra dans votre fil, à son nom.`}>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={2000}
        rows={3}
        placeholder="Dites-en un mot (facultatif)"
        className="w-full resize-none rounded-xl border border-line bg-surface px-3 py-2 text-sm text-fg outline-none focus:border-primary"
      />
      <div className="mt-3 flex justify-end gap-2">
        <button type="button" onClick={onClose} className="rounded-full px-4 py-2 text-sm font-medium text-muted hover:bg-surface-strong">Annuler</button>
        <button type="button" disabled={busy} onClick={submit} className="flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-on-primary disabled:opacity-60">
          <Repeat2 size={16} /> {busy ? 'Republication…' : 'Republier'}
        </button>
      </div>
    </Modal>
  )
}

export default function PostCard({ post, now, index = 0, highlight = false, openComments = false }) {
  const { reportContent } = useReport()
  // Ouverte depuis une notification de commentaire : la discussion est déjà dépliée.
  const [showComments, setShowComments] = useState(openComments)
  const [editing, setEditing] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [showReactions, setShowReactions] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [reposting, setReposting] = useState(false)
  const author = person(post.author)
  const original = post.repostOf ? person(post.repostOf.author) : null
  const mine = post.author === ME_KEY

  const total = Object.values(post.reactions).reduce((a, b) => a + b, 0)
  const top = Object.entries(post.reactions)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([t]) => byType[t]?.emoji)

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/post/${post.id}`)
      toast('Lien copié')
    } catch {
      toast('Impossible de copier le lien.', { tone: 'error' })
    }
  }

  const save = () => {
    toggleSave(post.id)
    toast(post.saved ? 'Retirée des enregistrements' : 'Publication enregistrée')
  }

  // Une republication garde les photos et la musique de l'original : elle ne passe pas par l'éditeur.
  const items = mine
    ? [
        !post.repostOf && { label: 'Modifier', icon: Pencil, onSelect: () => setEditing(true) },
        post.canShare && { label: 'Partager à un ami', icon: Send, onSelect: () => setSharing(true) },
        { label: 'Copier le lien', icon: Link2, onSelect: copyLink },
        { label: 'Supprimer', icon: Trash2, danger: true, onSelect: () => setConfirm(true) },
      ].filter(Boolean)
    : [
        post.canRepost && { label: 'Republier dans mon fil', icon: Repeat2, onSelect: () => setReposting(true) },
        post.canShare && { label: 'Partager à un ami', icon: Send, onSelect: () => setSharing(true) },
        { label: post.saved ? 'Retirer des enregistrements' : 'Enregistrer', icon: Bookmark, onSelect: save },
        { label: 'Copier le lien', icon: Link2, onSelect: copyLink },
        post.tags?.includes(ME_KEY) && {
          label: 'Retirer mon identification',
          icon: UserMinus,
          onSelect: () => untagMe(post.id).then(() => toast('Identification retirée'), (err) => toast(err.message, { tone: 'error' })),
        },
        {
          label: 'Signaler la publication',
          icon: Flag,
          danger: true,
          onSelect: () => reportContent({ type: 'POST', id: post.id, label: `la publication de ${author.first}`, author: { id: author.handle, handle: author.handle } }),
        },
        {
          label: `Signaler @${author.handle}`,
          icon: UserX,
          danger: true,
          onSelect: () => reportContent({ type: 'USER', id: author.handle, handle: author.handle, label: `le compte @${author.handle}` }),
        },
      ].filter(Boolean)

  return (
    <motion.article
      layout="position"
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.2 } }}
      transition={{ delay: Math.min(index, 4) * 0.06 }}
      id={`post-${post.id}`}
      className={`scroll-mt-24 rounded-[1.5rem] border bg-surface p-4 sm:p-5 ${highlight ? 'border-primary ring-2 ring-primary/40' : 'border-line'}`}
    >
      <header className="flex items-center gap-3">
        <ProfileLink person={author} aria-label={`Profil de ${author.name}`}>
          <Avatar person={author} size="h-11 w-11" />
        </ProfileLink>
        <div className="min-w-0 flex-1 leading-tight">
          <ProfileLink person={author} className="block truncate font-semibold text-fg hover:underline">{author.name}</ProfileLink>
          <p className="text-xs text-muted">
            @{author.handle} · {timeAgo(post.createdAt, now)}
            {post.editedAt && ' · modifiée'}
          </p>
        </div>
        <Menu label={`Options de la publication de ${author.first}`} icon={MoreHorizontal} items={items} />
      </header>

      {post.text && <ExpandableText text={post.text} className="mt-3 text-[15px] text-fg" />}
      {original ? (
        // Republication : l'original, au nom de son auteur, dans un cadre.
        <div className="mt-3 rounded-2xl border border-line p-3">
          <p className="flex items-center gap-1.5 text-xs text-muted">
            <Repeat2 size={14} /> Republiée de{' '}
            <ProfileLink person={original} className="font-semibold text-fg hover:underline">{original.name}</ProfileLink>
          </p>
          {post.repostOf.text && <ExpandableText text={post.repostOf.text} className="mt-2 text-[15px] text-fg" />}
          <Photos post={post} />
          <PostMusic music={post.music} />
        </div>
      ) : (
        <>
          <Photos post={post} />
          <PostMusic music={post.music} />
        </>
      )}
      <TaggedLine tags={post.tags} />

      {(total > 0 || post.comments.length > 0) && (
        <div className="mt-3 flex items-center justify-between px-1 text-sm text-muted">
          {total > 0 ? (
            <button
              type="button"
              onClick={() => setShowReactions(true)}
              aria-label={`Voir les ${total} réaction${total > 1 ? 's' : ''}`}
              className="flex items-center gap-1.5 rounded-full py-0.5 pr-1 hover:underline"
            >
              <span className="flex -space-x-1 text-[15px]">{top.map((e) => <span key={e}>{e}</span>)}</span>
              {formatCount(total)}
            </button>
          ) : (
            <span />
          )}
          {post.comments.length > 0 && (
            <button type="button" onClick={() => setShowComments((v) => !v)} className="hover:underline">
              {post.comments.length} commentaire{post.comments.length > 1 ? 's' : ''}
            </button>
          )}
        </div>
      )}

      <ReactionsDialog open={showReactions} onClose={() => setShowReactions(false)} postId={post.id} counts={post.reactions} />

      <footer className="mt-2 flex items-center gap-1 border-t border-line pt-2 text-sm text-muted">
        <ReactionBar post={post} />
        <button
          type="button"
          onClick={() => setShowComments((v) => !v)}
          aria-expanded={showComments}
          className="flex items-center gap-1.5 rounded-full px-3 py-2 font-medium transition hover:bg-surface-strong"
        >
          <MessageCircle size={19} /> <span className="hidden sm:inline">Commenter</span>
        </button>
        {post.canRepost && (
          <button type="button" onClick={() => setReposting(true)} aria-label="Republier" className="rounded-full px-3 py-2 transition hover:bg-surface-strong">
            <Repeat2 size={19} />
          </button>
        )}
        {post.canShare && (
          <button type="button" onClick={() => setSharing(true)} aria-label="Partager à un ami" className="rounded-full px-3 py-2 transition hover:bg-surface-strong">
            <Send size={19} />
          </button>
        )}
        <motion.button
          type="button"
          whileTap={{ scale: 0.85 }}
          onClick={save}
          aria-pressed={post.saved}
          aria-label={post.saved ? 'Retirer des enregistrements' : 'Enregistrer'}
          className={`ml-auto rounded-full px-3 py-2 transition hover:bg-surface-strong ${post.saved ? 'text-primary' : ''}`}
        >
          <Bookmark size={19} className={post.saved ? 'fill-current' : ''} />
        </motion.button>
      </footer>

      <AnimatePresence initial={false}>
        {showComments && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <Comments post={post} now={now} />
          </motion.div>
        )}
      </AnimatePresence>

      <ShareDialog open={sharing} onClose={() => setSharing(false)} kind="post" id={post.repostOf?.id ?? post.id} />
      {post.canRepost && <RepostDialog open={reposting} onClose={() => setReposting(false)} post={post} />}
      {mine && <Composer open={editing} onClose={() => setEditing(false)} post={post} />}
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Supprimer la publication ?"
        description="Elle sera retirée de votre profil et du fil de vos amis, avec ses commentaires."
        onConfirm={() => {
          deletePost(post.id)
          toast('Publication supprimée')
        }}
      />
    </motion.article>
  )
}
