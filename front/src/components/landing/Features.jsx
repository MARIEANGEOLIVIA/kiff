import { motion, useMotionValue, useSpring, useTransform } from 'motion/react'
import { CircleDot, Clapperboard, MessageSquareText, MessagesSquare, PenSquare } from 'lucide-react'
import RevealText from './RevealText'

const FEATURES = [
  { Icon: PenSquare, title: 'Publier', text: 'Texte, jusqu’à 4 images ou une vidéo. Hashtags, mentions et visibilité au choix.', wide: true },
  { Icon: CircleDot, title: 'Stories', text: 'Partagez l’instant. Elles disparaissent après 24 h.' },
  { Icon: MessageSquareText, title: 'Commenter', text: 'Répondez, réagissez, lancez la conversation.' },
  { Icon: MessagesSquare, title: 'Messages', text: 'Discussions privées en temps réel, « en train d’écrire » inclus.' },
  { Icon: Clapperboard, title: 'Loops', text: 'Vidéos courtes verticales, à faire défiler sans fin.', wide: true },
]

/** Carte avec inclinaison 3D légère qui suit la souris. */
function TiltCard({ Icon, title, text, wide, index }) {
  const mx = useMotionValue(0.5)
  const my = useMotionValue(0.5)
  const rx = useSpring(useTransform(my, [0, 1], [7, -7]), { stiffness: 200, damping: 18 })
  const ry = useSpring(useTransform(mx, [0, 1], [-7, 7]), { stiffness: 200, damping: 18 })

  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    mx.set((e.clientX - r.left) / r.width)
    my.set((e.clientY - r.top) / r.height)
  }
  const reset = () => {
    mx.set(0.5)
    my.set(0.5)
  }

  return (
    <motion.article
      initial={{ opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.3 }}
      transition={{ delay: index * 0.08, duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      onPointerMove={onMove}
      onPointerLeave={reset}
      style={{ rotateX: rx, rotateY: ry, transformPerspective: 900 }}
      className={`group relative overflow-hidden rounded-[var(--radius-xl2)] border border-line bg-surface p-7 ${wide ? 'md:col-span-2' : ''}`}
    >
      <div className="absolute -right-16 -top-16 h-44 w-44 rounded-full bg-glow opacity-0 blur-3xl transition-opacity duration-500 group-hover:opacity-70" />
      <motion.span
        whileHover={{ rotate: -8, scale: 1.1 }}
        className="relative mb-6 grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-grad-from via-grad-via to-grad-to text-on-primary shadow-lg"
      >
        <Icon size={22} />
      </motion.span>
      <h3 className="relative font-display text-2xl font-semibold text-fg">{title}</h3>
      <p className="relative mt-2 max-w-sm text-muted">{text}</p>
    </motion.article>
  )
}

export default function Features() {
  return (
    <section id="fonctionnalites" data-tone="bg" className="px-5 py-28">
      <div className="mx-auto max-w-6xl">
        <p className="mb-3 text-sm font-semibold uppercase tracking-[0.2em] text-primary">Fonctionnalités</p>
        <RevealText text="Tout ce qu'il faut, rien de trop." className="max-w-2xl font-display text-4xl font-bold leading-tight text-fg sm:text-5xl" />
        <div className="mt-14 grid gap-5 md:grid-cols-3">
          {FEATURES.map((f, i) => (
            <TiltCard key={f.title} {...f} index={i} />
          ))}
        </div>
      </div>
    </section>
  )
}
