import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useAnimationFrame, useMotionValue, useReducedMotion, useTransform } from 'motion/react'
import { Bell, Check, Heart, MessageCircle, Pause, Play, Send, UserPlus } from 'lucide-react'
import { PhoneFrame } from './PhoneScreens'
import { SCENES } from './heroScenes'

/*
 * « Film » du hero : une petite histoire en 4 plans, jouée en boucle comme une vidéo.
 * 1. Deux amies se rencontrent  2. L'une montre Kiff à l'autre
 * 3. Tout le monde réagit        4. Présentation de l'application
 * Ce n'est pas un fichier vidéo : photos + animations (léger, net, et modifiable).
 */

const IMG = {
  rencontre: '/images/hero/rencontre.jpg',
  partage: '/images/hero/partage.jpg',
  reaction: '/images/hero/reaction.jpg',
}


const SCENE_MS = 4800

/** Photo plein cadre avec zoom lent (effet « Ken Burns »). */
function KenBurns({ src, from = 1.02, to = 1.14, origin = 'center', position = 'center' }) {
  return (
    <motion.img
      src={src}
      alt=""
      initial={{ scale: from }}
      animate={{ scale: to }}
      transition={{ duration: SCENE_MS / 1000 + 1, ease: 'linear' }}
      style={{ transformOrigin: origin, objectPosition: position }}
      className="absolute inset-0 h-full w-full object-cover"
    />
  )
}

function Chip({ children, className = '', delay = 0.6 }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16, scale: 0.9 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay, type: 'spring', stiffness: 220, damping: 18 }}
      className={`absolute flex items-center gap-2.5 rounded-2xl border border-white/25 bg-white/85 py-2 pl-2 pr-4 text-[13px] font-medium text-[#011c40] shadow-2xl backdrop-blur-md ${className}`}
    >
      {children}
    </motion.div>
  )
}

const Face = ({ src, position = 'center', className = 'h-9 w-9' }) => (
  <img src={src} alt="" className={`shrink-0 rounded-full object-cover ${className}`} style={{ objectPosition: position }} />
)

/* ---------- Plans ---------- */

function SceneRencontre() {
  return (
    <>
      <KenBurns src={IMG.rencontre} origin="50% 35%" position="50% 30%" />
      <Chip className="left-4 top-16" delay={0.9}>
        <span className="grid h-9 w-9 place-items-center rounded-full bg-[#26658c] text-white">📍</span>
        Abidjan · samedi, 16 h
      </Chip>
      <Chip className="bottom-6 right-4" delay={1.8}>
        <Face src={IMG.rencontre} position="30% 30%" />
        « Trop contente de te rencontrer ! »
      </Chip>
    </>
  )
}

function ScenePartage() {
  return (
    <>
      <KenBurns src={IMG.partage} from={1.12} to={1.02} origin="35% 40%" position="50% 40%" />
      {/* Notification qui tombe du haut, comme sur un téléphone */}
      <motion.div
        initial={{ y: -90, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.7, type: 'spring', stiffness: 180, damping: 20 }}
        className="absolute inset-x-4 top-[4.5rem] flex items-center gap-3 rounded-2xl bg-white/90 p-3 text-[#011c40] shadow-2xl backdrop-blur-md"
      >
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#023859] to-[#54acbf] font-display font-bold text-white">K</span>
        <span className="min-w-0 flex-1 text-[13px] leading-tight">
          <strong className="block">Kiff · maintenant</strong>
          Nia veut vous ajouter en amie
        </span>
        <Bell size={16} className="text-[#26658c]" />
      </motion.div>
      <Chip className="bottom-6 left-4" delay={2.2}>
        <span className="grid h-9 w-9 place-items-center rounded-full bg-emerald-500 text-white">
          <Check size={18} />
        </span>
        Vous êtes maintenant amies 🎉
      </Chip>
    </>
  )
}

const BURST = ['❤️', '😂', '🔥', '😮', '👏', '❤️', '🔥', '😂', '❤️', '👏', '😍', '🔥']

