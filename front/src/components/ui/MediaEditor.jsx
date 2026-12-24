import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'motion/react'
import { Check, Crop, FlipHorizontal2, RotateCcw, RotateCw, SlidersHorizontal, Smile, Sparkles, Type, X } from 'lucide-react'
import KiffLoader from './KiffLoader'
import { loadImage } from '../../lib/images'
import { StickerOverlay, StickerTools } from './StickerLayer'
import { drawStickers } from '../../lib/stickerLayer'

/** Cadres proposés : null = garder les proportions de la photo. */
const RATIOS = [
  { id: 'free', label: 'Original', value: null },
  { id: '9:16', label: '9:16', value: 9 / 16 },
  { id: '4:5', label: '4:5', value: 4 / 5 },
  { id: '1:1', label: '1:1', value: 1 },
]

/** Filtres prêts à l'emploi : mêmes fonctions que le CSS `filter`, appliquées aussi à l'export. */
const FILTERS = [
  { id: 'none', label: 'Aucun', f: {} },
  { id: 'vivid', label: 'Éclat', f: { saturate: 1.45, contrast: 1.1 } },
  { id: 'warm', label: 'Chaud', f: { sepia: 0.3, saturate: 1.25, brightness: 1.05 } },
  { id: 'cool', label: 'Froid', f: { hue: 15, saturate: 0.9, brightness: 1.05 } },
  { id: 'fade', label: 'Doux', f: { contrast: 0.85, brightness: 1.1, saturate: 0.8 } },
  { id: 'drama', label: 'Drame', f: { contrast: 1.35, saturate: 1.1, brightness: 0.92 } },
  { id: 'vintage', label: 'Rétro', f: { sepia: 0.6, contrast: 1.1, brightness: 0.95 } },
  { id: 'mono', label: 'N&B', f: { grayscale: 1, contrast: 1.15 } },
]

const TEXT_COLORS = ['#ffffff', '#000000', '#f43f5e', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7']
const MAX_TEXT = 150
const MAX_TEXT_LINES = 6
const LINE_HEIGHT = 1.2 // interligne du texte, en tailles de police
const OUT_SIDE = 1080 // côté le plus long de l'image exportée
const PREVIEW_SIDE = 720

/** Combine le filtre choisi et les réglages manuels (1 = neutre). */
function filterValues(filterId, adjust) {
  const f = FILTERS.find((x) => x.id === filterId)?.f ?? {}
  return {
    brightness: (f.brightness ?? 1) * adjust.brightness,
    contrast: (f.contrast ?? 1) * adjust.contrast,
    saturate: (f.saturate ?? 1) * adjust.saturate,
    sepia: f.sepia ?? 0,
    grayscale: f.grayscale ?? 0,
    hue: f.hue ?? 0,
  }
}

function cssFilter(v) {
  return `brightness(${v.brightness}) contrast(${v.contrast}) saturate(${v.saturate}) sepia(${v.sepia}) grayscale(${v.grayscale}) hue-rotate(${v.hue}deg)`
}

/* Matrices 3×3 des fonctions de filtre CSS (spec Filter Effects), pour un export identique à l'aperçu
   même là où `ctx.filter` n'existe pas (Safari ancien). */
const mul = (a, b) => a.map((row) => [0, 1, 2].map((j) => row[0] * b[0][j] + row[1] * b[1][j] + row[2] * b[2][j]))
function saturateM(s) {
  return [
    [0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s],
    [0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s],
    [0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s],
  ]
}
function sepiaM(a) {
  const k = 1 - a
  return [
    [0.393 + 0.607 * k, 0.769 - 0.769 * k, 0.189 - 0.189 * k],
    [0.349 - 0.349 * k, 0.686 + 0.314 * k, 0.168 - 0.168 * k],
    [0.272 - 0.272 * k, 0.534 - 0.534 * k, 0.131 + 0.869 * k],
  ]
}
function grayscaleM(a) {
  const k = 1 - a
  return [
    [0.2126 + 0.7874 * k, 0.7152 - 0.7152 * k, 0.0722 - 0.0722 * k],
    [0.2126 - 0.2126 * k, 0.7152 + 0.2848 * k, 0.0722 - 0.0722 * k],
    [0.2126 - 0.2126 * k, 0.7152 - 0.7152 * k, 0.0722 + 0.9278 * k],
  ]
}
function hueM(deg) {
  const r = (deg * Math.PI) / 180
  const c = Math.cos(r)
  const s = Math.sin(r)
  return [
    [0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928],
    [0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.14, 0.072 - c * 0.072 - s * 0.283],
    [0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072],
  ]
}

/** Applique les filtres pixel par pixel, dans l'ordre du CSS : brightness, contrast, saturate, sepia, grayscale, hue-rotate. */
function applyFilters(ctx, w, h, v) {
  const neutral = v.brightness === 1 && v.contrast === 1 && v.saturate === 1 && !v.sepia && !v.grayscale && !v.hue
  if (neutral) return
  const m = mul(hueM(v.hue), mul(grayscaleM(v.grayscale), mul(sepiaM(v.sepia), saturateM(v.saturate))))
  const img = ctx.getImageData(0, 0, w, h)
  const d = img.data
  const b = v.brightness
  const c = v.contrast
  const off = 0.5 - 0.5 * c
  const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x)
  for (let i = 0; i < d.length; i += 4) {
    const r = clamp(clamp((d[i] / 255) * b) * c + off)
    const g = clamp(clamp((d[i + 1] / 255) * b) * c + off)
    const bl = clamp(clamp((d[i + 2] / 255) * b) * c + off)
    d[i] = clamp(m[0][0] * r + m[0][1] * g + m[0][2] * bl) * 255
    d[i + 1] = clamp(m[1][0] * r + m[1][1] * g + m[1][2] * bl) * 255
    d[i + 2] = clamp(m[2][0] * r + m[2][1] * g + m[2][2] * bl) * 255
  }
  ctx.putImageData(img, 0, 0)
}

