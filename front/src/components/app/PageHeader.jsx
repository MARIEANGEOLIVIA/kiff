import { motion } from 'motion/react'

/** Titre de page des sections connectées, avec action optionnelle à droite. */
export default function PageHeader({ title, subtitle, action }) {
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mb-5 flex flex-wrap items-end gap-3">
      <div className="min-w-0 flex-1">
        <h1 className="font-display text-2xl font-bold text-fg sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {action}
    </motion.div>
  )
}

/** Onglets en pilule (filtres d'une page). */
export function Tabs({ tabs, value, onChange, label }) {
  return (
    <div role="tablist" aria-label={label} className="no-scrollbar mb-5 flex gap-2 overflow-x-auto">
      {tabs.map(({ id, label: l, count }) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={value === id}
          onClick={() => onChange(id)}
          className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition ${
            value === id ? 'bg-primary text-on-primary' : 'bg-surface text-muted hover:text-fg'
          }`}
        >
          {l}
          {count !== undefined && (
            <span className={`rounded-full px-1.5 text-xs ${value === id ? 'bg-on-primary/20' : 'bg-surface-strong'}`}>{count}</span>
          )}
        </button>
      ))}
    </div>
  )
}

/** État vide d'une liste. */
export function Empty({ title, text, children }) {
  return (
    <div className="rounded-[1.5rem] border border-dashed border-line px-6 py-14 text-center">
      <p className="font-semibold text-fg">{title}</p>
      {text && <p className="mt-1 text-sm text-muted">{text}</p>}
      {children}
    </div>
  )
}
