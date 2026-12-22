import { CornerDownRight, X } from 'lucide-react'
import { ME_KEY, person } from '../../lib/store'

/** Fait défiler jusqu'au commentaire d'origine et le met en évidence un instant. */
function jumpTo(id) {
  const el = id && document.getElementById(`comment-${id}`)
  if (!el) return
  el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  el.animate([{ backgroundColor: 'color-mix(in oklab, var(--color-primary) 18%, transparent)' }, { backgroundColor: 'transparent' }], { duration: 1600, easing: 'ease-out' })
}

/** « ↪ Réponse à Kofi » au-dessus d'une réponse ; un clic mène au commentaire d'origine (s'il existe encore). */
export function ReplyTag({ replyTo }) {
  if (!replyTo) return null
  const who = replyTo.author === ME_KEY ? 'vous' : person(replyTo.author).first
  return (
    <button
      type="button"
      onClick={() => jumpTo(replyTo.id)}
      disabled={!replyTo.id}
      className="mb-0.5 flex items-center gap-1 px-2 text-[11px] font-medium text-muted enabled:hover:text-primary"
      title={replyTo.id ? 'Voir le commentaire d’origine' : 'Commentaire d’origine supprimé'}
    >
      <CornerDownRight size={12} /> Réponse à {who}
    </button>
  )
}

/** Bandeau au-dessus du champ de saisie pendant une réponse : à qui l'on répond, et ✕ pour annuler. */
export function ReplyingBanner({ comment, onCancel }) {
  if (!comment) return null
  const who = comment.author === ME_KEY ? 'vous-même' : person(comment.author).first
  return (
    <div className="mb-2 flex items-center gap-2 rounded-xl bg-primary/10 px-3 py-1.5 text-xs text-fg">
      <CornerDownRight size={14} className="shrink-0 text-primary" />
      <span className="min-w-0 flex-1 truncate">
        Réponse à <strong>{who}</strong> : <span className="text-muted">{comment.text}</span>
      </span>
      <button type="button" onClick={onCancel} aria-label="Annuler la réponse" className="grid h-6 w-6 shrink-0 place-items-center rounded-full hover:bg-primary/15">
        <X size={14} />
      </button>
    </div>
  )
}