function SceneReaction() {
  const [count, setCount] = useState(1180)
  useEffect(() => {
    const t = setInterval(() => setCount((c) => c + 7), 90)
    return () => clearInterval(t)
  }, [])
  return (
    <>
      <KenBurns src={IMG.reaction} origin="50% 40%" position="45% 35%" />
      {/* Réactions qui s'envolent */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {BURST.map((e, i) => (
          <motion.span
            key={i}
            initial={{ y: 0, opacity: 0, scale: 0.6 }}
            animate={{ y: -320 - (i % 4) * 40, opacity: [0, 1, 1, 0], scale: [0.6, 1.2, 1, 0.9], x: (i % 2 ? 1 : -1) * (10 + (i % 5) * 8) }}
            transition={{ delay: 0.5 + i * 0.22, duration: 2.6, ease: 'easeOut' }}
            className="absolute bottom-16 text-3xl drop-shadow-lg"
            style={{ left: `${12 + ((i * 37) % 70)}%` }}
          >
            {e}
          </motion.span>
        ))}
      </div>
      <Chip className="bottom-6 left-4" delay={0.8}>
        <span className="flex -space-x-1 text-base">❤️😂🔥</span>
        <span className="tabular-nums">{count.toLocaleString('fr-FR')} réactions</span>
      </Chip>
      <Chip className="right-4 top-16" delay={1.6}>
        <MessageCircle size={16} className="text-[#26658c]" />
        « Je suis mort de rire 😂 »
      </Chip>
    </>
  )
}

function SceneApp() {
  const [likes, setLikes] = useState(318)
  useEffect(() => {
    const t = setInterval(() => setLikes((l) => l + 3), 120)
    return () => clearInterval(t)
  }, [])
  const stories = [
    [IMG.rencontre, '30% 25%', 'Awa'],
    [IMG.rencontre, '72% 30%', 'Nia'],
    [IMG.partage, '35% 25%', 'Lisa'],
    [IMG.reaction, '70% 30%', 'Yao'],
  ]
  return (
    <div className="absolute inset-0 flex items-center justify-center overflow-hidden bg-gradient-to-br from-[#011c40] via-[#023859] to-[#26658c]">
      <motion.div
        className="absolute h-[70%] w-[70%] rounded-full bg-[#54acbf] opacity-40 blur-[90px]"
        animate={{ scale: [0.9, 1.1, 0.9] }}
        transition={{ duration: 5, repeat: Infinity }}
      />
      <motion.div initial={{ y: 80, opacity: 0, rotate: -4 }} animate={{ y: 0, opacity: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 90, damping: 16 }}>
        <PhoneFrame className="w-[210px] sm:w-[230px]">
          <div className="flex h-full flex-col bg-white text-[#011c40]">
            <div className="flex items-center justify-between px-3 pb-1.5 pt-7">
              <span className="font-display text-base font-bold">Kiff</span>
              <span className="flex gap-2 text-[#26658c]">
                <Heart size={15} />
                <Send size={15} />
              </span>
            </div>
            <div className="flex gap-2 px-3 py-1.5">
              {stories.map(([src, pos, name], i) => (
                <motion.span
                  key={name}
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 0.5 + i * 0.12, type: 'spring' }}
                  className="flex flex-col items-center gap-0.5 text-[8px]"
                >
                  <span className="rounded-full bg-gradient-to-tr from-[#54acbf] to-[#023859] p-[2px]">
                    <Face src={src} position={pos} className="h-9 w-9 border-2 border-white" />
                  </span>
                  {name}
                </motion.span>
              ))}
            </div>
            <motion.div
              initial={{ y: 30, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 1, duration: 0.6 }}
              className="mx-2 mt-1 overflow-hidden rounded-xl border border-black/5"
            >
              <div className="flex items-center gap-1.5 p-2 text-[9px]">
                <Face src={IMG.rencontre} position="30% 25%" className="h-5 w-5" />
                <strong>Awa</strong> <span className="text-[#26658c]">avec Nia · Abidjan</span>
              </div>
              <img src={IMG.rencontre} alt="" className="aspect-square w-full object-cover" style={{ objectPosition: '50% 30%' }} />
              <div className="flex items-center gap-2 p-2 text-[9px]">
                <motion.span animate={{ scale: [1, 1.35, 1] }} transition={{ duration: 0.6, repeat: Infinity, repeatDelay: 1.2 }}>
                  <Heart size={13} className="fill-red-500 text-red-500" />
                </motion.span>
                <span className="tabular-nums font-semibold">{likes}</span>
                <MessageCircle size={13} className="ml-1" /> 42
              </div>
            </motion.div>
          </div>
        </PhoneFrame>
      </motion.div>
      <Chip className="left-3 top-[44%] sm:left-4" delay={1.6}>
        <UserPlus size={16} className="text-[#26658c]" /> 2 nouveaux amis
      </Chip>
      <Chip className="bottom-8 right-3 sm:right-4" delay={2.3}>
        <Face src={IMG.reaction} position="70% 30%" /> Yao a réagi 😂
      </Chip>
    </div>
  )
}

