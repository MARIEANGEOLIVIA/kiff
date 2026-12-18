const rtf = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' })
const compact = new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 })
const dateFmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' })

/** « à l’instant », « il y a 5 minutes », « hier », puis la date. */
export function timeAgo(ts, now = Date.now()) {
  const s = Math.round((ts - now) / 1000)
  if (s > -45) return 'à l’instant'
  const m = Math.round(s / 60)
  if (m > -60) return rtf.format(m, 'minute')
  const h = Math.round(m / 60)
  if (h > -24) return rtf.format(h, 'hour')
  const d = Math.round(h / 24)
  if (d > -7) return rtf.format(d, 'day')
  return dateFmt.format(ts)
}

export const formatCount = (n) => compact.format(n)
