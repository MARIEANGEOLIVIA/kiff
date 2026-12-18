import { Flag, Globe } from 'lucide-react'
import { Logo } from './Header'
import { useReport } from '../../lib/reportContext'

export default function Footer() {
  const { reportProblem } = useReport()
  return (
    <footer className="border-t border-line px-5 py-12">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 md:flex-row md:items-center md:justify-between">
        <div>
          <Logo />
          <p className="mt-2 text-sm text-muted">© 2026 Kiff. Tous droits réservés.</p>
        </div>
        <nav aria-label="Liens légaux" className="flex flex-wrap gap-6 text-sm text-muted">
          <a href="/terms" className="hover:text-fg">Conditions</a>
          <a href="/privacy" className="hover:text-fg">Confidentialité</a>
          <a href="#" className="hover:text-fg">Instagram</a>
          <a href="#" className="hover:text-fg">LinkedIn</a>
          <button type="button" onClick={reportProblem} className="flex items-center gap-1.5 hover:text-fg">
            <Flag size={14} aria-hidden="true" /> Signaler un problème
          </button>
        </nav>
        <label className="flex items-center gap-2 text-sm text-muted">
          <Globe size={16} aria-hidden="true" />
          <span className="sr-only">Langue</span>
          <select className="rounded-lg border border-line bg-surface px-2 py-1.5 text-fg" defaultValue="fr">
            <option value="fr">Français</option>
            <option value="en">English</option>
          </select>
        </label>
      </div>
    </footer>
  )
}
