import { useState } from 'react'
import { Check, Search, Send } from 'lucide-react'
import Modal from '../ui/Modal'
import Avatar from '../ui/Avatar'
import { person, useDemo } from '../../lib/store'
import { shareTo } from '../../lib/messages'
import { toast } from '../../lib/toast'

const WHAT = { post: 'cette publication', loop: 'ce loop', story: 'cette story' }

/**
 * « Partager » : envoie une publication, un loop ou une story à un ou plusieurs amis, en message,
 * avec un mot facultatif. Seulement si c'est le mien ou si son auteur l'autorise (canShare).
 */
export default function ShareDialog({ open, onClose, kind, id }) {
  return (
    <Modal open={open} onClose={onClose} title="Partager" description={`Envoyer ${WHAT[kind]} à un ami, en message.`}>
      {open && <SharePicker key={`${kind}-${id}`} kind={kind} id={id} />}
    </Modal>
  )
}

function SharePicker({ kind, id }) {
  const friends = useDemo((s) => s.friends)
  const [query, setQuery] = useState('')
  const [text, setText] = useState('')
  // Par ami : 'sending' | 'sent'.
  const [status, setStatus] = useState({})

  const q = query.trim().toLowerCase()
  const list = friends.map(person).filter((p) => !q || p.name.toLowerCase().includes(q) || p.handle?.toLowerCase().includes(q))

  const send = async (friend) => {
    setStatus((s) => ({ ...s, [friend.id]: 'sending' }))
    try {
      await shareTo(friend.id, { kind, id, text })
      setStatus((s) => ({ ...s, [friend.id]: 'sent' }))
    } catch (e) {
      setStatus((s) => ({ ...s, [friend.id]: undefined }))
      toast(e.message || 'Envoi impossible.', { tone: 'error' })
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={2000}
        placeholder="Ajouter un mot (facultatif)"
        className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-fg outline-none focus:border-primary"
      />
      <label className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-sm text-muted focus-within:border-primary">
        <Search size={16} />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher un ami" className="w-full bg-transparent text-fg outline-none" />
      </label>
      {friends.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">Ajoutez des amis pour leur partager du contenu.</p>
      ) : (
        <ul className="max-h-80 overflow-y-auto">
          {list.map((p) => {
            const st = status[p.id]
            return (
              <li key={p.id} className="flex items-center gap-3 py-2">
                <Avatar person={p} size="h-10 w-10" />
                <div className="min-w-0 flex-1 leading-tight">
                  <p className="truncate font-medium text-fg">{p.name}</p>
                  <p className="truncate text-xs text-muted">@{p.handle}</p>
                </div>
                <button
                  type="button"
                  disabled={Boolean(st)}
                  onClick={() => send(p)}
                  className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold transition ${
                    st === 'sent' ? 'bg-surface-strong text-muted' : 'bg-primary text-on-primary hover:opacity-90'
                  } disabled:cursor-default`}
                >
                  {st === 'sent' ? <><Check size={15} /> Envoyé</> : <><Send size={15} /> {st === 'sending' ? 'Envoi…' : 'Envoyer'}</>}
                </button>
              </li>
            )
          })}
          {list.length === 0 && <li className="py-6 text-center text-sm text-muted">Aucun ami trouvé.</li>}
        </ul>
      )}
    </div>
  )
}
