import { useEffect, useRef, useState } from 'react'
import { Music, Pause, Play, Search, Upload, X } from 'lucide-react'
import KiffLoader from '../ui/KiffLoader'
import { ACCEPTED_AUDIO, MAX_AUDIO_MB, searchSongs, stopMusic, togglePlay, uploadSong, usePlayer } from '../../lib/music'

/** Pochette, ou une note de musique pour un fichier importé. */
function Cover({ music, size = 'h-11 w-11' }) {
  return music.cover ? (
    <img src={music.cover} alt="" className={`${size} shrink-0 rounded-lg object-cover`} />
  ) : (
    <span className={`${size} grid shrink-0 place-items-center rounded-lg bg-gradient-to-br from-grad-from via-grad-via to-grad-to text-white`}>
      <Music size={18} />
    </span>
  )
}

/** Bouton lecture / pause relié au lecteur partagé. */
function PlayButton({ url, className = '' }) {
  const player = usePlayer()
  const playing = player.url === url && player.playing
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        togglePlay(url)
      }}
      aria-label={playing ? 'Mettre en pause' : 'Écouter'}
      className={`grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary text-on-primary transition hover:scale-105 ${className}`}
    >
      {playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" className="ml-0.5" />}
    </button>
  )
}

/** Musique sous une publication : pochette, titre, artiste, lecture au toucher et progression. */
export function PostMusic({ music }) {
  const player = usePlayer()
  if (!music) return null
  const current = player.url === music.url
  return (
    <div className="mt-3 flex items-center gap-3 rounded-2xl border border-line bg-surface p-2 pr-3">
      <Cover music={music} />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 truncate text-sm font-semibold text-fg">
          <Music size={13} className="shrink-0 text-primary" /> <span className="truncate">{music.title}</span>
        </p>
        <p className="truncate text-xs text-muted">{music.artist || (music.source === 'upload' ? 'Musique importée' : '')}</p>
        <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-surface-strong">
          <span className="block h-full rounded-full bg-primary transition-[width] duration-200" style={{ width: `${current ? player.progress * 100 : 0}%` }} />
        </span>
      </div>
      <PlayButton url={music.url} />
    </div>
  )
}

/** Musique choisie dans le formulaire : écouter, changer, retirer. */
export function MusicChip({ music, onChange, onRemove }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-2 pr-2">
      <Cover music={music} size="h-10 w-10" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-fg">{music.title}</p>
        <p className="truncate text-xs text-muted">{music.artist || 'Musique importée'}</p>
      </div>
      <PlayButton url={music.url} className="h-9 w-9" />
      <button type="button" onClick={onChange} className="rounded-full px-2.5 py-1.5 text-xs font-semibold text-primary hover:bg-primary/10">
        Changer
      </button>
      <button type="button" onClick={onRemove} aria-label="Retirer la musique" className="grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-surface-strong hover:text-fg">
        <X size={16} />
      </button>
    </div>
  )
}

