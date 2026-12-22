import { useRef, useState } from 'react'
import { Mic, Pause, Play, Send, Trash2 } from 'lucide-react'
import KiffLoader from '../ui/KiffLoader'
import { MAX_VOICE_SECONDS, clock } from '../../lib/voice'

/** Barre affichée pendant l'enregistrement, à la place de la zone de saisie. */
export function RecordingBar({ seconds, sending, onCancel, onSend }) {
  return (
    // min-w-0 + w-full : le texte du milieu rétrécit, les boutons (surtout Envoyer) restent toujours visibles.
    <div className="flex w-full min-w-0 items-center gap-2">
      <button type="button" onClick={onCancel} disabled={sending} aria-label="Supprimer la note vocale" className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-red-500 hover:bg-red-500/10 disabled:opacity-40">
        <Trash2 size={20} />
      </button>
      <div className="flex min-h-11 min-w-0 flex-1 items-center gap-2 overflow-hidden rounded-2xl border border-line bg-bg px-3 text-[15px]" role="status" aria-live="polite">
        <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-red-500" aria-hidden="true" />
        <span className="shrink-0 font-medium tabular-nums text-fg">{clock(seconds)}</span>
        <span className="min-w-0 truncate text-sm text-muted">
          {sending ? 'Envoi…' : <>Enregistrement<span className="hidden sm:inline"> · {clock(MAX_VOICE_SECONDS)} max</span></>}
        </span>
      </div>
      <button type="button" onClick={onSend} disabled={sending} aria-label="Envoyer la note vocale" title="Envoyer" className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-primary text-on-primary shadow-lg shadow-primary/30 disabled:opacity-60">
        {sending ? <KiffLoader size={18} /> : <Send size={20} />}
      </button>
    </div>
  )
}

export function MicButton({ onClick, disabled }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label="Enregistrer une note vocale" title="Note vocale" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary text-on-primary disabled:opacity-40">
      <Mic size={19} />
    </button>
  )
}

/** Lecteur d'une note vocale dans une bulle de message. */
export function VoicePlayer({ src, seconds, mine }) {
  const audio = useRef(null)
  const [playing, setPlaying] = useState(false)
  const [current, setCurrent] = useState(0)
  const [total, setTotal] = useState(seconds || 0)

  const toggle = () => {
    const a = audio.current
    if (!a) return
    if (a.paused) {
      // Une seule note à la fois.
      document.querySelectorAll('audio[data-voice]').forEach((el) => el !== a && el.pause())
      a.play().catch(() => {})
    } else a.pause()
  }

  const seek = (e) => {
    const a = audio.current
    if (!a || !total) return
    const box = e.currentTarget.getBoundingClientRect()
    a.currentTime = Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)) * total
  }

  const progress = total ? Math.min(100, (current / total) * 100) : 0

  return (
    <div className="flex w-60 max-w-full items-center gap-3 px-3 py-2.5">
      <audio
        ref={audio}
        data-voice
        src={src}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false)
          setCurrent(0)
        }}
        onTimeUpdate={(e) => setCurrent(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => Number.isFinite(e.currentTarget.duration) && setTotal(e.currentTarget.duration)}
      />
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? 'Pause' : 'Écouter la note vocale'}
        className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${mine ? 'bg-on-primary/20 text-on-primary' : 'bg-primary text-on-primary'}`}
      >
        {playing ? <Pause size={16} /> : <Play size={16} className="translate-x-px" />}
      </button>
      <div className="min-w-0 flex-1">
        <div role="slider" aria-label="Position dans la note vocale" aria-valuemin={0} aria-valuemax={Math.round(total)} aria-valuenow={Math.round(current)} tabIndex={-1} onClick={seek} className="relative h-6 cursor-pointer">
          <span className={`absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full ${mine ? 'bg-on-primary/30' : 'bg-line'}`} />
          <span className={`absolute left-0 top-1/2 h-1 -translate-y-1/2 rounded-full ${mine ? 'bg-on-primary' : 'bg-primary'}`} style={{ width: `${progress}%` }} />
        </div>
        <span className={`block text-[11px] tabular-nums ${mine ? 'text-on-primary/80' : 'text-muted'}`}>{clock(playing || current ? current : total)}</span>
      </div>
    </div>
  )
}
