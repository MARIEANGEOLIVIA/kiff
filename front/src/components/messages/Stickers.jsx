import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Plus, X } from 'lucide-react'
import KiffLoader from '../ui/KiffLoader'
import MediaEditor from '../ui/MediaEditor'
import VideoEditor from '../ui/VideoEditor'
import { ACCEPTED_IMAGES } from '../../lib/images'
import { toast } from '../../lib/toast'
import { MAX_VIDEO_STICKER_BYTES, STICKERS, createSticker, createVideoSticker, deleteSticker, fetchMyStickers, stickerById } from '../../lib/stickers'

const INK = '#2b2140'
const EYE_L = 60
const EYE_R = 100
const EYE_Y = 72
const MOUTH_Y = 98
const HEART = 'M0,6 C-9,-2 -6,-10 0,-5 C6,-10 9,-2 0,6Z'
const DROP = 'M0,-7 C4,-1 6,2 6,4 A6,6 0 0 1 -6,4 C-6,2 -4,-1 0,-7Z'
const STAR = 'M0,-10 L2.9,-3.1 10,-3.1 4.3,1.3 6.5,8.5 0,4.2 -6.5,8.5 -4.3,1.3 -10,-3.1 -2.9,-3.1Z'
const SPARK = 'M0,-9 Q1.5,-1.5 9,0 Q1.5,1.5 0,9 Q-1.5,1.5 -9,0 Q-1.5,-1.5 0,-9Z'

const line = { fill: 'none', stroke: INK, strokeWidth: 4, strokeLinecap: 'round', strokeLinejoin: 'round' }

function Eye({ type, x, side }) {
  const at = (children) => <g transform={`translate(${x} ${EYE_Y})`}>{children}</g>
  switch (type) {
    case 'heart':
      return at(<path d={HEART} transform="scale(1.5)" fill="#e11d48" stroke="#fff" strokeWidth="1" />)
    case 'laugh':
      return at(<path d="M-8,3 Q0,-8 8,3" {...line} />)
    case 'closed':
      return at(<path d="M-8,0 Q0,6 8,0" {...line} />)
    case 'closed-happy':
      return at(<path d="M-8,2 Q0,-6 8,2" {...line} />)
    case 'wide':
      return at(
        <>
          <circle r="10" fill="#fff" stroke={INK} strokeWidth="3" />
          <circle cx={side * -1.5} cy="1" r="4.5" fill={INK} />
        </>,
      )
    case 'wink':
      return side < 0 ? at(<ellipse rx="5" ry="7" fill={INK} />) : at(<path d="M-8,1 Q0,-6 8,1" {...line} />)
    case 'sad':
      return at(
        <>
          <ellipse rx="5" ry="6" fill={INK} />
          <path d={side < 0 ? 'M-9,-11 L6,-16' : 'M-6,-16 L9,-11'} {...line} strokeWidth="3.5" />
        </>,
      )
    case 'angry':
      return at(
        <>
          <ellipse rx="5" ry="6" cy="2" fill={INK} />
          <path d={side < 0 ? 'M-9,-14 L8,-7' : 'M-8,-7 L9,-14'} {...line} strokeWidth="4.5" />
        </>,
      )
    case 'star':
      return at(<path d={STAR} transform="scale(1.2)" fill="#ffe14d" stroke={INK} strokeWidth="2" strokeLinejoin="round" />)
    default:
      return at(
        <>
          <ellipse rx="5" ry="7" fill={INK} />
          <circle cx="1.8" cy="-2.5" r="1.6" fill="#fff" />
        </>,
      )
  }
}

function Eyes({ type }) {
  if (type === 'shades') {
    return (
      <g>
        <path d="M40,64 H120" stroke={INK} strokeWidth="4" strokeLinecap="round" />
        <rect x="43" y="62" width="32" height="20" rx="8" fill={INK} />
        <rect x="85" y="62" width="32" height="20" rx="8" fill={INK} />
        <path d="M50,67 L58,67 M92,67 L100,67" stroke="#fff" strokeOpacity="0.7" strokeWidth="3" strokeLinecap="round" />
      </g>
    )
  }
  return (
    <>
      <Eye type={type} x={EYE_L} side={-1} />
      <Eye type={type} x={EYE_R} side={1} />
    </>
  )
}

