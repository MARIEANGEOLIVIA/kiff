import { Suspense, lazy, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from 'motion/react'
import { ArrowRight } from 'lucide-react'
import RevealText from './RevealText'
import HeroFilm from './HeroFilm'
import { SCENES } from './heroScenes'
import { SCENE_COLORS, useTheme } from '../../lib/theme'
import { CROWD } from '../../lib/people'
import { AvatarStack } from '../ui/Avatar'

const NetworkScene = lazy(() => import('./NetworkScene'))

function canUseWebGL() {
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl')
    const lowEnd = (navigator.hardwareConcurrency ?? 8) <= 2
    return Boolean(gl) && !lowEnd
  } catch {
    return false
  }
}

export default function Hero() {
  const { theme } = useTheme()
  const reduced = useReducedMotion()
  const [webglOk] = useState(canUseWebGL)
  const webgl = webglOk && !reduced
  const [scene, setScene] = useState(0)
  const { scrollY } = useScroll()
  const contentY = useTransform(scrollY, [0, 700], [0, 120])
  const contentOpacity = useTransform(scrollY, [0, 550], [1, 0])

  return (
    <section id="top" className="relative flex min-h-[100svh] items-center overflow-hidden px-5 pb-16 pt-28">
      {/* Fond : halo + réseau 3D discret (ou rien si mouvement réduit). */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute right-[10%] top-1/3 h-[55vmax] w-[55vmax] -translate-y-1/2 rounded-full bg-glow opacity-40 blur-[120px]" />
        {webgl && (
          <Suspense fallback={null}>
            <div className="absolute inset-0 opacity-50">
              <NetworkScene key={theme} colors={SCENE_COLORS[theme]} />
            </div>
          </Suspense>
        )}
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-bg to-transparent" />
      </div>

      <div className="relative z-10 mx-auto grid w-full max-w-6xl items-center gap-12 lg:grid-cols-[1.05fr_0.95fr]">
        {/* Texte (parallaxe au scroll ; le film, lui, reste visible) */}
        <motion.div style={reduced ? undefined : { y: contentY, opacity: contentOpacity }} className="text-center lg:text-left">
          <motion.span
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="glass mb-7 inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium text-muted"
          >
            <span className="h-2 w-2 rounded-full bg-primary" style={{ animation: 'pulse-ring 1.8s infinite' }} />
            Le réseau social qui vous ressemble
          </motion.span>

          <RevealText
            as="h1"
            text="Partagez vos moments, gardez le lien."
            className="font-display text-5xl font-bold leading-[1.02] tracking-tight text-fg sm:text-6xl xl:text-7xl"
            delay={0.4}
          />

          {/* Légende synchronisée avec le plan en cours du film */}
          <div className="mt-6 h-8 overflow-hidden" aria-live="polite">
            <AnimatePresence mode="wait">
              <motion.p
                key={scene}
                initial={{ y: 24, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: -24, opacity: 0 }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                className="text-gradient font-display text-xl font-semibold sm:text-2xl"
              >
                {SCENES[scene].caption}
              </motion.p>
            </AnimatePresence>
          </div>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 1, duration: 0.8 }}
            className="mx-auto mt-4 max-w-xl text-base text-muted sm:text-lg lg:mx-0"
          >
            Publiez, racontez votre journée en stories, réagissez et discutez avec ceux qui comptent. Simple, rapide, à vous.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 1.2, duration: 0.8 }}
            className="mt-9 flex flex-col items-center gap-3 sm:flex-row sm:justify-center lg:justify-start"
          >
            <a
              href="/register"
              className="group inline-flex items-center gap-2 rounded-2xl bg-primary px-6 py-3.5 font-semibold text-on-primary shadow-xl shadow-glow transition hover:-translate-y-0.5"
            >
              Rejoindre Kiff
              <ArrowRight size={18} className="transition group-hover:translate-x-1" />
            </a>
            <a href="#app" className="glass rounded-2xl px-6 py-3.5 font-semibold text-fg transition hover:-translate-y-0.5">
              Découvrir l'app
            </a>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 1.5, duration: 0.8 }}
            className="mt-8 flex items-center justify-center gap-3 text-sm text-muted lg:justify-start"
          >
            <AvatarStack people={CROWD.slice(0, 5)} size="h-9 w-9" />
            <span>
              <strong className="font-semibold text-fg">120 000+</strong> personnes partagent déjà leurs moments
            </span>
          </motion.div>
        </motion.div>

        {/* Film */}
        <motion.div
          initial={{ opacity: 0, y: 40, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ delay: 0.5, duration: 1, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto w-full max-w-[440px]"
        >
          <HeroFilm onSceneChange={setScene} />
        </motion.div>
      </div>
    </section>
  )
}
