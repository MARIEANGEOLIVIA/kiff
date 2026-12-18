import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { Link } from 'react-router-dom'
import { scrollToTarget } from '../../lib/smoothScroll'
import ThemeToggle from '../ui/ThemeToggle'

const LINKS = [
  ['#app', "L'app"],
  ['#fonctionnalites', 'Fonctionnalités'],
  ['#comment', 'Comment ça marche'],
  ['#avis', 'Avis'],
]

export function Logo() {
  return (
    <span className="flex items-center gap-2 font-display text-lg font-bold tracking-tight text-fg">
      <span className="relative grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-grad-from via-grad-via to-grad-to">
        <span className="h-2.5 w-2.5 rounded-full bg-bg" />
      </span>
      Kiff
    </span>
  )
}

export default function Header() {
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const go = (e, href) => {
    e.preventDefault()
    scrollToTarget(href)
  }

  return (
    <motion.header
      initial={{ y: -80, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-x-0 top-0 z-40 px-4 pt-3"
    >
      <nav
        aria-label="Navigation principale"
        className={`mx-auto flex max-w-6xl items-center justify-between rounded-2xl px-4 py-2.5 transition-all duration-500 ${
          scrolled ? 'glass shadow-lg shadow-black/5' : 'border border-transparent'
        }`}
      >
        <a href="#top" onClick={(e) => go(e, '#top')} aria-label="Kiff, retour en haut">
          <Logo />
        </a>
        <ul className="hidden items-center gap-7 text-sm text-muted md:flex">
          {LINKS.map(([href, label]) => (
            <li key={href}>
              <a href={href} onClick={(e) => go(e, href)} className="transition-colors hover:text-fg">
                {label}
              </a>
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-1 sm:gap-2">
          <ThemeToggle />
          <Link to="/login" className="rounded-xl px-3 py-2 text-sm font-medium text-fg transition hover:bg-surface sm:px-3.5">
            Se connecter
          </Link>
          <Link
            to="/register"
            className="hidden rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-on-primary transition hover:-translate-y-0.5 hover:shadow-lg hover:shadow-glow sm:inline-block"
          >
            Créer un compte
          </Link>
        </div>
      </nav>
    </motion.header>
  )
}
