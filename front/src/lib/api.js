import { API_URL } from './env'
import { getAccessToken } from './session'

export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

/** Traduit une réponse d'erreur de l'API en message clair, en français. */
function errorMessage(status, data) {
  if (status === 401) return 'Identifiant ou mot de passe incorrect.'
  if (status === 403) return 'Ce compte est suspendu ou son email n’est pas encore vérifié.'
  if (status === 409) return 'Cet email ou ce nom d’utilisateur est déjà utilisé.'
  if (status === 429) return 'Trop de tentatives. Réessayez dans 15 minutes.'
  const msg = data?.message
  if (Array.isArray(msg)) return msg.join(' ')
  if (typeof msg === 'string' && msg) return msg
  return 'Une erreur est survenue. Réessayez dans un instant.'
}

/**
 * POST JSON vers l'API. credentials: 'include' pour que le cookie httpOnly
 * du refresh token soit envoyé et reçu. L'access token, s'il existe, part en en-tête Bearer.
 */
export async function apiPost(path, body = {}) {
  const headers = { 'Content-Type': 'application/json' }
  const token = getAccessToken()
  if (token) headers.Authorization = `Bearer ${token}`

  let res
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify(body),
    })
  } catch {
    throw new ApiError('Impossible de joindre le serveur. Vérifiez votre connexion ou réessayez plus tard.', 0)
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(errorMessage(res.status, data), res.status)
  return data
}
