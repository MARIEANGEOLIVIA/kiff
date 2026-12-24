import { useLayoutEffect, useRef, useState } from 'react'

/**
 * Texte long replié sur quelques lignes, avec « Voir plus » / « Voir moins ».
 * Le bouton n'apparaît que si le texte dépasse vraiment (mesuré, donc juste quelle que soit la largeur).
 */
export default function ExpandableText({ text, lines = 5, className = '', buttonClassName = 'text-muted hover:text-fg' }) {
  const ref = useRef(null)
  const [open, setOpen] = useState(false)
  const [overflows, setOverflows] = useState(false)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el || open) return undefined
    const measure = () => setOverflows(el.scrollHeight > el.clientHeight + 1)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [text, lines, open])

  return (
    <div className={className}>
      <p ref={ref} className="whitespace-pre-line break-words" style={open ? undefined : { display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: lines, overflow: 'hidden' }}>
        {text}
      </p>
      {(overflows || open) && (
        <button type="button" onClick={(e) => {
            e.stopPropagation() // sur un loop, toucher la vidéo la met en pause
            setOpen((v) => !v)
          }}
          aria-expanded={open} className={`mt-1 text-sm font-semibold transition ${buttonClassName}`}>
          {open ? 'Voir moins' : 'Voir plus'}
        </button>
      )}
    </div>
  )
}
