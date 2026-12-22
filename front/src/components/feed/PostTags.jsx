import { useMemo, useState } from 'react'
import { Check, Search, Users, X } from 'lucide-react'
import Avatar from '../ui/Avatar'
import ProfileLink from '../ui/ProfileLink'
import { ME_KEY, person, useDemo } from '../../lib/store'

const SHOWN = 3
const NONE = []

/** « Avec Kofi, Awa et 2 autres » en bas d'une publication ; « autres » déplie la liste complète. */
export function TaggedLine({ tags }) {
  const [all, setAll] = useState(false)
  if (!tags?.length) return null
  const people = tags.map((key) => (key === ME_KEY ? { key, ...person(ME_KEY), name: 'vous' } : { key, ...person(key) }))
  const shown = all ? people : people.slice(0, SHOWN)
  const rest = people.length - shown.length
  return (
    <p className="mt-3 flex flex-wrap items-center gap-x-1 text-sm text-muted">
      <Users size={15} className="mr-0.5 shrink-0 text-primary" />
      Avec
      {shown.map((p, i) => (
        <span key={p.key}>
          <ProfileLink person={p} className="font-semibold text-fg hover:underline">
            {p.name}
          </ProfileLink>
          {i < shown.length - 2 || (i === shown.length - 2 && rest > 0) ? ',' : i === shown.length - 2 ? ' et' : ''}
        </span>
      ))}
      {rest > 0 && (
        <>
          et
          <button type="button" onClick={() => setAll(true)} className="font-semibold text-fg hover:underline">
            {rest} autre{rest > 1 ? 's' : ''}
          </button>
        </>
      )}
    </p>
  )
}

/**
 * Choix d'amis (identification dans une publication, membres d'un groupe) : recherche, cases à cocher.
 * `exclude` : amis à ne pas proposer (déjà membres, par exemple).
 */
export function TagPicker({ value, onChange, onClose, exclude = NONE, autoFocus = true, emptyText = 'Ajoutez des amis pour pouvoir les identifier.' }) {
  const friends = useDemo((s) => s.friends)
  const [query, setQuery] = useState('')
  const list = useMemo(() => {
    const q = query.trim().toLowerCase()
    return friends
      .filter((key) => !exclude.includes(key))
      .map((key) => ({ key, ...person(key) }))
      .filter((p) => !q || p.name?.toLowerCase().includes(q) || p.handle?.toLowerCase().includes(q))
      .sort((a, b) => (a.name ?? '').localeCompare(b.name ?? ''))
  }, [friends, query, exclude])
  const toggle = (key) => onChange(value.includes(key) ? value.filter((k) => k !== key) : [...value, key])

  return (
    <div className="rounded-xl border border-line bg-bg p-2">
      <div className="mb-2 flex items-center gap-2">
        <label className="flex flex-1 items-center gap-2 rounded-full bg-surface px-3 py-2">
          <Search size={15} className="text-muted" />
          <span className="sr-only">Rechercher un ami</span>
          <input
            autoFocus={autoFocus}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && onClose && (e.stopPropagation(), onClose())}
            placeholder="Rechercher un ami…"
            className="min-w-0 flex-1 bg-transparent text-sm text-fg outline-none placeholder:text-muted/70"
          />
        </label>
        {onClose && (
          <button type="button" onClick={onClose} className="rounded-full px-3 py-2 text-xs font-semibold text-primary hover:bg-primary/10">
            OK
          </button>
        )}
      </div>
      {friends.length === 0 ? (
        <p className="px-2 py-4 text-center text-sm text-muted">{emptyText}</p>
      ) : (
        <ul className="max-h-52 space-y-0.5 overflow-y-auto" data-lenis-prevent>
          {list.map((p) => {
            const on = value.includes(p.key)
            return (
              <li key={p.key}>
                <button
                  type="button"
                  onClick={() => toggle(p.key)}
                  aria-pressed={on}
                  className={`flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm transition hover:bg-surface ${on ? 'bg-primary/10' : ''}`}
                >
                  <Avatar person={p} size="h-8 w-8" />
                  <span className="min-w-0 flex-1 truncate">
                    <span className="font-medium text-fg">{p.name}</span> <span className="text-muted">@{p.handle}</span>
                  </span>
                  <span className={`grid h-5 w-5 place-items-center rounded-full border ${on ? 'border-primary bg-primary text-on-primary' : 'border-line'}`}>
                    {on && <Check size={13} />}
                  </span>
                </button>
              </li>
            )
          })}
          {list.length === 0 && <li className="px-2 py-3 text-center text-sm text-muted">Aucun ami ne correspond.</li>}
        </ul>
      )}
    </div>
  )
}

/** Puces des amis choisis (formulaire), chacune retirable. */
export function TagChips({ value, onChange }) {
  if (!value.length) return null
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-sm">
      <span className="text-muted">Avec</span>
      {value.map((key) => {
        const p = person(key)
        return (
          <span key={key} className="flex items-center gap-1 rounded-full bg-primary/10 py-0.5 pl-1 pr-1.5 text-fg">
            <Avatar person={p} size="h-5 w-5" />
            {p.first ?? p.name}
            <button type="button" onClick={() => onChange(value.filter((k) => k !== key))} aria-label={`Retirer ${p.name}`} className="grid h-4 w-4 place-items-center rounded-full hover:bg-primary/20">
              <X size={11} />
            </button>
          </span>
        )
      })}
    </div>
  )
}
