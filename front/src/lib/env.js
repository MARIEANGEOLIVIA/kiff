/*
 * Configuration lue depuis les variables d'environnement Vite (fichier .env, voir .env.example).
 * Seules les valeurs publiques vont ici : jamais de secret côté navigateur.
 */
export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api/v1'
export const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || ''
export const APPLE_CLIENT_ID = import.meta.env.VITE_APPLE_CLIENT_ID || ''
export const APPLE_REDIRECT_URI = import.meta.env.VITE_APPLE_REDIRECT_URI || ''
