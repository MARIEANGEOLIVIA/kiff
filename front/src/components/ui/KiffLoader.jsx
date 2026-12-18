/**
 * Indicateur de chargement aux couleurs de Kiff : le logo sert de masque,
 * un reflet le traverse en boucle et il « respire » légèrement.
 *
 * - tone="current" (défaut) : prend la couleur du texte parent (boutons, overlays).
 * - tone="brand" : couleurs du thème (primary + reflet), pour les zones neutres.
 * `size` = hauteur en pixels ; la largeur suit les proportions du logo.
 */
export default function KiffLoader({ size = 20, tone = 'current', label, className = '' }) {
  return (
    <span
      role={label ? 'status' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`kiff-loader ${tone === 'current' ? 'kiff-loader--current' : ''} ${className}`}
      style={{ height: size }}
    />
  )
}

/** Chargement d'une page ou d'une section : grand logo animé + barre de progression. */
export function PageLoader({ label = 'Chargement…', fullScreen = false, className = '' }) {
  return (
    <div
      role="status"
      aria-busy="true"
      className={`grid place-items-center ${fullScreen ? 'min-h-svh bg-bg' : 'py-16'} ${className}`}
    >
      <div className="flex flex-col items-center gap-4">
        <KiffLoader size={fullScreen ? 72 : 52} tone="brand" />
        <div className="kiff-bar" aria-hidden="true" />
        <span className="text-sm font-medium text-muted">{label}</span>
      </div>
    </div>
  )
}
