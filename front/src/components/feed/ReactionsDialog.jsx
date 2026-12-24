import { useEffect, useState } from 'react'
import Modal from '../ui/Modal'
import Avatar from '../ui/Avatar'
import ProfileLink from '../ui/ProfileLink'
import KiffLoader from '../ui/KiffLoader'
import { apiGet } from '../../lib/api'
import { DEFAULT_AVATAR, ME_KEY, REACTIONS } from '../../lib/store'

const byType = Object.fromEntries(REACTIONS.map((r) => [r.type, r]))

/** Liste des personnes qui ont réagi à une publication : onglet « Tous » puis un onglet par réaction. */
export default function ReactionsDialog({ open, onClose, postId, counts }) {
  const [list, setList] = useState(null)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('all')

  useEffect(() => {
    if (!open) return undefined
    let alive = true
    apiGet(`/posts/${postId}/reactions`)
      .then((rows) => alive && setList(rows.map((r) => ({ ...r, person: { ...r.person, photo: r.person.photo || DEFAULT_AVATAR } }))))
      .catch((e) => alive && setError(e.message || 'Chargement impossible.'))
    return () => {
      alive = false
    }
  }, [open, postId])

  const types = REACTIONS.filter((r) => counts[r.type] > 0)
  const total = Object.values(counts).reduce((a, b) => a + b, 0)
  const shown = (list ?? []).filter((r) => tab === 'all' || r.type === tab)

  return (
    <Modal open={open} onClose={onClose} title="Réactions">
      <div role="tablist" aria-label="Filtrer par réaction" className="no-scrollbar -mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {[{ type: 'all', label: 'Tous', emoji: null }, ...types].map((r) => (
          <button
            key={r.type}
            type="button"
            role="tab"
            aria-selected={tab === r.type}
            aria-label={r.emoji ? r.label : undefined}
            onClick={() => setTab(r.type)}
            className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${
              tab === r.type ? 'bg-primary text-on-primary' : 'bg-surface text-muted hover:text-fg'
            }`}
          >
            {r.emoji ? <span className="text-base leading-none">{r.emoji}</span> : 'Tous'}
            <span>{r.type === 'all' ? total : counts[r.type]}</span>
          </button>
        ))}
      </div>

      {error ? (
        <p role="alert" className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-600">{error}</p>
      ) : !list ? (
        <div className="grid place-items-center py-10">
          <KiffLoader />
        </div>
      ) : (
        <ul className="max-h-[55svh] space-y-0.5 overflow-y-auto" data-lenis-prevent>
          {shown.map(({ person: p, type }) => {
            const me = p.id === ME_KEY
            return (
              <li key={p.id}>
                <ProfileLink person={p} onClick={onClose} className="flex items-center gap-3 rounded-xl px-2 py-2 transition hover:bg-surface">
                  <span className="relative">
                    <Avatar person={p} size="h-11 w-11" />
                    <span className="absolute -bottom-1 -right-1 grid h-6 w-6 place-items-center rounded-full border-2 border-bg bg-surface text-sm leading-none" aria-label={byType[type]?.label}>
                      {byType[type]?.emoji}
                    </span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-fg">{me ? 'Vous' : p.name}</span>
                    {p.handle && <span className="block truncate text-xs text-muted">@{p.handle}</span>}
                  </span>
                </ProfileLink>
              </li>
            )
          })}
          {shown.length === 0 && <li className="py-6 text-center text-sm text-muted">Aucune réaction.</li>}
        </ul>
      )}
    </Modal>
  )
}
