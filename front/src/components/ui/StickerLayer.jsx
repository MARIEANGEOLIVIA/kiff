import { useRef } from 'react'
import { Trash2 } from 'lucide-react'
import { BLOCK_RATIO, EMOJI_FONT, MAX_STICKERS, STICKER_EMOJIS, clamp, newSticker } from '../../lib/stickerLayer'

/* Calque interactif des stickers : la logique et le dessin sont dans lib/stickerLayer.js. */

/**
 * Stickers déplaçables, à placer dans un cadre `position: relative` avec `container-type: inline-size`.
 * Glisser un sticker le déplace et le sélectionne.
 */
export function StickerOverlay({ stickers, onChange, selected, onSelect }) {
  const drag = useRef(null)

  const down = (e, s) => {
    e.preventDefault()
    e.stopPropagation()
    const frame = e.currentTarget.parentElement.getBoundingClientRect()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    drag.current = { id: s.id, x: e.clientX, y: e.clientY, sx: s.x, sy: s.y, w: frame.width, h: frame.height }
    onSelect(s.id)
  }
  const move = (e) => {
    const d = drag.current
    if (!d) return
    const x = clamp(d.sx + (e.clientX - d.x) / d.w, 0, 1)
    const y = clamp(d.sy + (e.clientY - d.y) / d.h, 0, 1)
    onChange(stickers.map((s) => (s.id === d.id ? { ...s, x, y } : s)))
  }
  const up = () => {
    drag.current = null
  }

  return stickers.map((s) => (
    <span
      key={s.id}
      role="button"
      tabIndex={0}
      aria-label={s.kind === 'block' ? 'Cache noir' : `Sticker ${s.emoji}`}
      onPointerDown={(e) => down(e, s)}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onClick={(e) => e.stopPropagation()}
      className={`absolute z-10 cursor-move touch-none select-none leading-none ${selected === s.id ? 'outline-dashed outline-2 outline-offset-4 outline-white/90' : ''}`}
      style={{
        left: `${s.x * 100}%`,
        top: `${s.y * 100}%`,
        transform: 'translate(-50%, -50%)',
        ...(s.kind === 'block'
          ? { width: `${s.size * 100}cqw`, height: `${s.size * BLOCK_RATIO * 100}cqw`, background: '#000', borderRadius: `${s.size * BLOCK_RATIO * 20}cqw` }
          : { fontSize: `${s.size * 100}cqw`, fontFamily: EMOJI_FONT }),
      }}
    >
      {s.kind === 'block' ? null : s.emoji}
    </span>
  ))
}

/** Barre d'outils : cache noir, emojis, taille et suppression du sticker choisi. */
export function StickerTools({ stickers, onChange, selected, onSelect }) {
  const current = stickers.find((s) => s.id === selected)
  const add = (kind, emoji) => {
    if (stickers.length >= MAX_STICKERS) return
    const s = newSticker(kind, emoji)
    onChange([...stickers, s])
    onSelect(s.id)
  }
  const patch = (p) => onChange(stickers.map((s) => (s.id === selected ? { ...s, ...p } : s)))

  return (
    <div className="space-y-3">
      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => add('block')}
          disabled={stickers.length >= MAX_STICKERS}
          className="flex h-10 shrink-0 items-center gap-2 rounded-xl bg-white/10 px-3 text-xs font-medium hover:bg-white/20 disabled:opacity-40"
        >
          <span className="h-3.5 w-6 rounded-sm border border-white/40 bg-black" /> Cacher
        </button>
        {STICKER_EMOJIS.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => add('emoji', emoji)}
            disabled={stickers.length >= MAX_STICKERS}
            aria-label={`Ajouter ${emoji}`}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/10 text-2xl hover:bg-white/20 disabled:opacity-40"
            style={{ fontFamily: EMOJI_FONT }}
          >
            {emoji}
          </button>
        ))}
      </div>
      {current ? (
        <div className="flex items-center gap-3 text-xs">
          <span className="w-12 shrink-0 text-white/70">Taille</span>
          <input
            type="range"
            min={0.06}
            max={current.kind === 'block' ? 1 : 0.7}
            step={0.01}
            value={current.size}
            onChange={(e) => patch({ size: Number(e.target.value) })}
            className="flex-1 accent-primary"
          />
          <button
            type="button"
            onClick={() => {
              onChange(stickers.filter((s) => s.id !== selected))
              onSelect(null)
            }}
            aria-label="Retirer ce sticker"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/10 text-red-400 hover:bg-white/20"
          >
            <Trash2 size={15} />
          </button>
        </div>
      ) : (
        <p className="text-center text-[11px] text-white/50">
          {stickers.length ? 'Touchez un sticker pour le régler, glissez-le pour le placer.' : 'Posez un sticker ou un cache noir sur ce que vous voulez masquer.'}
        </p>
      )}
    </div>
  )
}
