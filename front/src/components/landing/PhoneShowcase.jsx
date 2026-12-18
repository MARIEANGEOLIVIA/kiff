import { useLayoutEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { PhoneFrame } from './PhoneScreens'
import { SCREENS } from './screens'

gsap.registerPlugin(ScrollTrigger)

/** Section épinglée : le téléphone tourne et change d'écran selon la progression du scroll. */
export default function PhoneShowcase() {
  const section = useRef(null)
  const phone = useRef(null)
  const [step, setStep] = useState(0)

  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      const mm = gsap.matchMedia()
      mm.add('(prefers-reduced-motion: no-preference) and (min-width: 768px)', () => {
        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: section.current,
            start: 'top top',
            end: `+=${SCREENS.length * 90}%`,
            pin: true,
            scrub: true, // Lenis lisse déjà le scroll : pas de retard en plus.
            anticipatePin: 1,
            onUpdate: (self) => setStep(Math.min(SCREENS.length - 1, Math.floor(self.progress * SCREENS.length))),
          },
        })
        tl.fromTo(phone.current, { rotateY: -28, rotateX: 8, scale: 0.9 }, { rotateY: 18, rotateX: -4, scale: 1, ease: 'none' })
          .to(phone.current, { rotateY: -14, rotateX: 4, ease: 'none' })
          .to(phone.current, { rotateY: 10, rotateX: 0, scale: 1.04, ease: 'none' })
      })
    }, section)
    return () => ctx.revert()
  }, [])

  const { Screen } = SCREENS[step]

  return (
    <section id="app" ref={section} data-tone="bg-2" className="relative flex min-h-[100svh] items-center overflow-hidden px-5 py-24">
      <div className="mx-auto grid w-full max-w-6xl items-center gap-14 md:grid-cols-2">
        <div>
          <p className="mb-3 text-sm font-semibold uppercase tracking-[0.2em] text-primary">L'application</p>
          <h2 className="font-display text-4xl font-bold leading-tight text-fg sm:text-5xl">Tout votre monde, dans la poche.</h2>
          <ol className="mt-10 space-y-3">
            {SCREENS.map((s, i) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => setStep(i)}
                  aria-current={i === step}
                  className={`w-full rounded-2xl border p-4 text-left transition-all duration-500 ${
                    i === step ? 'border-line bg-surface-strong shadow-lg shadow-black/5' : 'border-transparent opacity-55 hover:opacity-90'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <span className={`grid h-7 w-7 place-items-center rounded-full text-xs font-bold ${i === step ? 'bg-primary text-on-primary' : 'bg-surface text-muted'}`}>
                      {i + 1}
                    </span>
                    <span className="font-display text-lg font-semibold text-fg">{s.title}</span>
                  </span>
                  {i === step && (
                    <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="mt-2 pl-10 text-sm text-muted">
                      {s.text}
                    </motion.p>
                  )}
                </button>
              </li>
            ))}
          </ol>
        </div>

        <div className="flex justify-center [perspective:1200px]">
          <div ref={phone} className="relative will-change-transform [transform-style:preserve-3d]">
            <div className="absolute -inset-10 rounded-full bg-glow opacity-50 blur-3xl" />
            <PhoneFrame>
              <AnimatePresence mode="wait">
                <motion.div
                  key={SCREENS[step].id}
                  initial={{ opacity: 0, scale: 1.06 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.35 }}
                  className="h-full"
                >
                  <Screen />
                </motion.div>
              </AnimatePresence>
            </PhoneFrame>
          </div>
        </div>
      </div>
    </section>
  )
}