/** Panneau de choix (dans le formulaire) : recherche dans le catalogue (extraits de 30 s) ou import de son propre fichier audio. */
export function MusicPicker({ onClose, onPick }) {
  const [tab, setTab] = useState('search')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [uploading, setUploading] = useState(false)
  const fileInput = useRef(null)

  // Recherche au fil de la frappe (350 ms après la dernière touche) ; la requête précédente est annulée.
  useEffect(() => {
    if (tab !== 'search' || !query.trim()) return undefined
    const ctrl = new AbortController()
    const t = setTimeout(() => {
      setLoading(true)
      setError('')
      searchSongs(query, { signal: ctrl.signal })
        .then(setResults)
        .catch((e) => e.name !== 'AbortError' && setError(e.message || 'Recherche impossible.'))
        .finally(() => !ctrl.signal.aborted && setLoading(false))
    }, 350)
    return () => {
      clearTimeout(t)
      ctrl.abort()
    }
  }, [query, tab])

  const close = () => {
    stopMusic()
    onClose()
  }
  const pick = (m) => {
    stopMusic()
    onPick(m)
    onClose()
  }
  const onFile = async (file) => {
    if (!file) return
    setUploading(true)
    setError('')
    try {
      pick(await uploadSong(file))
    } catch (e) {
      setError(e.message || 'Import impossible.')
    } finally {
      setUploading(false)
    }
  }

  const tabs = [
    { id: 'search', label: 'Rechercher', icon: Search },
    { id: 'upload', label: 'Mon fichier', icon: Upload },
  ]

  return (
    <div className="rounded-2xl border border-line bg-bg p-3">
      <div className="mb-3 flex items-center justify-between">
        <p className="flex items-center gap-2 font-semibold text-fg"><Music size={17} className="text-primary" /> Ajouter une musique</p>
        <button type="button" onClick={close} aria-label="Fermer" className="grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-surface hover:text-fg"><X size={16} /></button>
      </div>
      <div role="tablist" className="mb-3 flex rounded-full bg-surface p-1">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => {
              setTab(id)
              setError('')
            }}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-sm font-semibold transition ${tab === id ? 'bg-primary text-on-primary' : 'text-muted hover:text-fg'}`}
          >
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>

      {tab === 'search' ? (
        <>
          <label className="flex items-center gap-2 rounded-full bg-surface px-4 py-2.5">
            <Search size={16} className="text-muted" />
            <span className="sr-only">Titre ou artiste</span>
            <input
              autoFocus
              value={query}
              onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
              onChange={(e) => {
                setQuery(e.target.value)
                if (!e.target.value.trim()) setResults([])
              }}
              placeholder="Titre ou artiste…"
              className="min-w-0 flex-1 bg-transparent text-fg outline-none placeholder:text-muted/70"
            />
            {loading && <KiffLoader size={16} />}
          </label>
          <ul className="mt-3 max-h-72 space-y-1 overflow-y-auto" data-lenis-prevent>
            {results.map((m) => (
              <li key={m.id} className="flex items-center gap-3 rounded-xl p-1.5 transition hover:bg-surface">
                <Cover music={m} />
                <button type="button" onClick={() => pick(m)} className="min-w-0 flex-1 text-left">
                  <span className="block truncate text-sm font-semibold text-fg">{m.title}</span>
                  <span className="block truncate text-xs text-muted">{m.artist}</span>
                </button>
                <PlayButton url={m.url} className="h-9 w-9 bg-surface-strong text-fg" />
                <button type="button" onClick={() => pick(m)} className="rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary">
                  Choisir
                </button>
              </li>
            ))}
            {!loading && query.trim() && !results.length && !error && <li className="py-6 text-center text-sm text-muted">Aucun titre trouvé.</li>}
            {!query.trim() && <li className="py-6 text-center text-sm text-muted">Cherchez un titre ou un artiste. Les extraits durent 30 secondes.</li>}
          </ul>
        </>
      ) : (
        <div className="rounded-2xl border-2 border-dashed border-line p-6 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-primary/10 text-primary">
            <Upload size={24} />
          </span>
          <p className="mt-3 font-semibold text-fg">Importer un fichier audio</p>
          <p className="mt-1 text-sm text-muted">MP3, M4A, OGG ou WAV · {MAX_AUDIO_MB} Mo maximum</p>
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInput.current?.click()}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary disabled:opacity-60"
          >
            {uploading ? <KiffLoader size={16} /> : <Upload size={16} />} {uploading ? 'Import…' : 'Choisir un fichier'}
          </button>
          <input
            ref={fileInput}
            type="file"
            accept={ACCEPTED_AUDIO}
            hidden
            onChange={(e) => {
              onFile(e.target.files?.[0])
              e.target.value = ''
            }}
          />
          <p className="mt-4 text-xs text-muted">Importez uniquement de la musique que vous avez le droit de partager.</p>
        </div>
      )}

      {error && <p role="alert" className="mt-3 rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-600">{error}</p>}
    </div>
  )
}