function Mouth({ type }) {
  const at = (children) => <g transform={`translate(80 ${MOUTH_Y})`}>{children}</g>
  switch (type) {
    case 'grin':
      return at(
        <>
          <path d="M-16,-3 Q0,22 16,-3 Z" fill={INK} stroke={INK} strokeWidth="2" strokeLinejoin="round" />
          <path d="M-8,9 Q0,4 8,9 Q0,14 -8,9Z" fill="#ff7b9c" />
        </>,
      )
    case 'o':
      return at(<ellipse rx="6" ry="8" fill={INK} />)
    case 'big-o':
      return at(<ellipse rx="9" ry="12" cy="3" fill={INK} />)
    case 'small':
      return at(<ellipse rx="4" ry="3" cy="2" fill={INK} />)
    case 'frown':
      return at(<path d="M-12,7 Q0,-5 12,7" {...line} />)
    case 'wavy':
      return at(<path d="M-13,3 Q-6.5,-3 0,3 Q6.5,9 13,3" {...line} />)
    case 'kiss':
      return at(<path d="M-3,-7 Q7,-4 -1,0 Q7,4 -3,7" {...line} strokeWidth="3.5" />)
    default:
      return at(<path d="M-14,0 Q0,14 14,0" {...line} />)
  }
}

function Extra({ type }) {
  switch (type) {
    case 'blush':
      return (
        <g fill="#ff4d7e" opacity="0.4">
          <ellipse cx="46" cy="90" rx="9" ry="5.5" />
          <ellipse cx="114" cy="90" rx="9" ry="5.5" />
        </g>
      )
    case 'hearts':
      return (
        <g fill="#e11d48" stroke="#fff" strokeWidth="1.2">
          <path d={HEART} transform="translate(130 30) scale(1.6) rotate(15)" />
          <path d={HEART} transform="translate(146 56) scale(1.1) rotate(-10)" />
          <path d={HEART} transform="translate(18 44) scale(1) rotate(-20)" />
        </g>
      )
    case 'tears':
      return (
        <g fill="#5ec8ff" stroke="#fff" strokeWidth="1.5">
          <path d={DROP} transform="translate(40 82) rotate(-35) scale(1.2)" />
          <path d={DROP} transform="translate(120 82) rotate(35) scale(1.2)" />
        </g>
      )
    case 'tear':
      return <path d={DROP} transform="translate(56 88) scale(1.1)" fill="#5ec8ff" stroke="#fff" strokeWidth="1.5" />
    case 'sweat':
      return <path d={DROP} transform="translate(124 46) rotate(20) scale(1.5)" fill="#8fd8ff" stroke="#fff" strokeWidth="1.5" />
    case 'sparkles':
      return (
        <g fill="#fff6a8" stroke={INK} strokeWidth="1.5" strokeLinejoin="round">
          <path d={SPARK} transform="translate(134 30) scale(1.2)" />
          <path d={SPARK} transform="translate(24 38) scale(0.8)" />
        </g>
      )
    case 'zzz':
      return (
        <g fill={INK} fontFamily="system-ui, sans-serif" fontWeight="800">
          <text x="116" y="44" fontSize="18">Z</text>
          <text x="131" y="28" fontSize="13">z</text>
          <text x="142" y="16" fontSize="10">z</text>
        </g>
      )
    case 'anger':
      return (
        <g transform="translate(124 36)" stroke="#d00000" strokeWidth="3.5" strokeLinecap="round" fill="none">
          <path d="M-8,-3 Q-3,-3 -3,-8" />
          <path d="M3,-8 Q3,-3 8,-3" />
          <path d="M8,3 Q3,3 3,8" />
          <path d="M-3,8 Q-3,3 -8,3" />
        </g>
      )
    case 'confetti':
      return (
        <g>
          <rect x="22" y="26" width="7" height="12" rx="2" fill="#4cc9f0" transform="rotate(-25 25 32)" />
          <rect x="132" y="20" width="7" height="12" rx="2" fill="#9b5de5" transform="rotate(30 135 26)" />
          <circle cx="144" cy="50" r="4" fill="#f15bb5" />
          <circle cx="16" cy="58" r="3.5" fill="#00f5d4" />
          <rect x="110" y="8" width="6" height="10" rx="2" fill="#fee440" transform="rotate(15 113 13)" />
          <path d="M40,10 q6,6 0,12 q-6,6 0,12" fill="none" stroke="#f15bb5" strokeWidth="3" strokeLinecap="round" />
        </g>
      )
    case 'check':
      return (
        <g transform="translate(132 36)">
          <circle r="13" fill="#fff" stroke={INK} strokeWidth="3" />
          <path d="M-6,0 L-1.5,5 L7,-5" {...line} stroke="#2a9d8f" strokeWidth="3.5" />
        </g>
      )
    case 'wave':
      return (
        <g transform="translate(134 70) rotate(-15)">
          <rect x="-9" y="-12" width="18" height="24" rx="9" fill="#ffd166" stroke={INK} strokeWidth="3" />
          <path d="M-14,-18 q-4,6 0,12 M14,-18 q4,6 0,12" fill="none" stroke={INK} strokeWidth="2.5" strokeLinecap="round" />
        </g>
      )
    case 'flames':
      return (
        <g stroke="#fff" strokeWidth="1.5" strokeLinejoin="round">
          <path d="M130,48 C120,36 130,26 128,14 C140,22 146,34 140,46 C138,50 134,51 130,48Z" fill="#ff3d00" />
          <path d="M132,46 C128,40 132,34 132,28 C138,34 140,40 136,46Z" fill="#ffd60a" />
          <path d="M26,52 C18,44 24,36 22,28 C32,34 36,44 32,50 C30,53 28,54 26,52Z" fill="#ff3d00" />
        </g>
      )
    default:
      return null
  }
}

