import { useEffect, useRef } from 'react'
import { motion } from 'motion/react'
import { ArrowRight } from 'lucide-react'
import RevealText from './RevealText'
import { CROWD } from '../../lib/people'
import { AvatarStack } from '../ui/Avatar'

/** Particules 2D attirées par la souris. Pause hors écran, désactivées si reduced-motion. */
function Particles({ color }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined
    const ctx = canvas.getContext('2d')
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    let w = 0
    let h = 0
    let raf = 0
    let running = false
    const mouse = { x: -9999, y: -9999 }

    const resize = () => {
      w = canvas.clientWidth
      h = canvas.clientHeight
      canvas.width = w * dpr
      canvas.height = h * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()

    const parts = Array.from({ length: 90 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 0.4,
      vy: (Math.random() - 0.5) * 0.4,
      r: Math.random() * 2 + 0.6,
    }))

    const draw = () => {
      ctx.clearRect(0, 0, w, h)
      ctx.fillStyle = color
      for (const p of parts) {
        const dx = mouse.x - p.x
        const dy = mouse.y - p.y
        const d2 = dx * dx + dy * dy
        if (d2 < 30000) {
          p.vx += dx * 0.00004
          p.vy += dy * 0.00004
        }
        p.vx *= 0.99
        p.vy *= 0.99
        p.x += p.vx + 0.05
        p.y += p.vy - 0.12
        if (p.y < -5) p.y = h + 5
        if (p.x > w + 5) p.x = -5
        if (p.x < -5) p.x = w + 5
        ctx.globalAlpha = 0.35 + p.r / 5
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
        ctx.fill()
      }
      raf = requestAnimationFrame(draw)
    }

    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !running) {
        running = true
        raf = requestAnimationFrame(draw)
      } else if (!entry.isIntersecting && running) {
        running = false
        cancelAnimationFrame(raf)
      }
    })
    io.observe(canvas)

    const onMove = (e) => {
      const r = canvas.getBoundingClientRect()
      mouse.x = e.clientX - r.left
      mouse.y = e.clientY - r.top
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('resize', resize)

    return () => {
      cancelAnimationFrame(raf)
      io.disconnect()
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('resize', resize)
    }
  }, [color])

  return <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-hidden="true" />
}

export default function FinalCta() {
  return (
    <section data-tone="bg-2" className="px-5 py-24">
      <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] border border-line bg-gradient-to-br from-luna-300 via-luna-400 to-luna-400 px-6 py-24 text-center">
        <Particles color="#B5D9F3" />
        <div className="absolute left-1/2 top-0 h-64 w-[80%] -translate-x-1/2 rounded-full bg-luna-100 opacity-30 blur-[100px]" />
        <div className="relative">
          <RevealText text="Votre communauté vous attend." className="mx-auto max-w-3xl font-display text-4xl font-bold leading-tight text-white sm:text-6xl" />
          <p className="mx-auto mt-5 max-w-md text-luna-50">Gratuit, sans publicité intrusive. Créez votre compte en moins d'une minute.</p>
          <div className="mt-8 flex justify-center">
            <AvatarStack people={CROWD.slice(4, 11)} size="h-11 w-11" className="[&>img]:border-luna-400" />
          </div>
          <motion.a
            href="/register"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.97 }}
            className="group mt-10 inline-flex items-center gap-2 rounded-2xl bg-white px-7 py-4 font-semibold text-luna-400 shadow-2xl"
            style={{ animation: 'pulse-ring 2.2s infinite' }}
          >
            Créer mon compte
            <ArrowRight size={18} className="transition group-hover:translate-x-1" />
          </motion.a>
        </div>
      </div>
    </section>
  )
}
