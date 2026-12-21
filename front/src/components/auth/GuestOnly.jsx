import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { getAccessToken, hasSignedInBefore, refreshSession } from '../../lib/session'
import { PageLoader } from '../ui/KiffLoader'

/**
 * Pages pour visiteurs (accueil, connexion, inscription).
 * Une personne déjà connectée sur cet appareil va directement dans l'application :
 * le cookie httpOnly de refresh lui redonne une session sans repasser par la connexion.
 * Un nouveau visiteur voit la page tout de suite, sans appel à l'API.
 */
export default function GuestOnly({ children }) {
  const [state, setState] = useState(() =>
    getAccessToken() ? 'in' : hasSignedInBefore() ? 'checking' : 'guest',
  )

  useEffect(() => {
    if (state !== 'checking') return
    let alive = true
    refreshSession().then((data) => {
      if (alive) setState(data ? 'in' : 'guest')
    })
    return () => {
      alive = false
    }
  }, [state])

  if (state === 'in') return <Navigate to="/home" replace />
  if (state === 'checking') return <PageLoader fullScreen />
  return children
}
