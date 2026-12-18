import { useState } from 'react'
import { motion } from 'motion/react'
import { CheckCircle2 } from 'lucide-react'
import KiffLoader from '../ui/KiffLoader'
import { ErrorAlert } from '../auth/FormField'
import { PROBLEM_CATEGORIES, submitProblem } from '../../lib/reports'

const MIN = 10
const MAX = 1000

/** Formulaire « Signaler un problème » : catégorie, description, infos techniques facultatives. */
export default function ProblemDialog({ onDone }) {
  const [category, setCategory] = useState('BUG')
  const [description, setDescription] = useState('')
  const [includeContext, setIncludeContext] = useState(true)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  const send = async (e) => {
    e.preventDefault()
    if (description.trim().length < MIN) {
      setError(`Décrivez le problème en ${MIN} caractères minimum.`)
      return
    }
    setSending(true)
    setError('')
    try {
      await submitProblem({ category, description, includeContext })
      setDone(true)
    } catch (err) {
      setError(err?.message || 'Le message n’a pas pu être envoyé.')
    } finally {
      setSending(false)
    }
  }

  if (done) {
    return (
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="py-2 text-center">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-500/15 text-emerald-500">
          <CheckCircle2 size={34} />
        </span>
        <h3 className="mt-4 font-display text-xl font-bold">Message envoyé</h3>
        <p className="mt-2 text-sm text-muted">Merci ! Notre équipe lit chaque message pour améliorer Kiff.</p>
        <button type="button" onClick={onDone} className="mt-6 h-11 w-full rounded-xl border border-line font-semibold text-fg transition hover:bg-surface">
          Fermer
        </button>
      </motion.div>
    )
  }

  return (
    <form onSubmit={send} noValidate className="space-y-4">
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-fg">De quoi s’agit-il ?</legend>
        <div className="flex flex-wrap gap-2">
          {PROBLEM_CATEGORIES.map((c) => (
            <label
              key={c.id}
              className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-sm transition has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-primary/20 ${
                category === c.id ? 'border-primary bg-primary text-on-primary' : 'border-line text-fg hover:bg-surface'
              }`}
            >
              <input type="radio" name="category" value={c.id} checked={category === c.id} onChange={() => setCategory(c.id)} className="sr-only" />
              {c.label}
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <label htmlFor="problem-description" className="mb-1.5 block text-sm font-medium text-fg">
          Description
        </label>
        <textarea
          id="problem-description"
          rows={5}
          maxLength={MAX}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Que s’est-il passé ? Qu’attendiez-vous ? Comment reproduire le problème ?"
          className="w-full resize-none rounded-xl border border-line bg-surface px-4 py-3 text-[15px] text-fg outline-none transition placeholder:text-muted/60 focus:border-primary focus:ring-4 focus:ring-primary/20"
        />
        <p className="mt-1 text-right text-xs text-muted">
          {description.length}/{MAX}
        </p>
      </div>

      <label className="flex cursor-pointer items-start gap-2.5 text-sm text-fg">
        <input type="checkbox" checked={includeContext} onChange={(e) => setIncludeContext(e.target.checked)} className="mt-0.5 h-4 w-4 rounded accent-[var(--primary)]" />
        <span>
          Joindre des informations techniques
          <span className="block text-xs text-muted">Page actuelle, navigateur, taille d’écran et langue. Aucune donnée personnelle.</span>
        </span>
      </label>

      <ErrorAlert message={error} />

      <button
        type="submit"
        disabled={sending}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-on-primary shadow-lg shadow-glow transition hover:-translate-y-0.5 disabled:translate-y-0 disabled:opacity-70"
      >
        {sending && <KiffLoader size={18} />}
        {sending ? 'Envoi…' : 'Envoyer'}
      </button>
    </form>
  )
}