/** Un sticker dessiné (SVG). `id` inconnu : petite étiquette « Sticker ». */
export function Sticker({ id, size = 120, className = '' }) {
  const s = stickerById(id)
  if (!s) {
    return <span className={`inline-block rounded-xl border border-line px-3 py-2 text-sm text-muted ${className}`}>Sticker</span>
  }
  const labelWidth = Math.max(64, s.label.length * 9.5 + 26)
  return (
    <svg
      viewBox="0 0 160 160"
      width={size}
      height={size}
      role="img"
      aria-label={`Sticker « ${s.label} »`}
      className={className}
      style={{ filter: 'drop-shadow(0 3px 4px rgba(0,0,0,0.18))', overflow: 'visible' }}
    >
      <path
        d="M80,20 C118,18 142,42 140,80 C138,116 114,136 80,136 C44,137 20,114 20,78 C21,42 44,21 80,20Z"
        fill={s.color}
        stroke="#fff"
        strokeWidth="9"
        strokeLinejoin="round"
        paintOrder="stroke"
      />
      <ellipse cx="62" cy="40" rx="18" ry="9" fill="#fff" opacity="0.28" transform="rotate(-20 62 40)" />
      <Eyes type={s.eyes} />
      <Mouth type={s.mouth} />
      {s.extras.map((e) => (
        <Extra key={e} type={e} />
      ))}
      <g transform="rotate(-5 80 136)">
        <rect x={80 - labelWidth / 2} y="122" width={labelWidth} height="28" rx="14" fill="#fff" stroke={INK} strokeWidth="3" />
        <text x="80" y="141" textAnchor="middle" fontSize="15" fontWeight="800" fontFamily="'Space Grotesk Variable', system-ui, sans-serif" fill={INK}>
          {s.label}
        </text>
      </g>
    </svg>
  )
}

