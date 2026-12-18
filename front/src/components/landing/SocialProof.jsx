import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, animate, motion, useInView, useReducedMotion } from 'motion/react'
import { Quote } from 'lucide-react'
import Avatar from '../ui/Avatar'
import { PEOPLE } from '../../lib/people'

const STATS = [
  { value: 120000, suffix: '+', label: 'membres' },
  { value: 2.4, suffix: ' M', label: 'publications', decimals: 1 },
  { value: 98, suffix: ' %', label: 'de satisfaction' },
]

const TESTIMONIALS = [
  { person: PEOPLE.thandiwe, name: 'Thandiwe, 24 ans · Johannesburg', text: 'Enfin un réseau où je vois vraiment mes amis. Les stories sont super fluides.' },
  { person: PEOPLE.didier, name: 'Didier, 31 ans · Abidjan', text: 'J’utilise les loops tous les soirs. L’interface est propre, rien ne me gêne.' },
  { person: PEOPLE.awa, name: 'Awa, 27 ans · Ouagadougou', text: 'La messagerie est rapide et je garde le contrôle de qui voit mes posts.' },
]

function Counter({ value, suffix, decimals = 0 }) {
  const ref = useRef(null)
  const inView = useInView(ref, { once: true, amount: 0.8 })
  const [display, setDisplay] = useState(0)

  useEffect(() => {
    if (!inView) return undefined
    const controls = animate(0, value, { duration: 2, ease: [0.22, 1, 0.36, 1], onUpdate: setDisplay })
    return () => controls.stop()
  }, [inView, value])

  const text = display.toLocaleString('fr-FR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
  return (
    <span ref={ref} className="tabular-nums">
      {text}
      {suffix}
    </span>
  )
}

export default function SocialProof() {
  const [index, setIndex] = useState(0)
  const reduced = useReducedMotion()

  useEffect(() => {
    if (reduced) return undefined
    const id = setInterval(() => setIndex((i) => (i + 1) % TESTIMONIALS.length), 4500)
    return () => clearInterval(id)
  }, [reduced])

  const t = TESTIMONIALS[index]

  return (
    <section id="avis" data-tone="bg" className="px-5 py-28">
      <div className="mx-auto max-w-5xl">
        <div className="grid gap-6 sm:grid-cols-3">
          {STATS.map((s) => (
            <div key={s.label} className="rounded-[var(--radius-xl2)] border border-line bg-surface p-8 text-center">
              <p className="text-gradient font-display text-5xl font-bold">
                <Counter {...s} />
              </p>
              <p className="mt-2 text-muted">{s.label}</p>
            </div>
          ))}
        </div>

        <div className="relative mt-16 min-h-56 overflow-hidden rounded-[var(--radius-xl2)] border border-line bg-surface-strong p-10 text-center shadow-xl shadow-black/5">
          <Quote className="mx-auto mb-5 text-primary" size={32} aria-hidden="true" />
          <AnimatePresence mode="wait">
            <motion.blockquote
              key={t.name}
              initial={{ opacity: 0, y: 20, filter: 'blur(6px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              exit={{ opacity: 0, y: -20, filter: 'blur(6px)' }}
              transition={{ duration: 0.5 }}
            >
              <p className="mx-auto max-w-2xl font-display text-2xl leading-snug text-fg">« {t.text} »</p>
              <footer className="mt-6 flex items-center justify-center gap-3 text-sm text-muted">
                <Avatar person={t.person} size="h-12 w-12" className="rounded-full ring-2 ring-primary ring-offset-2 ring-offset-surface-strong" />
                <span className="text-left">
                  <span className="block font-semibold text-fg">{t.name}</span>
                  @{t.person.handle}
                </span>
              </footer>
            </motion.blockquote>
          </AnimatePresence>
          <div className="mt-6 flex justify-center gap-2" role="tablist" aria-label="Témoignages">
            {TESTIMONIALS.map((item, i) => (
              <button
                key={item.name}
                type="button"
                role="tab"
                aria-selected={i === index}
                aria-label={`Témoignage ${i + 1}`}
                onClick={() => setIndex(i)}
                className={`h-2 rounded-full transition-all duration-500 ${i === index ? 'w-8 bg-primary' : 'w-2 bg-line'}`}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
