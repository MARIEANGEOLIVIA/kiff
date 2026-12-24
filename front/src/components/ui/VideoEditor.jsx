import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'motion/react'
import { Check, Crop, FlipHorizontal2, Gauge, Pause, Play, RotateCcw, RotateCw, Scissors, Smile, Sparkles, Volume2, VolumeX, X } from 'lucide-react'
import KiffLoader from './KiffLoader'
import { CROP_ASPECTS, EMPTY_VIDEO_EDIT, MIN_LENGTH, SPEEDS, STICKER_VIDEO_EDIT, VIDEO_FILTERS } from '../../lib/videoEdit'
import { StickerOverlay, StickerTools } from './StickerLayer'
import { renderStickerLayer } from '../../lib/stickerLayer'

const fmt = (t) => {
  const s = Math.max(0, t)
  return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`
}

/**
 * Lecture d'une vidéo avec ses modifications simulées dans le navigateur (coupe, vitesse, rotation,
 * miroir, cadre 9:16 ou carré, filtre, son). Le cadre prend la place donnée par `box` ({ w, h } en px).
 *
 * edit.crop (« Rogner ») : format du cadre, zoom et point de la vidéo au centre. Avec `cropping`, on fait glisser
 * la vidéo dans le cadre (onCrop({ x, y })) ; onCropRect reçoit la zone gardée, en pixels de la vidéo tournée.
 */
export function EditedVideo({ src, edit, box, playing = true, onMeta, onTime, onRatio, cropping = false, onCrop, onCropRect, className = '', children }) {
  const video = useRef(null)
  const drag = useRef(null)
  const [dims, setDims] = useState(null)
  const turned = edit.rotate % 180 !== 0
  const natural = dims ? (turned ? dims.h / dims.w : dims.w / dims.h) : 9 / 16
  const crop = edit.crop
  const ratio = crop ? (crop.aspect ?? natural) : edit.square ? 1 : edit.fill ? 9 / 16 : natural
  const fit = box ? Math.min(box.w / ratio, box.h) : 0
  const frame = { w: fit * ratio, h: fit }

  useEffect(() => {
    if (dims) onRatio?.(ratio)
  }, [dims, ratio, onRatio])

  useEffect(() => {
    const v = video.current
    if (!v) return
    v.playbackRate = edit.speed
  }, [edit.speed, dims])

  useEffect(() => {
    const v = video.current
    if (!v || !dims) return
    if (playing) v.play().catch(() => {})
    else v.pause()
  }, [playing, dims])

  // Revient au début de la coupe quand elle change ou quand la lecture la dépasse.
  useEffect(() => {
    const v = video.current
    if (v && dims && (v.currentTime < edit.start || (edit.end != null && v.currentTime > edit.end))) v.currentTime = edit.start
  }, [edit.start, edit.end, dims])

  const onTimeUpdate = () => {
    const v = video.current
    if (!v) return
    const end = edit.end ?? v.duration
    if (v.currentTime >= end - 0.05 || v.currentTime < edit.start - 0.2) v.currentTime = edit.start
    onTime?.(v.currentTime)
  }

  // Taille affichée (après rotation) qui couvre le cadre ; avant rotation, un quart de tour en inverse les côtés.
  const shown = dims ? { w: turned ? dims.h : dims.w, h: turned ? dims.w : dims.h } : frame
  const scale = (Math.max(frame.w / shown.w, frame.h / shown.h) || 1) * (crop?.zoom ?? 1)
  const size = turned ? { w: shown.h * scale, h: shown.w * scale } : { w: shown.w * scale, h: shown.h * scale }
  // Vidéo affichée (après rotation) et point mis au centre du cadre, gardé assez loin des bords pour la couvrir.
  const disp = { w: shown.w * scale, h: shown.h * scale }
  const clamp = (v, part) => Math.min(Math.max(v, part / 2), 1 - part / 2)
  const cx = clamp(crop?.x ?? 0.5, disp.w ? frame.w / disp.w : 1)
  const cy = clamp(crop?.y ?? 0.5, disp.h ? frame.h / disp.h : 1)
  const shift = { x: (0.5 - cx) * disp.w, y: (0.5 - cy) * disp.h }

  // Zone gardée, en pixels de la vidéo tournée (seulement si le navigateur a pu lire sa taille).
  const real = dims?.real
  const rect = crop && real && frame.w
    ? (() => {
        const w = Math.min(shown.w, Math.round(frame.w / scale))
        const h = Math.min(shown.h, Math.round(frame.h / scale))
        return {
          x: Math.min(Math.max(0, Math.round(cx * shown.w - w / 2)), shown.w - w),
          y: Math.min(Math.max(0, Math.round(cy * shown.h - h / 2)), shown.h - h),
          w,
          h,
        }
      })()
    : null
  const rectKey = rect ? `${rect.x},${rect.y},${rect.w},${rect.h}` : ''
  useEffect(() => {
    onCropRect?.(rectKey ? Object.fromEntries(['x', 'y', 'w', 'h'].map((k, i) => [k, Number(rectKey.split(',')[i])])) : null)
  }, [rectKey, onCropRect])

  const startDrag = (e) => {
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { px: e.clientX, py: e.clientY, x: cx, y: cy }
  }
  const moveDrag = (e) => {
    const d = drag.current
    if (!d || !disp.w) return
    onCrop?.({ x: clamp(d.x - (e.clientX - d.px) / disp.w, frame.w / disp.w), y: clamp(d.y - (e.clientY - d.py) / disp.h, frame.h / disp.h) })
  }
  const endDrag = () => {
    drag.current = null
  }

  return (
    <div className={`relative overflow-hidden rounded-lg bg-black ${className}`} style={{ width: frame.w, height: frame.h, containerType: 'inline-size' }}>
      <video
        ref={video}
        src={src}
        muted={edit.muted}
        playsInline
        loop
        onLoadedMetadata={(e) => {
          const v = e.currentTarget
          setDims({ w: v.videoWidth || 9, h: v.videoHeight || 16, real: Boolean(v.videoWidth && v.videoHeight) })
          onMeta?.(v.duration)
        }}
        onTimeUpdate={onTimeUpdate}
        className="absolute left-1/2 top-1/2 max-w-none"
        style={{
          width: size.w,
          height: size.h,
          transform: `translate(-50%, -50%) translate(${shift.x}px, ${shift.y}px) ${edit.flip ? 'scaleX(-1)' : ''} rotate(${edit.rotate}deg)`,
          filter: VIDEO_FILTERS.find((f) => f.id === edit.filter)?.css || undefined,
        }}
      />
      {!dims && (
        <div className="absolute inset-0 grid place-items-center">
          <KiffLoader size={28} />
        </div>
      )}
      {children}
      {cropping && (
        // Glisser pour choisir la partie gardée ; grille des tiers pour cadrer.
        <div
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onClick={(e) => e.stopPropagation()}
          className="absolute inset-0 cursor-move touch-none"
          style={{
            backgroundImage: 'linear-gradient(to right, rgba(255,255,255,.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,.35) 1px, transparent 1px)',
            backgroundSize: '33.34% 33.34%',
            boxShadow: 'inset 0 0 0 2px rgba(255,255,255,.85)',
          }}
          aria-label="Faire glisser pour cadrer"
        />
      )}
    </div>
  )
}

/** Mesure la place disponible dans un élément (ResizeObserver). */
function useBox() {
  const ref = useRef(null)
  const [box, setBox] = useState(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return undefined
    const ro = new ResizeObserver(([entry]) => setBox({ w: entry.contentRect.width, h: entry.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, box]
}

/**
 * Éditeur plein écran d'une vidéo avant publication : coupe (début/fin), vitesse, rotation, miroir,
 * cadre 9:16, filtre, son et stickers (pour masquer une partie). Rien n'est réencodé dans le navigateur :
 * `onDone(edit, duration)` renvoie les réglages, que le serveur fait appliquer par Cloudinary à la publication ;
 * les stickers y sont incrustés à partir de leur calque (edit.overlayImage).
 *
 * mode « sticker » (sticker vidéo des messages) : cadre carré ou original, sans le son, 10 s au plus
 * (une vidéo plus longue est coupée à ses 10 premières secondes, à ajuster).
 */
export const MAX_STICKER_SECONDS = 10

export default function VideoEditor({ src, initial, mode = 'loop', onDone, onCancel }) {
  const sticker = mode === 'sticker'
  const blank = sticker ? STICKER_VIDEO_EDIT : EMPTY_VIDEO_EDIT
  const [edit, setEdit] = useState(initial ?? blank)
  const [duration, setDuration] = useState(0)
  const onMeta = (d) => {
    setDuration(d)
    if (sticker && d > MAX_STICKER_SECONDS) setEdit((e) => (e.end == null ? { ...e, end: e.start + MAX_STICKER_SECONDS } : e))
  }
  const [time, setTime] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [tab, setTab] = useState('trim')
  const [ratio, setRatio] = useState(9 / 16)
  // Zone gardée (« Rogner »), mesurée par EditedVideo : lue seulement à la validation.
  const cropRect = useRef(null)
  const onCropRect = useCallback((r) => {
    cropRect.current = r
  }, [])
  const patchCrop = useCallback((p) => setEdit((e) => ({ ...e, crop: { ...e.crop, ...p } })), [])
  const [selectedSticker, setSelectedSticker] = useState(null)
  const setStickers = useCallback((stickers) => setEdit((e) => ({ ...e, stickers })), [])
  const [stage, box] = useBox()
  const patch = (p) => setEdit((e) => ({ ...e, ...p }))

  useEffect(() => {
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      onCancel()
    }
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.body.style.overflow = overflow
      document.removeEventListener('keydown', onKey, true)
    }
  }, [onCancel])

  const end = edit.end ?? duration
  const length = Math.max(0, end - edit.start) / edit.speed
  const tooLong = sticker && length > MAX_STICKER_SECONDS + 0.05

  const tabs = [
    { id: 'trim', label: 'Couper', icon: Scissors },
    { id: 'frame', label: sticker ? 'Rogner' : 'Cadre', icon: sticker ? Crop : RotateCw },
    { id: 'filter', label: 'Filtres', icon: Sparkles },
    { id: 'speed', label: 'Vitesse', icon: Gauge },
    { id: 'stickers', label: 'Stickers', icon: Smile },
  ]
  const chip = (on) => `rounded-full px-3 py-1.5 text-xs font-medium ${on ? 'bg-white text-black' : 'bg-white/10 hover:bg-white/20'}`

  return createPortal(
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Modifier la vidéo"
      className="fixed inset-0 z-[100] flex flex-col bg-black text-white"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      data-lenis-prevent
    >
      <header className="flex items-center justify-between gap-2 px-3 py-2">
        <button type="button" onClick={onCancel} aria-label="Annuler" className="grid h-10 w-10 place-items-center rounded-full hover:bg-white/10">
          <X />
        </button>
        <h2 className="text-sm font-semibold">{sticker ? 'Créer un sticker vidéo' : 'Modifier la vidéo'}</h2>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => setEdit(blank)} className="rounded-full px-3 py-2 text-sm text-white/80 hover:bg-white/10">
            Réinitialiser
          </button>
          <button
            type="button"
            onClick={() => onDone({ ...edit, cropRect: edit.crop ? cropRect.current : null, overlayImage: edit.stickers.length ? renderStickerLayer(edit.stickers, ratio) : null }, duration)}
            disabled={!duration || tooLong}
            className="flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-60"
          >
            <Check size={16} /> {sticker ? 'Créer' : 'Valider'}
          </button>
        </div>
      </header>

      <div ref={stage} className="relative grid min-h-0 flex-1 place-items-center overflow-hidden p-3">
        {box && (
          <button type="button" onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Pause' : 'Lecture'} className="relative">
            <EditedVideo
              src={src}
              edit={edit}
              box={box}
              playing={playing}
              onMeta={onMeta}
              onTime={setTime}
              onRatio={setRatio}
              cropping={sticker && tab === 'frame'}
              onCrop={patchCrop}
              onCropRect={onCropRect}
            >
              <StickerOverlay stickers={edit.stickers} onChange={setStickers} selected={selectedSticker} onSelect={setSelectedSticker} />
            </EditedVideo>
            {!playing && (
              <span className="absolute inset-0 grid place-items-center">
                <span className="grid h-14 w-14 place-items-center rounded-full bg-black/50"><Play size={26} /></span>
              </span>
            )}
          </button>
        )}
      </div>

      <div className="border-t border-white/10 bg-neutral-950 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
        <div className="mx-auto max-w-xl">
          <div className="min-h-24">
            {tab === 'trim' && (
              <div className="space-y-2">
                <div className="relative h-2 rounded-full bg-white/10">
                  {duration > 0 && (
                    <>
                      <span className="absolute inset-y-0 rounded-full bg-primary/70" style={{ left: `${(edit.start / duration) * 100}%`, right: `${100 - (end / duration) * 100}%` }} />
                      <span className="absolute -top-1 h-4 w-0.5 bg-white" style={{ left: `${(time / duration) * 100}%` }} />
                    </>
                  )}
                </div>
                <TimeSlider
                  label="Début"
                  value={edit.start}
                  max={duration}
                  onChange={(v) => patch({ start: Math.min(v, Math.max(0, end - MIN_LENGTH)) })}
                />
                <TimeSlider
                  label="Fin"
                  value={end}
                  max={duration}
                  onChange={(v) => {
                    const e = Math.max(v, Math.min(duration, edit.start + MIN_LENGTH))
                    patch({ end: e >= duration - 0.05 ? null : e })
                  }}
                />
                <p className="flex items-center justify-between text-[11px] text-white/50">
                  <button type="button" onClick={() => setPlaying((p) => !p)} className="flex items-center gap-1 hover:text-white">
                    {playing ? <Pause size={12} /> : <Play size={12} />} {fmt(time)}
                  </button>
                  <span className={tooLong ? 'font-semibold text-red-400' : undefined}>
                    {sticker ? `Durée du sticker : ${fmt(length)}${tooLong ? ` (${MAX_STICKER_SECONDS} s max)` : ''}` : `Durée du loop : ${fmt(length)}`}
                  </span>
                </p>
              </div>
            )}
            {tab === 'frame' && (
              <div className="flex flex-wrap items-center justify-center gap-2">
                {sticker ? (
                  <div className="flex w-full flex-col gap-2">
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      {CROP_ASPECTS.map((a) => {
                        const on = (edit.crop?.aspect ?? null) === a.aspect
                        return (
                          <button key={a.id} type="button" onClick={() => patchCrop({ aspect: a.aspect, x: 0.5, y: 0.5 })} aria-pressed={on} className={chip(on)}>
                            {a.label}
                          </button>
                        )
                      })}
                    </div>
                    <label className="flex items-center gap-3 text-xs">
                      <span className="w-12 shrink-0 text-white/70">Zoom</span>
                      <input
                        type="range"
                        min={1}
                        max={4}
                        step={0.05}
                        value={edit.crop?.zoom ?? 1}
                        onChange={(e) => patchCrop({ zoom: Number(e.target.value) })}
                        className="flex-1 accent-primary"
                      />
                      <span className="w-12 shrink-0 text-right tabular-nums text-white/70">{(edit.crop?.zoom ?? 1).toFixed(1).replace('.', ',')}×</span>
                    </label>
                    <p className="text-center text-[11px] text-white/50">Faites glisser la vidéo pour choisir la partie gardée.</p>
                  </div>
                ) : (
                  <>
                    <button type="button" onClick={() => patch({ fill: true })} aria-pressed={edit.fill} className={chip(edit.fill)}>Remplir 9:16</button>
                    <button type="button" onClick={() => patch({ fill: false })} aria-pressed={!edit.fill} className={chip(!edit.fill)}>Original</button>
                  </>
                )}
                <span className="mx-1 h-5 w-px bg-white/20" />
                <button type="button" onClick={() => patch({ rotate: (edit.rotate + 270) % 360 })} aria-label="Tourner à gauche" className="grid h-8 w-8 place-items-center rounded-full bg-white/10 hover:bg-white/20">
                  <RotateCcw size={16} />
                </button>
                <button type="button" onClick={() => patch({ rotate: (edit.rotate + 90) % 360 })} aria-label="Tourner à droite" className="grid h-8 w-8 place-items-center rounded-full bg-white/10 hover:bg-white/20">
                  <RotateCw size={16} />
                </button>
                <button type="button" onClick={() => patch({ flip: !edit.flip })} aria-label="Miroir" aria-pressed={edit.flip} className={`grid h-8 w-8 place-items-center rounded-full ${edit.flip ? 'bg-white text-black' : 'bg-white/10 hover:bg-white/20'}`}>
                  <FlipHorizontal2 size={16} />
                </button>
                {/* Un sticker vidéo est toujours sans le son. */}
                {!sticker && (
                  <button type="button" onClick={() => patch({ muted: !edit.muted })} aria-pressed={edit.muted} className={`flex items-center gap-1.5 ${chip(edit.muted)}`}>
                    {edit.muted ? <VolumeX size={14} /> : <Volume2 size={14} />} {edit.muted ? 'Sans son' : 'Son'}
                  </button>
                )}
              </div>
            )}
            {tab === 'filter' && (
              <div className="no-scrollbar flex gap-3 overflow-x-auto pb-1">
                {VIDEO_FILTERS.map((f) => (
                  <button key={f.id} type="button" onClick={() => patch({ filter: f.id })} aria-pressed={edit.filter === f.id} className="flex shrink-0 flex-col items-center gap-1.5 text-xs">
                    <span className={`block h-16 w-16 overflow-hidden rounded-xl ring-2 ${edit.filter === f.id ? 'ring-primary' : 'ring-transparent'}`}>
                      <video src={src} muted playsInline preload="metadata" className="h-full w-full object-cover" style={{ filter: f.css || undefined }} />
                    </span>
                    <span className={edit.filter === f.id ? 'font-semibold' : 'text-white/70'}>{f.label}</span>
                  </button>
                ))}
              </div>
            )}
            {tab === 'speed' && (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-4">
                {SPEEDS.map((s) => (
                  <button key={s} type="button" onClick={() => patch({ speed: s })} aria-pressed={edit.speed === s} className={chip(edit.speed === s)}>
                    {String(s).replace('.', ',')}×
                  </button>
                ))}
              </div>
            )}
            {tab === 'stickers' && <StickerTools stickers={edit.stickers} onChange={setStickers} selected={selectedSticker} onSelect={setSelectedSticker} />}
          </div>
          <p className="mt-2 text-center text-[11px] text-white/40">{sticker ? 'Les modifications sont appliquées à la création : le sticker peut mettre quelques secondes à apparaître.' : 'Les modifications sont appliquées à la publication : la vidéo peut mettre quelques secondes à apparaître.'}</p>
          <nav className="mt-2 grid grid-cols-5 gap-1">
            {tabs.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                aria-pressed={tab === id}
                className={`flex flex-col items-center gap-1 rounded-xl py-2 text-[11px] font-medium ${tab === id ? 'bg-white/15 text-white' : 'text-white/60 hover:text-white'}`}
              >
                <Icon size={18} />
                {label}
              </button>
            ))}
          </nav>
        </div>
      </div>
    </motion.div>,
    document.body,
  )
}

function TimeSlider({ label, value, max, onChange }) {
  return (
    <label className="flex items-center gap-3 text-xs">
      <span className="w-12 shrink-0 text-white/70">{label}</span>
      <input type="range" min={0} max={max || 0} step={0.1} value={value} disabled={!max} onChange={(e) => onChange(Number(e.target.value))} className="flex-1 accent-primary" />
      <span className="w-12 shrink-0 text-right tabular-nums text-white/70">{fmt(value)}</span>
    </label>
  )
}