/** Un sticker perso (image du membre), sans bulle, transparence gardée. `video` : courte vidéo lue en boucle, sans le son. */
export function CustomSticker({ src, size = 120, video = false, className = '' }) {
  if (video)
    return (
      <video
        src={src}
        autoPlay
        loop
        muted
        playsInline
        preload="metadata"
        aria-label="Sticker vidéo"
        // À son format (rogné en carré, 4:5, 16:9…), dans un carré de `size` px au plus.
        className={`h-auto w-auto rounded-2xl ${className}`}
        style={{ maxWidth: size, maxHeight: size, boxShadow: '0 3px 8px rgba(0,0,0,0.18)' }}
      />
    )
  return (
    <img
      src={src}
      alt="Sticker"
      loading="lazy"
      width={size}
      height={size}
      className={`object-contain ${className}`}
      style={{ width: size, height: size, filter: 'drop-shadow(0 3px 4px rgba(0,0,0,0.18))' }}
    />
  )
}

/**
 * Planche de stickers au-dessus de la zone de saisie : onglet « Kiff » (stickers dessinés) et
 * « Mes stickers » (faits à partir de ses photos : + ouvre l'éditeur, « Gérer » permet d'en supprimer).
 * Échap ou clic à côté la ferme.
 */
export function StickerPicker({ onPick, onPickCustom, onClose, disabled }) {
  const panel = useRef(null)
  const fileInput = useRef(null)
  const [tab, setTab] = useState('kiff')
  const [mine, setMine] = useState(null) // null tant que la liste n'est pas chargée
  const [editing, setEditing] = useState(null) // photo ouverte dans l'éditeur
  const [editingVideo, setEditingVideo] = useState(null) // { file, url } : vidéo ouverte dans l'éditeur vidéo
  const [busy, setBusy] = useState(false)
  const [manage, setManage] = useState(false)
  const editingRef = useRef(false)
  useEffect(() => {
    editingRef.current = Boolean(editing || editingVideo)
  }, [editing, editingVideo])
  const cancelEdit = useCallback(() => setEditing(null), [])
  const cancelVideo = useCallback(() => setEditingVideo(null), [])
  // L'aperçu local de la vidéo est libéré quand l'éditeur se ferme.
  useEffect(() => () => editingVideo && URL.revokeObjectURL(editingVideo.url), [editingVideo])

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && !editingRef.current && onClose()
    const onDown = (e) => {
      // L'éditeur (plein écran) est hors de la planche : un clic dedans ne doit pas la fermer.
      if (editingRef.current) return
      if (panel.current && !panel.current.contains(e.target) && !e.target.closest?.('[data-sticker-toggle]')) onClose()
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [onClose])

  useEffect(() => {
    if (tab !== 'mine' || mine) return
    fetchMyStickers()
      .then(setMine)
      .catch((err) => {
        setMine([])
        toast(err.message || 'Stickers indisponibles.', { tone: 'error' })
      })
  }, [tab, mine])

  /** image : data URL de l'éditeur photo ; video : { file, edit, duration } de l'éditeur vidéo. */
  const create = async (image, video) => {
    setEditing(null)
    setEditingVideo(null)
    setBusy(true)
    try {
      const sticker = await (video ? createVideoSticker(video.file, video.edit, video.duration) : createSticker(image))
      setMine((list) => [sticker, ...(list ?? []).filter((x) => x.id !== sticker.id)])
      toast('Sticker ajouté à vos stickers')
    } catch (err) {
      toast(err.message || 'Création du sticker impossible.', { tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const remove = async (id) => {
    const before = mine
    setMine((list) => list.filter((x) => x.id !== id))
    try {
      await deleteSticker(id)
    } catch (err) {
      setMine(before)
      toast(err.message || 'Suppression impossible.', { tone: 'error' })
    }
  }

  const tabClass = (on) => `rounded-full px-3 py-1 text-xs font-semibold transition ${on ? 'bg-primary text-on-primary' : 'text-muted hover:bg-surface-strong hover:text-fg'}`

  return (
    <motion.div
      ref={panel}
      role="dialog"
      aria-label="Stickers"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 8 }}
      transition={{ duration: 0.15 }}
      className="mb-2 rounded-2xl border border-line bg-surface p-2 shadow-lg"
    >
      <div className="mb-2 flex items-center gap-1">
        <button type="button" onClick={() => setTab('kiff')} aria-pressed={tab === 'kiff'} className={tabClass(tab === 'kiff')}>
          Kiff
        </button>
        <button type="button" onClick={() => setTab('mine')} aria-pressed={tab === 'mine'} className={tabClass(tab === 'mine')}>
          Mes stickers
        </button>
        {tab === 'mine' && mine?.length > 0 && (
          <button type="button" onClick={() => setManage((m) => !m)} className="ml-auto rounded-full px-3 py-1 text-xs font-medium text-primary hover:bg-primary/10">
            {manage ? 'Terminé' : 'Gérer'}
          </button>
        )}
      </div>
      <div className="max-h-56 overflow-y-auto" data-lenis-prevent>
        {tab === 'kiff' ? (
          <div className="grid grid-cols-4 gap-1 sm:grid-cols-6">
            {STICKERS.map((s) => (
              <motion.button
                key={s.id}
                type="button"
                whileHover={{ scale: 1.08, rotate: -3 }}
                whileTap={{ scale: 0.9 }}
                disabled={disabled}
                onClick={() => onPick(s.id)}
                title={s.label}
                className="grid place-items-center rounded-xl p-1 hover:bg-surface-strong disabled:opacity-50"
              >
                <Sticker id={s.id} size={64} />
              </motion.button>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-4 gap-1 sm:grid-cols-6">
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              disabled={busy}
              className="grid aspect-square place-items-center rounded-xl border-2 border-dashed border-line text-primary transition hover:border-primary disabled:opacity-50"
              aria-label="Créer un sticker à partir d'une photo ou d'une courte vidéo"
              title="Créer un sticker"
            >
              {busy ? <KiffLoader size={20} /> : <Plus size={22} />}
            </button>
            {mine === null && (
              <div className="col-span-3 grid place-items-center py-4">
                <KiffLoader size={20} />
              </div>
            )}
            {mine?.map((s) => (
              <div key={s.id} className="relative">
                <motion.button
                  type="button"
                  whileHover={{ scale: manage ? 1 : 1.08 }}
                  whileTap={{ scale: 0.9 }}
                  disabled={disabled || manage}
                  onClick={() => onPickCustom(s.id)}
                  className="grid w-full place-items-center rounded-xl p-1 hover:bg-surface-strong disabled:cursor-default"
                  aria-label="Envoyer ce sticker"
                >
                  <CustomSticker src={s.url} size={64} video={s.kind === 'video'} />
                </motion.button>
                {manage && (
                  <button
                    type="button"
                    onClick={() => remove(s.id)}
                    aria-label="Supprimer ce sticker"
                    className="absolute -right-1 -top-1 grid h-6 w-6 place-items-center rounded-full bg-red-500 text-white shadow"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            ))}
            {mine?.length === 0 && (
              <p className="col-span-3 self-center px-2 text-xs text-muted">Créez vos propres stickers à partir d’une photo ou d’une vidéo (10 s une fois coupée) : touchez +.</p>
            )}
          </div>
        )}
      </div>
      <input
        ref={fileInput}
        type="file"
        accept={`${ACCEPTED_IMAGES},video/*`}
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (!file) return
          // Une photo passe par l'éditeur photo (détourage, recadrage), une vidéo par l'éditeur vidéo (coupe, carré, filtres…).
          if (!file.type.startsWith('video/')) return setEditing(file)
          if (file.size > MAX_VIDEO_STICKER_BYTES) return toast('Vidéo trop lourde pour un sticker (30 Mo maximum).', { tone: 'error' })
          setEditingVideo({ file, url: URL.createObjectURL(file) })
        }}
      />
      <AnimatePresence>
        {editing && (
          <MediaEditor file={editing} defaultRatio="1:1" transparent title="Créer un sticker" confirmLabel="Créer" onDone={create} onCancel={cancelEdit} />
        )}
        {editingVideo && (
          <VideoEditor
            key={editingVideo.url}
            src={editingVideo.url}
            mode="sticker"
            onDone={(edit, duration) => create(null, { file: editingVideo.file, edit, duration })}
            onCancel={cancelVideo}
          />
        )}
      </AnimatePresence>
    </motion.div>
  )
}