/** Dimensions du cadre de sortie (côté le plus long = side). */
function frameSize(bitmap, rot, ratio, side) {
  const turned = rot % 180 !== 0
  const ow = turned ? bitmap.height : bitmap.width
  const oh = turned ? bitmap.width : bitmap.height
  const r = ratio ?? ow / oh
  const longest = Math.min(side, Math.max(ow, oh))
  return r >= 1 ? { w: longest, h: Math.round(longest / r), ow, oh } : { w: Math.round(longest * r), h: longest, ow, oh }
}

/** Dessine la photo tournée, retournée, zoomée et décalée dans un cadre w×h (sans filtre ni texte). */
function drawGeometry(ctx, bitmap, w, h, { rot, flip, zoom, pan }, ow, oh, transparent = false) {
  const scale = Math.max(w / ow, h / oh) * zoom
  const dw = ow * scale
  const dh = oh * scale
  const cx = w / 2 + (pan.x * (dw - w)) / 2
  const cy = h / 2 + (pan.y * (dh - h)) / 2
  ctx.save()
  // Fond noir, sauf pour un sticker : la transparence d'un PNG est gardée.
  if (transparent) ctx.clearRect(0, 0, w, h)
  else {
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, w, h)
  }
  ctx.translate(cx, cy)
  if (flip) ctx.scale(-1, 1) // miroir horizontal à l'écran, quelle que soit la rotation
  ctx.rotate((rot * Math.PI) / 180)
  const turned = rot % 180 !== 0
  const bw = turned ? dh : dw
  const bh = turned ? dw : dh
  ctx.drawImage(bitmap, -bw / 2, -bh / 2, bw, bh)
  ctx.restore()
}

