import { apiPost } from './api'
import { setSession } from './session'
import { tryDemoLogin } from './demo'

/** Connexion email ou nom d'utilisateur + mot de passe. */
export async function loginWithPassword({ identifier, password, rememberMe }) {
  // Compte démo (dev uniquement) : session fictive sans appel à l'API.
  const data = (await tryDemoLogin(identifier, password)) ?? (await apiPost('/auth/login', { identifier, password, rememberMe }))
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

/** Connexion Google : l'ID token (credential) est vérifié côté serveur avec google-auth-library. */
export async function loginWithGoogle(credential) {
  const data = await apiPost('/auth/google', { credential })
  setSession(data)
  return data
}

/**
 * Connexion Apple : l'ID token est vérifié côté serveur (clés publiques Apple, audience = Services ID).
 * Apple n'envoie le nom et l'email de l'utilisateur qu'à la toute première connexion : on les transmet.
 */
export async function loginWithApple({ idToken, code, nonce, user }) {
  const data = await apiPost('/auth/apple', { idToken, code, nonce, user })
  setSession(data)
  return data
}
