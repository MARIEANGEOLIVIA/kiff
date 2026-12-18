import { apiPost } from './api'
import { clearSession, setSession } from './session'
import { clearStore } from './store'

/** Connexion email ou nom d'utilisateur + mot de passe. */
export async function loginWithPassword({ identifier, password, rememberMe }) {
  const data = await apiPost('/auth/login', { identifier, password, rememberMe })
  setSession(data)
  return data
}

/**
 * Inscription par formulaire. L'API envoie un email de vérification (lien valable 24 h) :
 * aucune session n'est ouverte avant la vérification.
 */
export async function registerAccount({ firstName, lastName, username, email, password, birthDate, acceptTerms }) {
  return apiPost('/auth/register', { firstName, lastName, username, email, password, birthDate, acceptTerms })
}

/** Renvoie l'email de vérification (réponse identique que le compte existe ou non). */
export function resendVerification(email) {
  return apiPost('/auth/resend-verification', { email })
}

/** Connexion Google : l'ID token (credential) est vérifié côté serveur (clés publiques Google). */
export async function loginWithGoogle(credential) {
  const data = await apiPost('/auth/google', { credential })
  setSession(data)
  return data
}


/** Déconnexion : le cookie de refresh est révoqué par l'API, puis tout est vidé côté client. */
export async function logout() {
  await apiPost('/auth/logout').catch(() => {})
  clearSession()
  clearStore()
}
