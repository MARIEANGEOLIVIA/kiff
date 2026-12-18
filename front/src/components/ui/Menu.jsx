import { useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'

/**
 * Menu déroulant accessible (bouton + liste d'actions).
 * items : [{ label, icon, onSelect, danger? }]. Échap et clic extérieur ferment le menu.
 * Le bouton affiche `trigger` (un élément, ex. un avatar) ou, à défaut, l'icône `icon`.
 */
export default function Menu({ label, icon: Icon, trigger, items, align = 'right', direction = 'down', buttonClassName = '' }) {
  const [open, setOpen] = useState(false)
  const root = useRef(null)
  const id = useId()

  useEffect(() => {
    if (!open) return undefined
    const onDown = (e) => {
      if (!root.current?.contains(e.target)) setOpen(false)
    }
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setOpen(false)
        root.current?.querySelector('button')?.focus()
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const entries = [...root.current.querySelectorAll('[role="menuitem"]')]
        const i = entries.indexOf(document.activeElement)
        const next = e.key === 'ArrowDown' ? (i + 1) % entries.length : (i - 1 + entries.length) % entries.length
        entries[next]?.focus()
      }
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    requestAnimationFrame(() => root.current?.querySelector('[role="menuitem"]')?.focus())
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((v) => !v)}
        className={`grid h-9 w-9 place-items-center rounded-full text-muted transition hover:bg-surface hover:text-fg ${buttonClassName}`}
      >
        {trigger ?? <Icon size={18} />}
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul
            id={id}
            role="menu"
            aria-label={label}
            initial={{ opacity: 0, scale: 0.95, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -6 }}
            transition={{ duration: 0.15 }}
            className={`absolute ${direction === 'up' ? 'bottom-12 origin-bottom-right' : 'top-11 origin-top-right'} z-30 min-w-56 rounded-2xl border border-line bg-bg p-1.5 shadow-2xl shadow-black/15 ${
              align === 'right' ? 'right-0' : 'left-0'
            }`}
          >
            {items.map(({ label: itemLabel, icon: ItemIcon, onSelect, danger }) => (
              <li key={itemLabel} role="none">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false)
                    onSelect()
                  }}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm outline-none transition hover:bg-surface focus-visible:bg-surface ${
                    danger ? 'text-red-500' : 'text-fg'
                  }`}
                >
                  {ItemIcon && <ItemIcon size={17} aria-hidden="true" />}
                  {itemLabel}
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  )
}
