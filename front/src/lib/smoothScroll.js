import Lenis from 'lenis'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

const HEADER_OFFSET = -88
let lenis = null

/** Démarre Lenis synchronisé avec GSAP ScrollTrigger. Retourne la fonction de nettoyage. */
export function startSmoothScroll() {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduced) return () => {}

  lenis = new Lenis({
    // Inertie douce mais réactive : plus bas = plus « glissant », plus haut = plus direct.
    lerp: 0.09,
    smoothWheel: true,
    wheelMultiplier: 1,
    touchMultiplier: 1.2,
    // Tous les liens #ancre de la page défilent en douceur, sous le header fixe.
    anchors: { offset: HEADER_OFFSET, duration: 1.2 },
  })
  lenis.on('scroll', ScrollTrigger.update)
  const tick = (time) => lenis?.raf(time * 1000)
  gsap.ticker.add(tick)
  gsap.ticker.lagSmoothing(0)

  return () => {
    gsap.ticker.remove(tick)
    lenis?.destroy()
    lenis = null
  }
}

/** Défilement vers une ancre (#id), fluide si Lenis est actif. */
export function scrollToTarget(target) {
  if (lenis) {
    lenis.scrollTo(target, { offset: HEADER_OFFSET, duration: 1.2, easing: (t) => 1 - Math.pow(1 - t, 4) })
    return
  }
  const el = typeof target === 'string' ? document.querySelector(target) : target
  el?.scrollIntoView({ behavior: 'smooth' })
}
