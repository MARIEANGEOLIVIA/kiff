/*
 * Compte de démonstration : un vrai compte de l'API, créé par `npm run db:seed` dans back/.
 * Le bouton « Essayer » de la page de connexion est affiché en développement (npm run dev)
 * ou si VITE_DEMO_MODE=true. Ne pas l'activer en production.
 */
export const DEMO_ENABLED = import.meta.env.DEV || import.meta.env.VITE_DEMO_MODE === 'true'

export const DEMO_ACCOUNT = {
  email: 'demo@kiff.app',
  username: 'zawadi.m',
  password: 'KiffDemo2026',
}
