import { useEffect, useRef, useState } from 'react'
import { GoogleLogin } from '@react-oauth/google'
import { Loader2 } from 'lucide-react'
import { APPLE_CLIENT_ID, APPLE_REDIRECT_URI, GOOGLE_CLIENT_ID } from '../../lib/env'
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

export function AppleIcon({ className = 'h-5 w-5' }) {
  return (
    <svg viewBox="0 0 384 512" className={className} fill="currentColor" aria-hidden="true">
      <path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" />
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

const APPLE_SCRIPT = 'https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/fr_FR/appleid.auth.js'
let appleScriptPromise = null

function loadAppleScript() {
  if (window.AppleID) return Promise.resolve()
  appleScriptPromise ??= new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = APPLE_SCRIPT
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => {
      appleScriptPromise = null
      reject(new Error('Impossible de charger Apple. Vérifiez votre connexion.'))
    }
    document.head.appendChild(s)
  })
  return appleScriptPromise
}

function randomString(bytes = 16) {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, '0')).join('')
}

/**
 * « Se connecter avec Apple » (Sign in with Apple JS, mode popup).
 * Renvoie { idToken, code, nonce, user } ; le state est vérifié pour bloquer les réponses forgées.
 * Style conforme aux règles d'Apple : fond noir ou blanc, logo Apple, libellé officiel.
 */
export function AppleButton({ onAuthorized, onError, signup = false }) {
  const dark = useTheme().theme === 'dark'
  const [loading, setLoading] = useState(false)
  // Libellés officiels autorisés par Apple : « Se connecter avec Apple » / « S’inscrire avec Apple ».
  const label = signup ? 'S’inscrire avec Apple' : 'Se connecter avec Apple'

  if (!APPLE_CLIENT_ID || !APPLE_REDIRECT_URI) {
    return <UnconfiguredButton icon={<AppleIcon />} label={label} />
  }

  const signIn = async () => {
    setLoading(true)
    try {
      await loadAppleScript()
      const state = randomString()
      const nonce = randomString()
      window.AppleID.auth.init({
        clientId: APPLE_CLIENT_ID,
        scope: 'name email',
        redirectURI: APPLE_REDIRECT_URI,
        state,
        nonce,
        usePopup: true,
      })
      const res = await window.AppleID.auth.signIn()
      if (res?.authorization?.state !== state) throw new Error('Réponse Apple invalide. Réessayez.')
      await onAuthorized({
        idToken: res.authorization.id_token,
        code: res.authorization.code,
        nonce,
        user: res.user ?? null,
      })
    } catch (err) {
      // Fermeture de la fenêtre par l'utilisateur : pas une erreur à afficher.
      if (err?.error !== 'popup_closed_by_user' && err?.error !== 'user_cancelled_authorize') {
        onError(err instanceof Error ? err.message : 'La connexion avec Apple a échoué. Réessayez.')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <button
      type="button"
      onClick={signIn}
      disabled={loading}
      // Apple impose un bouton noir sur fond clair, blanc sur fond sombre.
      className={`flex h-11 w-full items-center justify-center gap-2.5 rounded-full text-[15px] font-medium transition active:scale-[0.98] disabled:opacity-70 ${
        dark ? 'bg-white text-black hover:bg-white/90' : 'bg-black text-white hover:bg-black/85'
      }`}
    >
      {loading ? <Loader2 size={18} className="animate-spin" /> : <AppleIcon className="h-[18px] w-[18px]" />}
      {label}
    </button>
  )
}
