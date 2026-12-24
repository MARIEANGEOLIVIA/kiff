import { useRef, useState } from 'react'
import { motion } from 'motion/react'
import { Flag, MoreHorizontal, Pencil, SendHorizontal, Trash2 } from 'lucide-react'
import ExpandableText from '../ui/ExpandableText'
import Avatar from '../ui/Avatar'
import ProfileLink from '../ui/ProfileLink'
import Menu from '../ui/Menu'
import ConfirmDialog from '../ui/ConfirmDialog'
import { MAX_COMMENT_LENGTH, ME_KEY, addComment, deleteComment, editComment, person } from '../../lib/store'
import { timeAgo } from '../../lib/format'
import { useReport } from '../../lib/reportContext'
import { toast } from '../../lib/toast'
import { ReplyTag, ReplyingBanner } from './CommentReply'

function CommentForm({ initial = '', placeholder, submitLabel, onSubmit, onCancel, autoFocus = false, inputRef }) {
  const [text, setText] = useState(initial)
  const valid = text.trim().length > 0 && text.length <= MAX_COMMENT_LENGTH

  const submit = (e) => {
    e.preventDefault()
    if (!valid) return
    try {
      onSubmit(text)
      setText('')
    } catch (err) {
      toast(err.message, { tone: 'error' })
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-1 items-center gap-2">
      <label className="flex-1">
        <span className="sr-only">{placeholder}</span>
        <input
          ref={inputRef}
          autoFocus={autoFocus}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && onCancel?.()}
          maxLength={MAX_COMMENT_LENGTH}
          placeholder={placeholder}
          className="w-full rounded-full bg-surface-strong px-4 py-2.5 text-sm text-fg outline-none ring-primary/40 placeholder:text-muted/70 focus:ring-2"
        />
      </label>
      {onCancel && (
        <button type="button" onClick={onCancel} className="rounded-full px-3 py-2 text-xs font-medium text-muted hover:text-fg">
          Annuler
        </button>
      )}
      <button
        type="submit"
        disabled={!valid}
        aria-label={submitLabel}
        className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary text-on-primary transition disabled:opacity-40"
      >
        <SendHorizontal size={17} />
      </button>
    </form>
  )
}

function Comment({ postId, postAuthor, comment, now, onReply }) {
  const { reportContent } = useReport()
  const [editing, setEditing] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const author = person(comment.author)
  const mine = comment.author === ME_KEY
  // L'auteur de la publication peut aussi supprimer les commentaires reçus.
  const canDelete = mine || postAuthor === ME_KEY

  const items = [
    mine && { label: 'Modifier', icon: Pencil, onSelect: () => setEditing(true) },
    canDelete && { label: 'Supprimer', icon: Trash2, danger: true, onSelect: () => setConfirm(true) },
    !mine && {
      label: 'Signaler le commentaire',
      icon: Flag,
      danger: true,
      onSelect: () => reportContent({ type: 'COMMENT', id: comment.id, label: `le commentaire de ${author.first}`, author: { id: author.handle, handle: author.handle } }),
    },
  ].filter(Boolean)

  return (
    <motion.li
      id={`comment-${comment.id}`}
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className={`flex gap-2.5 rounded-2xl ${comment.replyTo ? 'ml-8' : ''}`}
    >
      <ProfileLink person={author} aria-label={`Profil de ${author.name}`}>
        <Avatar person={author} size="h-8 w-8" />
      </ProfileLink>
      {editing ? (
        <CommentForm
          autoFocus
          initial={comment.text}
          placeholder="Modifier le commentaire"
          submitLabel="Enregistrer le commentaire"
          onSubmit={(t) => {
            editComment(postId, comment.id, t)
            setEditing(false)
            toast('Commentaire modifié')
          }}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <div className="min-w-0 flex-1">
          <ReplyTag replyTo={comment.replyTo} />
          <div className="inline-block max-w-full rounded-2xl bg-surface-strong px-3.5 py-2">
            <ProfileLink person={author} className="block text-sm font-semibold text-fg hover:underline">{author.name}</ProfileLink>
            <ExpandableText text={comment.text} lines={4} className="text-sm text-fg" buttonClassName="text-xs text-muted hover:text-fg" />
          </div>
          <p className="mt-0.5 flex items-center gap-2 px-2 text-[11px] text-muted">
            <span>
              {timeAgo(comment.createdAt, now)}
              {comment.editedAt && ' · modifié'}
            </span>
            <button type="button" onClick={() => onReply(comment)} className="font-semibold hover:text-primary">
              Répondre
            </button>
          </p>
        </div>
      )}
      {!editing && <Menu label={`Options du commentaire de ${author.first}`} icon={MoreHorizontal} buttonClassName="h-8 w-8" items={items} />}
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Supprimer ce commentaire ?"
        description="Il disparaîtra définitivement de la publication."
        onConfirm={() => {
          deleteComment(postId, comment.id)
          toast('Commentaire supprimé')
        }}
      />
    </motion.li>
  )
}

export default function Comments({ post, now }) {
  const me = person(ME_KEY)
  const [replyTo, setReplyTo] = useState(null) // commentaire auquel on répond
  const input = useRef(null)
  const reply = (c) => {
    setReplyTo(c)
    input.current?.focus()
  }
  // L'original a pu être supprimé entre-temps.
  const target = replyTo && post.comments.find((c) => c.id === replyTo.id)
  return (
    <div className="mt-3 space-y-3 border-t border-line pt-3">
      {post.comments.length > 0 && (
        <ul className="space-y-3">
          {post.comments.map((c) => (
            <Comment key={c.id} postId={post.id} postAuthor={post.author} comment={c} now={now} onReply={reply} />
          ))}
        </ul>
      )}
      <div>
        <ReplyingBanner comment={target} onCancel={() => setReplyTo(null)} />
        <div className="flex items-center gap-2.5">
          <Avatar person={me} size="h-8 w-8" />
          <CommentForm
            autoFocus
            inputRef={input}
            placeholder={target ? `Répondre à ${target.author === ME_KEY ? 'vous-même' : person(target.author).first}…` : 'Écrire un commentaire…'}
            submitLabel={target ? 'Publier la réponse' : 'Publier le commentaire'}
            onSubmit={(t) => {
              addComment(post.id, t, target?.id ?? null)
              setReplyTo(null)
            }}
            onCancel={target ? () => setReplyTo(null) : undefined}
          />
        </div>
      </div>
    </div>
  )
}
