import { createContext, useContext } from 'react'

/*
 * Mode clair / sombre.
 * Par défaut on suit le réglage du système ; dès que l'utilisateur choisit, son choix est mémorisé.
 * Le script inline de index.html pose data-theme avant le premier affichage (pas de flash).
 */
export const THEME_STORAGE_KEY = 'kiff-theme'

/** Couleurs utilisées par les scènes canvas/WebGL (hors CSS). */
export const SCENE_COLORS = {
  light: { node: '#26658C', line: '#54ACBF', fog: '#F3F9FE', particle: '#26658C' },
  dark: { node: '#A7EBF2', line: '#54ACBF', fog: '#011C40', particle: '#A7EBF2' },
}

export function systemTheme() {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

/** Choix mémorisé ('light' | 'dark'), ou null si l'utilisateur n'a jamais choisi. */
export function storedTheme() {
  const v = window.localStorage.getItem(THEME_STORAGE_KEY)
  return v === 'light' || v === 'dark' ? v : null
}

export const ThemeContext = createContext({ theme: 'light', toggleTheme: () => {} })

export function useTheme() {
  return useContext(ThemeContext)
}
