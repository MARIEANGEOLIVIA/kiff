import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { AlertTriangle, ArrowLeft, CheckCircle2, ChevronRight, ShieldCheck } from 'lucide-react'
import KiffLoader from '../ui/KiffLoader'
import { ErrorAlert } from '../auth/FormField'
import { blockUser, reasonsFor, submitReport } from '../../lib/reports'

const MAX_DETAILS = 500

const slide = {
  initial: { opacity: 0, x: 24 },
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: -24 },
  transition: { duration: 0.2 },
}

/**
 * Parcours de signalement d'un compte ou d'un contenu : motif, précisions, confirmation.
 * target : { type: 'USER' | 'POST' | 'COMMENT' | …, id, label, author?: { id, handle } }
 */
export default function ReportDialog({ target, onDone }) {
  const [step, setStep] = useState('reason')
  const [reason, setReason] = useState(null)
  const [details, setDetails] = useState('')
  const [alsoBlock, setAlsoBlock] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [blockFailed, setBlockFailed] = useState(false)

  const reasons = reasonsFor(target.type)
  const author = target.type === 'USER' ? { id: target.id, handle: target.handle } : target.author
  const needsDetails = reason?.id === 'OTHER'

  const send = async () => {
    if (needsDetails && !details.trim()) {
      setError('Décrivez le problème en quelques mots.')
      return
    }
    setSending(true)
    setError('')
    try {
      await submitReport({ targetType: target.type, targetId: target.id, reason: reason.id, details })
      if (alsoBlock && author) {
        // Le signalement est déjà envoyé : un échec du blocage ne doit pas l'annuler.
        await blockUser(author.id).catch(() => setBlockFailed(true))
      }
      setStep('done')
    } catch (err) {
      setError(err?.message || 'Le signalement n’a pas pu être envoyé.')
    } finally {
      setSending(false)
    }
  }

  return (
    <AnimatePresence mode="wait" initial={false}>
      {step === 'reason' && (
        <motion.div key="reason" {...slide}>
          <p className="mb-3 text-sm text-muted">
            Pourquoi signalez-vous {target.label} ? Votre signalement est <strong className="text-fg">anonyme</strong>.
          </p>
          <ul className="-mx-2 space-y-0.5">
            {reasons.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => {
                    setReason(r)
                    setError('')
                    setStep('details')
                  }}
                  className="group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-surface focus-visible:bg-surface"
                >
                  <span className="flex-1">
                    <span className="block text-[15px] font-medium text-fg">{r.label}</span>
                    <span className="block text-xs text-muted">{r.hint}</span>
                  </span>
                  <ChevronRight size={18} className="shrink-0 text-muted transition group-hover:translate-x-0.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </motion.div>
      )}

      {step === 'details' && reason && (
        <motion.div key="details" {...slide} className="space-y-4">
          <button type="button" onClick={() => setStep('reason')} className="flex items-center gap-1.5 text-sm text-muted transition hover:text-fg">
            <ArrowLeft size={16} /> Changer de motif
          </button>
          <div className="rounded-xl border border-line bg-surface px-4 py-3">
            <p className="text-xs text-muted">Motif</p>
            <p className="font-medium text-fg">{reason.label}</p>
          </div>

          {reason.urgent && (
            <div role="alert" className="flex gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-fg">
              <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-500" />
              <p>
                <strong>Quelqu’un est en danger immédiat ?</strong> Appelez tout de suite les services d’urgence de votre pays
                (112 dans de nombreux pays). Notre équipe traite ce signalement en priorité, mais ne remplace pas les secours.
              </p>
            </div>
          )}

          <div>
            <label htmlFor="report-details" className="mb-1.5 block text-sm font-medium text-fg">
              Précisions {needsDetails ? '' : <span className="font-normal text-muted">(facultatif)</span>}
            </label>
            <textarea
              id="report-details"
              rows={4}
              maxLength={MAX_DETAILS}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Ajoutez des détails utiles à notre équipe de modération…"
              className="w-full resize-none rounded-xl border border-line bg-surface px-4 py-3 text-[15px] text-fg outline-none transition placeholder:text-muted/60 focus:border-primary focus:ring-4 focus:ring-primary/20"
            />
            <p className="mt-1 text-right text-xs text-muted">
              {details.length}/{MAX_DETAILS}
            </p>
          </div>

          {author && (
            <label className="flex cursor-pointer items-start gap-2.5 text-sm text-fg">
              <input type="checkbox" checked={alsoBlock} onChange={(e) => setAlsoBlock(e.target.checked)} className="mt-0.5 h-4 w-4 rounded accent-[var(--primary)]" />
              <span>
                Bloquer aussi <strong>@{author.handle}</strong>
                <span className="block text-xs text-muted">Ce compte ne pourra plus voir vos publications ni vous écrire.</span>
              </span>
            </label>
          )}

          <ErrorAlert message={error} />

          <button
            type="button"
            onClick={send}
            disabled={sending}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-red-500 font-semibold text-white transition hover:bg-red-600 disabled:opacity-70"
          >
            {sending && <KiffLoader size={18} />}
            {sending ? 'Envoi…' : 'Envoyer le signalement'}
          </button>
        </motion.div>
      )}

      {step === 'done' && (
        <motion.div key="done" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="py-2 text-center">
          <motion.span
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 260, damping: 15 }}
            className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-500/15 text-emerald-500"
          >
            <CheckCircle2 size={34} />
          </motion.span>
          <h3 className="mt-4 font-display text-xl font-bold">Merci pour votre signalement</h3>
          <p className="mt-2 text-sm text-muted">
            Notre équipe va l’examiner. Vous recevrez une notification dès qu’une décision sera prise.
          </p>
          <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-muted">
            <ShieldCheck size={14} /> {author ? `@${author.handle} ne saura pas que c’est vous.` : 'Votre signalement reste anonyme.'}
          </p>
          {alsoBlock && author && (
            <p className={`mt-2 text-xs ${blockFailed ? 'text-red-500' : 'text-muted'}`}>
              {blockFailed ? `Le blocage de @${author.handle} a échoué. Réessayez depuis son profil.` : `@${author.handle} est bloqué.`}
            </p>
          )}
          <button
            type="button"
            onClick={onDone}
            className="mt-6 h-11 w-full rounded-xl border border-line font-semibold text-fg transition hover:bg-surface"
          >
            Fermer
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
