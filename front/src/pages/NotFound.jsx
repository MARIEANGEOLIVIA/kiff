import { Link, useLocation } from 'react-router-dom'
import { motion } from 'motion/react'
import { Logo } from '../components/landing/Header'

/** Page 404, aussi affichée pour les pages pas encore construites. */
export default function NotFound() {
  const { pathname } = useLocation()
  return (
    <main className="grid min-h-svh place-items-center bg-bg px-6 text-center text-fg">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        <div className="mb-10 flex justify-center">
          <Logo />
        </div>
        <p className="text-gradient font-display text-8xl font-bold">404</p>
        <h1 className="mt-4 font-display text-2xl font-semibold">Cette page n’existe pas encore</h1>
        <p className="mt-2 text-muted">
          <code className="font-mono">{pathname}</code> est en construction ou introuvable.
        </p>
        <Link to="/" className="mt-8 inline-block rounded-xl bg-primary px-5 py-3 font-semibold text-on-primary transition hover:-translate-y-0.5">
          Retour à l’accueil
        </Link>
      </motion.div>
    </main>
  )
}
