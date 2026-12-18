import { useLayoutEffect, useRef } from 'react'
import { motion } from 'motion/react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { UserRoundPlus, Users, Sparkles } from 'lucide-react'
import RevealText from './RevealText'

gsap.registerPlugin(ScrollTrigger)

const STEPS = [
  { Icon: UserRoundPlus, title: 'Créez votre compte', text: 'En 30 secondes, par email ou avec Google.' },
  { Icon: Users, title: 'Suivez vos proches', text: 'On vous suggère les personnes qui vous ressemblent.' },
  { Icon: Sparkles, title: 'Partagez', text: 'Posts, stories, loops : racontez votre histoire.' },
]

/** 3 étapes reliées par un tracé SVG qui se dessine au scroll. */
export default function HowItWorks() {
  const section = useRef(null)
  const path = useRef(null)

  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      const el = path.current
      const length = el.getTotalLength()
      gsap.set(el, { strokeDasharray: length, strokeDashoffset: length })
      gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
        gsap.to(el, {
          strokeDashoffset: 0,
          ease: 'none',
          scrollTrigger: { trigger: section.current, start: 'top 70%', end: 'bottom 70%', scrub: true },
        })
      })
      gsap.matchMedia().add('(prefers-reduced-motion: reduce)', () => gsap.set(el, { strokeDashoffset: 0 }))
    }, section)
    return () => ctx.revert()
  }, [])

  return (
    <section id="comment" ref={section} data-tone="bg" className="relative px-5 py-28">
      <div className="mx-auto max-w-6xl">
        <p className="mb-3 text-center text-sm font-semibold uppercase tracking-[0.2em] text-primary">Comment ça marche</p>
        <RevealText text="Trois étapes, c'est tout." className="text-center font-display text-4xl font-bold text-fg sm:text-5xl" />

        <div className="relative mt-20">
          <svg className="absolute inset-x-0 top-8 hidden h-40 w-full md:block" viewBox="0 0 1000 160" preserveAspectRatio="none" fill="none" aria-hidden="true">
            <defs>
              <linearGradient id="howGrad" x1="0" x2="1">
                <stop offset="0%" stopColor="var(--grad-from)" />
                <stop offset="50%" stopColor="var(--grad-via)" />
                <stop offset="100%" stopColor="var(--grad-to)" />
              </linearGradient>
            </defs>
            <path ref={path} d="M 160 30 C 330 160, 400 -40, 500 30 S 700 160, 840 30" stroke="url(#howGrad)" strokeWidth="3" strokeLinecap="round" />
          </svg>

          <ol className="relative grid gap-12 md:grid-cols-3">
            {STEPS.map(({ Icon, title, text }, i) => (
              <motion.li
                key={title}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.6 }}
                transition={{ delay: i * 0.2, duration: 0.7 }}
                className="flex flex-col items-center text-center"
              >
                <span className="relative grid h-16 w-16 place-items-center rounded-2xl border border-line bg-surface-strong text-primary shadow-xl shadow-black/5">
                  <Icon size={26} />
                  <span className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full bg-primary text-xs font-bold text-on-primary">
                    {i + 1}
                  </span>
                </span>
                <h3 className="mt-6 font-display text-xl font-semibold text-fg">{title}</h3>
                <p className="mt-2 max-w-xs text-muted">{text}</p>
              </motion.li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}
