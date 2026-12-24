import { motion } from 'motion/react'
import { Check, X } from 'lucide-react'
import { PASSWORD_RULES } from '../../lib/passwordRules'

const STRENGTH = [
  { label: 'Très faible', color: 'bg-red-500' },
  { label: 'Faible', color: 'bg-orange-500' },
  { label: 'Moyen', color: 'bg-amber-400' },
  { label: 'Bon', color: 'bg-primary' },
  { label: 'Excellent', color: 'bg-emerald-500' },
]

/** Jauge de sécurité et liste des règles, cochées au fil de la saisie. */
export default function PasswordStrength({ value }) {
  const passed = PASSWORD_RULES.filter((r) => r.test(value)).length
  const score = value ? Math.min(4, passed + (value.length >= 12 && passed === 4 ? 1 : 0) - (passed === 4 ? 1 : 0)) : -1
  const level = score >= 0 ? STRENGTH[score] : null

  return (
    <div className="mt-2.5" aria-live="polite">
      <div className="flex gap-1.5">
        {STRENGTH.slice(0, 4).map((_, i) => (
          <span key={i} className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
            <motion.span
              className={`block h-full ${level?.color ?? ''}`}
              initial={false}
              animate={{ width: score >= i ? '100%' : '0%' }}
              transition={{ duration: 0.3 }}
            />
          </span>
        ))}
      </div>
      {level && <p className="mt-1.5 text-xs text-muted">Sécurité : <span className="font-semibold text-fg">{level.label}</span></p>}
      <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1">
        {PASSWORD_RULES.map((r) => {
          const ok = r.test(value)
          return (
            <li key={r.id} className={`flex items-center gap-1.5 text-xs transition-colors ${ok ? 'text-emerald-500' : 'text-muted'}`}>
              {ok ? <Check size={13} aria-hidden="true" /> : <X size={13} aria-hidden="true" />}
              {r.label}
              <span className="sr-only">{ok ? ' : respecté' : ' : manquant'}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
