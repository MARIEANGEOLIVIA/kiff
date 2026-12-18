import { PEOPLE } from './people'

/*
 * Compte de démonstration, 100 % côté navigateur, pour visiter l'application sans API.
 * Actif en développement (npm run dev) ou si VITE_DEMO_MODE=true.
 * Ce n'est PAS un vrai compte : aucun mot de passe réel, aucune donnée serveur.
 * À désactiver en production une fois l'API branchée.
 */
export const DEMO_ENABLED = import.meta.env.DEV || import.meta.env.VITE_DEMO_MODE === 'true'

const person = PEOPLE.zawadi

export const DEMO_ACCOUNT = {
  email: 'demo@kiff.app',
  username: person.handle,
  password: 'KiffDemo2026',
}

const DEMO_USER = {
  id: 'demo-user',
  firstName: person.first,
  lastName: person.name.split(' ').slice(1).join(' '),
  username: person.handle,
  email: DEMO_ACCOUNT.email,
  avatarUrl: person.photo,
  city: person.city,
  country: person.country,
  isDemo: true,
}

/** Renvoie une session fictive si les identifiants sont ceux du compte démo, sinon null. */
export async function tryDemoLogin(identifier, password) {
  if (!DEMO_ENABLED) return null
  const id = identifier.trim().toLowerCase()
  const matches = (id === DEMO_ACCOUNT.email || id === DEMO_ACCOUNT.username) && password === DEMO_ACCOUNT.password
  if (!matches) return null
  // Petit délai pour montrer l'état de chargement, comme un vrai appel réseau.
  await new Promise((r) => setTimeout(r, 600))
  return { accessToken: 'demo-token', user: DEMO_USER, isNewUser: false }
}
