import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'

/**
 * Options d'un message, ouvertes en touchant le message (ou appui long, clic droit) :
 * feuille qui monte du bas sur mobile, carte centrée sur ordinateur. Aperçu du message en tête,
 * actions courantes puis actions de suppression à part, et « Annuler ».
 */
export default function MessageActions({ open, onClose, preview, time, mine, actions }) {
  const panel = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const previous = document.activeElement
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    document.addEventListener('keydown', onKey)
    panel.current?.querySelector('button')?.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
      previous?.focus?.({ preventScroll: true })
    }
  }, [open, onClose])

  const main = actions.filter((a) => !a.danger)
  const danger = actions.filter((a) => a.danger)
  const pick = (a) => {
    onClose()
    a.onSelect()
  }

  const row = (a) => (
    <li key={a.label}>
      <button
        type="button"
        onClick={() => pick(a)}
        className={`flex w-full items-center gap-3.5 px-5 py-3.5 text-left text-[15px] font-medium transition hover:bg-surface-strong focus-visible:bg-surface-strong focus-visible:outline-none active:bg-surface-strong ${
          a.danger ? 'text-red-600' : 'text-fg'
        }`}
      >
        <a.icon size={20} className={a.danger ? 'text-red-600' : 'text-muted'} />
        {a.label}
      </button>
    </li>
  )

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center" role="presentation">
          <motion.div
            className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-label="Options du message"
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 36 }}
            className="relative w-full space-y-2 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:max-w-sm"
          >
            {preview && (
              <div className={`flex px-1 ${mine ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-[15px] leading-snug shadow-lg ${
                    mine ? 'rounded-br-md bg-primary text-on-primary' : 'rounded-bl-md bg-surface text-fg'
                  }`}
                >
                  <p className="line-clamp-3 whitespace-pre-wrap break-words">{preview}</p>
                  {time && <p className={`mt-0.5 text-right text-[11px] ${mine ? 'text-on-primary/70' : 'text-muted'}`}>{time}</p>}
                </div>
              </div>
            )}
            <div className="overflow-hidden rounded-2xl bg-surface shadow-2xl">
              {main.length > 0 && <ul className="divide-y divide-line">{main.map(row)}</ul>}
              {danger.length > 0 && <ul className={`divide-y divide-line ${main.length ? 'border-t-8 border-surface-strong' : ''}`}>{danger.map(row)}</ul>}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-2xl bg-surface py-3.5 text-[15px] font-semibold text-fg shadow-2xl transition hover:bg-surface-strong active:bg-surface-strong"
            >
              Annuler
            </button>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
