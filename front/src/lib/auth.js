import { apiDelete, apiPost } from './api'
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

/** « Mot de passe oublié » : envoie un lien de réinitialisation si l'adresse a un compte (réponse identique sinon). */
export function requestPasswordReset(email) {
  return apiPost('/auth/forgot-password', { email })
}

/** Nouveau mot de passe depuis le lien reçu par email ; toutes les sessions sont fermées. */
export function resetPassword(token, password) {
  return apiPost('/auth/reset-password', { token, password })
}

/** Paramètres : nouveau mot de passe (l'actuel est demandé si le compte en a un). Les autres appareils sont déconnectés. */
export function changePassword({ currentPassword, newPassword }) {
  return apiPost('/auth/change-password', { ...(currentPassword ? { currentPassword } : {}), newPassword })
}

/** Ferme toutes les sessions du compte, sur tous les appareils (celui-ci compris). */
export async function logoutEverywhere() {
  await apiPost('/auth/logout-all')
  clearSession()
  clearStore()
}

/** Supprime définitivement le compte et tout son contenu. */
export async function deleteAccount() {
  await apiDelete('/users/me')
  clearSession()
  clearStore()
}
