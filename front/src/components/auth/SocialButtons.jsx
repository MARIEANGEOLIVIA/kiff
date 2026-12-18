import { useEffect, useRef, useState } from 'react'
import { GoogleLogin } from '@react-oauth/google'
import { GOOGLE_CLIENT_ID } from '../../lib/env'
import { useTheme } from '../../lib/theme'

export function GoogleIcon({ className = 'h-5 w-5' }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}


/** Bouton désactivé affiché quand le fournisseur n'est pas configuré dans .env. */
function UnconfiguredButton({ icon, label }) {
  return (
    <button
      type="button"
      disabled
      className="flex h-11 w-full cursor-not-allowed items-center justify-center gap-3 rounded-full border border-line bg-surface text-sm font-medium text-fg opacity-60"
    >
      {icon}
      {label}
    </button>
  )
}

/**
 * Bouton officiel Google Identity Services. Il renvoie un ID token (credential),
 * envoyé ensuite à POST /auth/google. La largeur suit le conteneur (200 à 400 px imposés par Google).
 */
export function GoogleButton({ onCredential, onError, signup = false }) {
  const dark = useTheme().theme === 'dark'
  const box = useRef(null)
  const [width, setWidth] = useState(0)

  useEffect(() => {
    const el = box.current
    if (!el) return undefined
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(Math.min(400, Math.max(200, entry.contentRect.width)))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  if (!GOOGLE_CLIENT_ID) {
    return (
      <UnconfiguredButton icon={<GoogleIcon />} label={signup ? 'S’inscrire avec Google' : 'Continuer avec Google'} />
    )
  }

  return (
    <div ref={box} className="flex h-11 w-full justify-center">
      {width > 0 && (
        <GoogleLogin
          key={`${dark}-${width}`}
          onSuccess={(res) => (res.credential ? onCredential(res.credential) : onError('Google n’a pas renvoyé d’identifiant.'))}
          onError={() => onError('La connexion avec Google a échoué. Réessayez.')}
          theme={dark ? 'filled_black' : 'outline'}
          shape="pill"
          size="large"
          text={signup ? 'signup_with' : 'continue_with'}
          locale="fr"
          width={String(width)}
        />
      )}
    </div>
  )
}

