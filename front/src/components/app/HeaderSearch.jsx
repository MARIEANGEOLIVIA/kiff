import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search } from 'lucide-react'
import { apiGet } from '../../lib/api'
import { DEFAULT_AVATAR } from '../../lib/store'
import Avatar from '../ui/Avatar'
import KiffLoader from '../ui/KiffLoader'

/** Recherche de membres dans l'en-tête : résultats en direct, flèches + Entrée pour ouvrir un profil. */
export default function HeaderSearch() {
  const navigate = useNavigate()
  const root = useRef(null)
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  // Résultats rangés avec le terme cherché : un terme sans réponse encore affiche le chargement.
  const [found, setFound] = useState({ term: '', list: [] })
  const [active, setActive] = useState(0)
  const term = q.trim()
  const results = found.term === term ? found.list : null

  useEffect(() => {
    if (!term) return undefined
    let alive = true
    const timer = setTimeout(() => {
      apiGet(`/users/search?q=${encodeURIComponent(term)}&limit=8`)
        .then((list) => {
          if (!alive) return
          setFound({ term, list: list.map((p) => ({ ...p, photo: p.photo || DEFAULT_AVATAR })) })
          setActive(0)
        })
        .catch(() => alive && setFound({ term, list: [] }))
    }, 250)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [term])

  useEffect(() => {
    const close = (e) => root.current && !root.current.contains(e.target) && setOpen(false)
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [])

  const go = (p) => {
    setOpen(false)
    setQ('')
    navigate(`/profil/${p.handle}`)
  }

  const onKey = (e) => {
    if (e.key === 'Escape') return setOpen(false)
    if (!results?.length) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((i) => (i + 1) % results.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => (i - 1 + results.length) % results.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      go(results[active])
    }
  }

  return (
    <div ref={root} className="relative ml-2 hidden flex-1 md:block">
      <label className="flex items-center gap-2 rounded-xl bg-surface px-3 py-2 text-sm text-muted">
        <Search size={16} aria-hidden="true" />
        <span className="sr-only">Rechercher des membres</span>
        <input
          type="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKey}
          maxLength={60}
          role="combobox"
          aria-expanded={open && !!term}
          aria-controls="header-search-results"
          aria-autocomplete="list"
          placeholder="Rechercher des personnes…"
          className="w-full bg-transparent text-fg outline-none placeholder:text-muted/70"
        />
      </label>
      {open && term && (
        <div id="header-search-results" role="listbox" aria-label="Résultats de la recherche" className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-2xl border border-line bg-bg p-1.5 shadow-2xl shadow-black/15">
          {results === null ? (
            <div className="flex justify-center py-5"><KiffLoader size={20} /></div>
          ) : results.length === 0 ? (
            <p className="px-3 py-4 text-center text-sm text-muted">Aucun membre trouvé pour « {term} ».</p>
          ) : (
            results.map((p, i) => (
              <button
                key={p.id}
                type="button"
                role="option"
                aria-selected={i === active}
                onMouseEnter={() => setActive(i)}
                onClick={() => go(p)}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left ${i === active ? 'bg-surface' : ''}`}
              >
                <Avatar person={p} size="h-9 w-9" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-fg">{p.name}</span>
                  <span className="block truncate text-xs text-muted">@{p.handle}{p.city ? ` · ${p.city}` : ''}</span>
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  )
}