const RENDER = { rencontre: SceneRencontre, partage: ScenePartage, reaction: SceneReaction, app: SceneApp }

/* ---------- Lecteur ---------- */

function Segment({ index, current, progress, onSelect, label }) {
  const scaleX = useTransform(progress, (p) => (index < current ? 1 : index > current ? 0 : p))
  return (
    <button type="button" onClick={() => onSelect(index)} aria-label={`Aller au plan : ${label}`} className="group flex-1 py-2">
      <span className="block h-[3px] overflow-hidden rounded-full bg-white/35 transition group-hover:bg-white/55">
        <motion.span style={{ scaleX }} className="block h-full origin-left bg-white" />
      </span>
    </button>
  )
}

export default function HeroFilm({ onSceneChange }) {
  const reduced = useReducedMotion()
  const [scene, setScene] = useState(reduced ? SCENES.length - 1 : 0)
  const [paused, setPaused] = useState(Boolean(reduced))
  const [visible, setVisible] = useState(true)
  const progress = useMotionValue(0)
  const root = useRef(null)

  // Pause automatique hors écran ou onglet caché (économie de batterie).
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.25 })
    io.observe(root.current)
    const onVis = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', onVis)
    return () => {
      io.disconnect()
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [])

  useEffect(() => {
    onSceneChange?.(scene)
  }, [scene, onSceneChange])

  const goTo = (i) => {
    progress.set(0)
    setScene((i + SCENES.length) % SCENES.length)
  }

  useAnimationFrame((_, delta) => {
    if (paused || !visible) return
    const next = progress.get() + delta / SCENE_MS
    if (next >= 1) goTo(scene + 1)
    else progress.set(next)
  })

  const Scene = RENDER[SCENES[scene].id]

  return (
    <div ref={root} className="relative">
      <div
        className="relative aspect-[4/5] w-full overflow-hidden rounded-[2rem] bg-[#011c40] shadow-[0_50px_100px_-40px_var(--glow)] ring-1 ring-line"
        role="region"
        aria-roledescription="vidéo"
        aria-label={`Histoire Kiff, plan ${scene + 1} sur ${SCENES.length} : ${SCENES[scene].chapter}`}
      >
        <AnimatePresence initial={false}>
          <motion.div
            key={scene}
            className="absolute inset-0"
            initial={{ opacity: 0, scale: 1.04 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
          >
            <Scene />
          </motion.div>
        </AnimatePresence>

        {/* Dégradés de lisibilité */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/45 to-transparent" />

        {/* Barre de progression façon story + contrôles */}
        <div className="absolute inset-x-3 top-2 flex items-center gap-1.5">
          {SCENES.map((s, i) => (
            <Segment key={s.id} index={i} current={scene} progress={progress} onSelect={goTo} label={s.chapter} />
          ))}
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? 'Lire la vidéo' : 'Mettre en pause'}
            className="ml-1 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-black/30 text-white backdrop-blur transition hover:bg-black/50"
          >
            {paused ? <Play size={14} className="fill-white" /> : <Pause size={14} className="fill-white" />}
          </button>
        </div>
        <AnimatePresence mode="wait">
          <motion.span
            key={scene}
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="absolute left-4 top-9 text-[11px] font-semibold uppercase tracking-[0.18em] text-white/90 drop-shadow"
          >
            {String(scene + 1).padStart(2, '0')} · {SCENES[scene].chapter}
          </motion.span>
        </AnimatePresence>
      </div>
    </div>
  )
}