function drawText(ctx, w, h, text) {
  if (!text.value.trim()) return
  const size = Math.round(w * text.size)
  ctx.save()
  ctx.font = `700 ${size}px "Inter Variable", Inter, system-ui, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const x = text.x * w
  const y = text.y * h
  // Plusieurs lignes (retours à la ligne tapés), centrées autour du point choisi : même rendu que l'aperçu.
  const lines = text.value.split('\n')
  const lineHeight = size * LINE_HEIGHT
  const blockH = lineHeight * lines.length
  const top = y - blockH / 2 + lineHeight / 2
  if (text.bg) {
    const tw = Math.max(...lines.map((l) => ctx.measureText(l).width))
    const padX = size * 0.45
    const padY = size * 0.3
    ctx.fillStyle = text.color === '#ffffff' ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,255,0.9)'
    ctx.beginPath()
    ctx.roundRect(x - tw / 2 - padX, y - blockH / 2 - padY, tw + padX * 2, blockH + padY * 2, size * 0.35)
    ctx.fill()
  } else {
    ctx.shadowColor = 'rgba(0,0,0,0.55)'
    ctx.shadowBlur = size * 0.15
  }
  ctx.fillStyle = text.color
  lines.forEach((line, i) => ctx.fillText(line, x, top + i * lineHeight))
  ctx.restore()
}

const clamp = (v, min, max) => Math.min(max, Math.max(min, v))

/**
 * Éditeur plein écran d'une photo avant publication : cadrage (proportions, zoom, déplacement),
 * rotation, miroir, filtres, luminosité/contraste/saturation, texte déplaçable et stickers (pour masquer une partie).
 * `onDone(dataUrl)` reçoit l'image finale ; `onCancel()` ferme sans rien publier.
 */
export default function MediaEditor({ file, defaultRatio = 'free', title = 'Modifier la photo', confirmLabel = 'Valider', transparent = false, onDone, onCancel }) {
  const [bitmap, setBitmap] = useState(null)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('crop')
  const [ratio, setRatio] = useState(defaultRatio)
  const [geo, setGeo] = useState({ rot: 0, flip: false, zoom: 1, pan: { x: 0, y: 0 } })
  const [filter, setFilter] = useState('none')
  const [adjust, setAdjust] = useState({ brightness: 1, contrast: 1, saturate: 1 })
  const [text, setText] = useState({ value: '', color: '#ffffff', size: 0.07, bg: false, x: 0.5, y: 0.5 })
  const [stickers, setStickers] = useState([])
  const [selectedSticker, setSelectedSticker] = useState(null)
  const [busy, setBusy] = useState(false)
  const canvas = useRef(null)
  const frame = useRef(null)
  const drag = useRef(null)
  const stage = useRef(null)
  const [box, setBox] = useState(null) // place disponible pour l'aperçu

  useEffect(() => {
    const el = stage.current
    if (!el) return undefined
    const ro = new ResizeObserver(([entry]) => setBox({ w: entry.contentRect.width, h: entry.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    let alive = true
    let loaded = null
    loadImage(file)
      .then((b) => {
        loaded = b
        if (alive) setBitmap(b)
        else b.close?.()
      })
      .catch((err) => alive && setError(err.message))
    return () => {
      alive = false
      loaded?.close?.()
    }
  }, [file])

  // Échap ferme l'éditeur ; le défilement de la page est bloqué pendant l'édition.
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

  const ratioValue = RATIOS.find((r) => r.id === ratio)?.value ?? null
  const size = bitmap ? frameSize(bitmap, geo.rot, ratioValue, PREVIEW_SIDE) : null

  useEffect(() => {
    if (!bitmap || !canvas.current) return
    const { w, h, ow, oh } = frameSize(bitmap, geo.rot, ratioValue, PREVIEW_SIDE)
    const c = canvas.current
    c.width = w
    c.height = h
    drawGeometry(c.getContext('2d'), bitmap, w, h, geo, ow, oh, transparent)
  }, [bitmap, geo, ratioValue, transparent])

  const values = filterValues(filter, adjust)
  const fit = size && box ? Math.min(box.w / size.w, box.h / size.h) : 0

  /* Glisser sur la photo la déplace dans le cadre ; glisser le texte le repositionne. */
  const onPointerDown = (e, target) => {
    if (!frame.current) return
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    drag.current = { target, x: e.clientX, y: e.clientY, pan: geo.pan, tx: text.x, ty: text.y }
  }
  const onPointerMove = (e) => {
    const d = drag.current
    if (!d || !frame.current || !bitmap) return
    const rect = frame.current.getBoundingClientRect()
    const dx = (e.clientX - d.x) / rect.width
    const dy = (e.clientY - d.y) / rect.height
    if (d.target === 'text') {
      setText((t) => ({ ...t, x: clamp(d.tx + dx, 0.05, 0.95), y: clamp(d.ty + dy, 0.05, 0.95) }))
      return
    }
    const { w, h, ow, oh } = frameSize(bitmap, geo.rot, ratioValue, PREVIEW_SIDE)
    const scale = Math.max(w / ow, h / oh) * geo.zoom
    const overX = (ow * scale - w) / w // débordement horizontal, en largeurs de cadre
    const overY = (oh * scale - h) / h
    setGeo((g) => ({
      ...g,
      pan: {
        x: overX > 0.001 ? clamp(d.pan.x + (2 * dx) / overX, -1, 1) : 0,
        y: overY > 0.001 ? clamp(d.pan.y + (2 * dy) / overY, -1, 1) : 0,
      },
    }))
  }
  const onPointerUp = () => {
    drag.current = null
  }

  const reset = () => {
    setRatio(defaultRatio)
    setGeo({ rot: 0, flip: false, zoom: 1, pan: { x: 0, y: 0 } })
    setFilter('none')
    setAdjust({ brightness: 1, contrast: 1, saturate: 1 })
    setText((t) => ({ ...t, value: '', x: 0.5, y: 0.5 }))
    setStickers([])
    setSelectedSticker(null)
  }

  const confirm = async () => {
    if (!bitmap || busy) return
    setBusy(true)
    try {
      // Laisse le temps d'afficher le chargement avant le calcul (bloquant) des pixels.
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)))
      const { w, h, ow, oh } = frameSize(bitmap, geo.rot, ratioValue, OUT_SIDE)
      const out = document.createElement('canvas')
      out.width = w
      out.height = h
      const ctx = out.getContext('2d', { willReadFrequently: true })
      drawGeometry(ctx, bitmap, w, h, geo, ow, oh, transparent)
      applyFilters(ctx, w, h, values)
      drawText(ctx, w, h, text)
      drawStickers(ctx, w, h, stickers)
      const webp = out.toDataURL('image/webp', 0.85)
      // Sans WebP (Safari ancien) : PNG pour garder la transparence d'un sticker, JPEG sinon.
      onDone(webp.startsWith('data:image/webp') ? webp : transparent ? out.toDataURL('image/png') : out.toDataURL('image/jpeg', 0.85))
    } catch (err) {
      setError(err.message || 'Impossible d’enregistrer la photo.')
      setBusy(false)
    }
  }

  const tabs = [
    { id: 'crop', label: 'Cadrer', icon: Crop },
    { id: 'filter', label: 'Filtres', icon: Sparkles },
    { id: 'adjust', label: 'Réglages', icon: SlidersHorizontal },
    { id: 'text', label: 'Texte', icon: Type },
    { id: 'stickers', label: 'Stickers', icon: Smile },
  ]

  return createPortal(
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={title}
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
        <h2 className="text-sm font-semibold">{title}</h2>
        <div className="flex items-center gap-1">
          <button type="button" onClick={reset} className="rounded-full px-3 py-2 text-sm text-white/80 hover:bg-white/10">
            Réinitialiser
          </button>
          <button
            type="button"
            onClick={confirm}
            disabled={!bitmap || busy}
            className="flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-60"
          >
            {busy ? <KiffLoader size={16} /> : <Check size={16} />}
            {confirmLabel}
          </button>
        </div>
      </header>

      <div ref={stage} className="relative grid min-h-0 flex-1 place-items-center overflow-hidden p-3" onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
        {error && <p role="alert" className="max-w-xs text-center text-sm text-red-400">{error}</p>}
        {!error && !bitmap && <KiffLoader size={36} />}
        {bitmap && size && fit > 0 && (
          <div
            ref={frame}
            className="relative touch-none overflow-hidden rounded-lg"
            style={{ containerType: 'inline-size', width: size.w * fit, height: size.h * fit }}
          >
            <canvas
              ref={canvas}
              onPointerDown={(e) => {
                setSelectedSticker(null)
                onPointerDown(e, 'image')
              }}
              className="h-full w-full cursor-grab active:cursor-grabbing"
              style={{
                filter: cssFilter(values),
                // Damier sous un sticker : montre les zones transparentes.
                background: transparent ? 'repeating-conic-gradient(#3a3a3a 0% 25%, #262626 0% 50%) 0 0 / 20px 20px' : undefined,
              }}
            />
            {text.value.trim() && (
              <span
                onPointerDown={(e) => onPointerDown(e, 'text')}
                className="absolute cursor-move whitespace-pre text-center font-bold"
                style={{
                  left: `${text.x * 100}%`,
                  top: `${text.y * 100}%`,
                  transform: 'translate(-50%, -50%)',
                  color: text.color,
                  fontSize: `${text.size * 100}cqw`,
                  lineHeight: LINE_HEIGHT,
                  padding: text.bg ? '0.3em 0.45em' : 0,
                  borderRadius: '0.35em',
                  background: text.bg ? (text.color === '#ffffff' ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,255,0.9)') : 'transparent',
                  textShadow: text.bg ? 'none' : '0 0 0.15em rgba(0,0,0,0.55)',
                }}
              >
                {text.value}
              </span>
            )}
            <StickerOverlay stickers={stickers} onChange={setStickers} selected={selectedSticker} onSelect={setSelectedSticker} />
          </div>
        )}
      </div>

      <div className="border-t border-white/10 bg-neutral-950 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
        <div className="mx-auto max-w-xl">
          <div className="min-h-24">
            {tab === 'crop' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {RATIOS.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        setRatio(r.id)
                        setGeo((g) => ({ ...g, pan: { x: 0, y: 0 } }))
                      }}
                      aria-pressed={ratio === r.id}
                      className={`rounded-full px-3 py-1.5 text-xs font-medium ${ratio === r.id ? 'bg-white text-black' : 'bg-white/10 hover:bg-white/20'}`}
                    >
                      {r.label}
                    </button>
                  ))}
                  <span className="mx-1 h-5 w-px bg-white/20" />
                  <button type="button" onClick={() => setGeo((g) => ({ ...g, rot: (g.rot + 270) % 360, pan: { x: 0, y: 0 } }))} aria-label="Tourner à gauche" className="grid h-8 w-8 place-items-center rounded-full bg-white/10 hover:bg-white/20">
                    <RotateCcw size={16} />
                  </button>
                  <button type="button" onClick={() => setGeo((g) => ({ ...g, rot: (g.rot + 90) % 360, pan: { x: 0, y: 0 } }))} aria-label="Tourner à droite" className="grid h-8 w-8 place-items-center rounded-full bg-white/10 hover:bg-white/20">
                    <RotateCw size={16} />
                  </button>
                  <button type="button" onClick={() => setGeo((g) => ({ ...g, flip: !g.flip }))} aria-label="Miroir" aria-pressed={geo.flip} className={`grid h-8 w-8 place-items-center rounded-full ${geo.flip ? 'bg-white text-black' : 'bg-white/10 hover:bg-white/20'}`}>
                    <FlipHorizontal2 size={16} />
                  </button>
                </div>
                <Slider label="Zoom" min={1} max={3} step={0.01} value={geo.zoom} onChange={(zoom) => setGeo((g) => ({ ...g, zoom }))} format={(v) => `${Math.round(v * 100)} %`} />
                <p className="text-center text-[11px] text-white/50">Glissez la photo pour choisir la partie visible.</p>
              </div>
            )}
            {tab === 'filter' && (
              <div className="no-scrollbar flex gap-3 overflow-x-auto pb-1">
                {FILTERS.map((f) => (
                  <button key={f.id} type="button" onClick={() => setFilter(f.id)} aria-pressed={filter === f.id} className="flex shrink-0 flex-col items-center gap-1.5 text-xs">
                    <span className={`block h-16 w-16 overflow-hidden rounded-xl ring-2 ${filter === f.id ? 'ring-primary' : 'ring-transparent'}`}>
                      <FilterThumb bitmap={bitmap} css={cssFilter(filterValues(f.id, { brightness: 1, contrast: 1, saturate: 1 }))} />
                    </span>
                    <span className={filter === f.id ? 'font-semibold' : 'text-white/70'}>{f.label}</span>
                  </button>
                ))}
              </div>
            )}
            {tab === 'adjust' && (
              <div className="space-y-2">
                <Slider label="Luminosité" min={0.5} max={1.5} step={0.01} value={adjust.brightness} onChange={(brightness) => setAdjust((a) => ({ ...a, brightness }))} />
                <Slider label="Contraste" min={0.5} max={1.5} step={0.01} value={adjust.contrast} onChange={(contrast) => setAdjust((a) => ({ ...a, contrast }))} />
                <Slider label="Saturation" min={0} max={2} step={0.01} value={adjust.saturate} onChange={(saturate) => setAdjust((a) => ({ ...a, saturate }))} />
              </div>
            )}
            {tab === 'text' && (
              <div className="space-y-3">
                <textarea
                  value={text.value}
                  // Entrée va à la ligne (6 lignes au plus).
                  onChange={(e) => setText((t) => ({ ...t, value: e.target.value.split('\n').slice(0, MAX_TEXT_LINES).join('\n') }))}
                  maxLength={MAX_TEXT}
                  rows={2}
                  placeholder="Ajouter un texte… (Entrée pour aller à la ligne)"
                  className="w-full resize-none rounded-xl bg-white/10 px-4 py-2.5 text-sm text-white outline-none ring-primary/50 placeholder:text-white/40 focus:ring-2"
                />
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {TEXT_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setText((t) => ({ ...t, color: c }))}
                      aria-label={`Couleur ${c}`}
                      aria-pressed={text.color === c}
                      className={`h-7 w-7 rounded-full border border-white/30 ${text.color === c ? 'ring-2 ring-white ring-offset-2 ring-offset-neutral-950' : ''}`}
                      style={{ background: c }}
                    />
                  ))}
                  <span className="mx-1 h-5 w-px bg-white/20" />
                  <button type="button" onClick={() => setText((t) => ({ ...t, bg: !t.bg }))} aria-pressed={text.bg} className={`rounded-full px-3 py-1.5 text-xs font-medium ${text.bg ? 'bg-white text-black' : 'bg-white/10 hover:bg-white/20'}`}>
                    Fond
                  </button>
                </div>
                <Slider label="Taille" min={0.04} max={0.14} step={0.005} value={text.size} onChange={(s) => setText((t) => ({ ...t, size: s }))} format={(v) => `${Math.round(v * 1000) / 10}`} />
              </div>
            )}
            {tab === 'stickers' && <StickerTools stickers={stickers} onChange={setStickers} selected={selectedSticker} onSelect={setSelectedSticker} />}
          </div>
          <nav className="mt-3 grid grid-cols-5 gap-1">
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

function Slider({ label, value, onChange, min, max, step, format = (v) => `${Math.round(v * 100)} %` }) {
  return (
    <label className="flex items-center gap-3 text-xs">
      <span className="w-20 shrink-0 text-white/70">{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="flex-1 accent-primary" />
      <span className="w-12 shrink-0 text-right tabular-nums text-white/70">{format(value)}</span>
    </label>
  )
}

/** Vignette d'un filtre : la photo réduite, avec le filtre CSS appliqué. */
function FilterThumb({ bitmap, css }) {
  const ref = useRef(null)
  useEffect(() => {
    if (!bitmap || !ref.current) return
    const c = ref.current
    c.width = 128
    c.height = 128
    const s = Math.max(128 / bitmap.width, 128 / bitmap.height)
    c.getContext('2d').drawImage(bitmap, (128 - bitmap.width * s) / 2, (128 - bitmap.height * s) / 2, bitmap.width * s, bitmap.height * s)
  }, [bitmap])
  return <canvas ref={ref} className="h-full w-full bg-white/10" style={{ filter: css }} />
}
