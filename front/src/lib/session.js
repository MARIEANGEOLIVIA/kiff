/*
 * Session côté client.
 * L'access token (JWT court) reste EN MÉMOIRE uniquement : jamais dans localStorage.
 * Le refresh token est un cookie httpOnly posé par l'API, invisible pour le JavaScript.
 */
let session = { accessToken: null, user: null }

export function setSession({ accessToken, user } = {}) {
  session = { accessToken: accessToken ?? null, user: user ?? null }
}

export function clearSession() {
  session = { accessToken: null, user: null }
}

export function getAccessToken() {
  return session.accessToken
}

export function getCurrentUser() {
  return session.user
}
