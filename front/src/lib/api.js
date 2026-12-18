import { API_URL } from './env'
import { getAccessToken, refreshSession } from './session'

export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

/** Traduit une réponse d'erreur de l'API en message clair, en français. */
function errorMessage(status, data, path) {
  if (status === 429) return 'Trop de tentatives. Réessayez dans une minute.'
  if (status === 401 && path === '/auth/login') return 'Identifiant ou mot de passe incorrect.'
  if (status === 403 && path === '/auth/login') return 'Ce compte n’est pas encore activé : ouvrez le lien reçu par email.'
  if (status === 409 && path === '/auth/register') return 'Cet email ou ce nom d’utilisateur est déjà utilisé.'
  if (status === 413) return 'Fichier trop lourd.'
  const msg = data?.message
  // Erreurs de validation : « champ: message » ; on garde le message.
  if (Array.isArray(msg)) return msg.map((m) => String(m).replace(/^[\w.[\]]+: /, '')).join(' ')
  if (typeof msg === 'string' && msg) return msg
  if (status === 401) return 'Votre session a expiré. Reconnectez-vous.'
  return 'Une erreur est survenue. Réessayez dans un instant.'
}

async function send(method, path, body, isRetry = false) {
  const headers = {}
  const token = getAccessToken()
  if (token) headers.Authorization = `Bearer ${token}`
  const isForm = body instanceof FormData
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json'

  let res
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      // Le cookie httpOnly du refresh token part avec les routes /auth.
      credentials: 'include',
      headers,
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    })
  } catch {
    throw new ApiError('Impossible de joindre le serveur. Vérifiez votre connexion ou réessayez plus tard.', 0)
  }

  // Access token expiré : un refresh, puis la même requête une seule fois.
  if (res.status === 401 && token && !isRetry && !path.startsWith('/auth/')) {
    if (await refreshSession()) return send(method, path, body, true)
  }

  if (res.status === 204) return null
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(errorMessage(res.status, data, path), res.status)
  return data
}

export const apiGet = (path) => send('GET', path)
export const apiPost = (path, body = {}) => send('POST', path, body)
export const apiPatch = (path, body = {}) => send('PATCH', path, body)
export const apiPut = (path, body = {}) => send('PUT', path, body)
export const apiDelete = (path) => send('DELETE', path)

/** Envoie un fichier (photo ou vidéo) : stocké sur Cloudinary par l'API. Renvoie { url, kind, ... }. */
export function apiUpload(file, kind) {
  const form = new FormData()
  form.append('file', file)
  return send('POST', `/media${kind ? `?kind=${kind}` : ''}`, form)
}
