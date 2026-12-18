import { motion, useScroll, useSpring } from 'motion/react'

/** Barre de progression du scroll en haut de page. */
export function ScrollProgress() {
  const { scrollYProgress } = useScroll()
  const scaleX = useSpring(scrollYProgress, { stiffness: 120, damping: 24 })
  return (
    <motion.div
      style={{ scaleX }}
      className="fixed inset-x-0 top-0 z-50 h-[3px] origin-left bg-gradient-to-r from-grad-from via-grad-via to-grad-to"
      aria-hidden="true"
    />
  )
}
