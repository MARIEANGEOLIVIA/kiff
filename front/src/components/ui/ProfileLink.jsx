import { Link } from 'react-router-dom'
import { ME_KEY } from '../../lib/store'

/** Adresse du profil d'un membre : /profil pour soi, /profil/@handle pour les autres. */
function profilePath(p) {
  if (!p?.handle || p.id === ME_KEY) return '/profil'
  return `/profil/${p.handle}`
}

/** Lien vers le profil d'un membre (avatar, nom…). Sans membre connu, affiche le contenu seul. */
export default function ProfileLink({ person, className = '', children, ...rest }) {
  if (!person?.handle) return <span className={className}>{children}</span>
  return (
    <Link to={profilePath(person)} className={className} {...rest}>
      {children}
    </Link>
  )
}
