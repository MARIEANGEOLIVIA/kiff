/*
 * Session côté client.
 * L'access token (JWT court) reste EN MÉMOIRE uniquement : jamais dans localStorage.
 * Le refresh token est un cookie httpOnly posé par l'API, invisible pour le JavaScript :
 * au rechargement de la page, refreshSession() en obtient un nouvel access token.
 */
import { API_URL } from './env'

let session = { accessToken: null, user: null }

/*
 * Indice « déjà connecté sur cet appareil » : un simple drapeau, jamais un jeton.
 * Il évite d'appeler l'API pour chaque visiteur : seules les personnes déjà connectées
 * tentent un refresh en arrivant sur l'accueil ou la connexion (voir GuestOnly).
 */
const HINT_KEY = 'kiff:signed-in'

function setHint(on) {
  try {
    if (on) localStorage.setItem(HINT_KEY, '1')
    else localStorage.removeItem(HINT_KEY)
  } catch {
    // Stockage indisponible (navigation privée stricte) : on se passe de l'indice.
  }
}

export function hasSignedInBefore() {
  try {
    return localStorage.getItem(HINT_KEY) === '1'
  } catch {
    return false
  }
}
let refreshing = null

export function setSession({ accessToken, user } = {}) {
  session = { accessToken: accessToken ?? null, user: user ?? null }
  if (session.accessToken) setHint(true)
}

export function clearSession() {
  session = { accessToken: null, user: null }
  setHint(false)
}

export function getAccessToken() {
  return session.accessToken
}

export function getCurrentUser() {
  return session.user
}

/**
 * Nouvel access token à partir du cookie de refresh. Un seul appel à la fois : plusieurs requêtes
 * (ou le double rendu de StrictMode) qui expirent ensemble partagent la même rotation du cookie.
 * Renvoie la session, ou null si l'utilisateur doit se reconnecter.
 */
export function refreshSession() {
  refreshing ??= fetch(`${API_URL}/auth/refresh`, { method: 'POST', credentials: 'include' })
    .then(async (res) => {
      if (!res.ok) {
        clearSession()
        return null
      }
      const data = await res.json()
      setSession(data)
      return data
    })
    .catch(() => null)
    .finally(() => {
      refreshing = null
    })
  return refreshing
}
