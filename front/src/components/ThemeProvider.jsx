import { useCallback, useEffect, useMemo, useState } from 'react'
import { ThemeContext, THEME_STORAGE_KEY, storedTheme, systemTheme } from '../lib/theme'

function apply(theme) {
  document.documentElement.dataset.theme = theme
}

export default function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => {
    const initial = storedTheme() ?? systemTheme()
    apply(initial)
    return initial
  })

  // Tant que l'utilisateur n'a rien choisi, on suit les changements du système.
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => {
      if (storedTheme()) return
      const next = mq.matches ? 'dark' : 'light'
      apply(next)
      setTheme(next)
    }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  // data-theme est posé avant le rendu : les effets enfants lisent déjà les bonnes variables CSS.
  const toggleTheme = useCallback(() => {
    const next = theme === 'dark' ? 'light' : 'dark'
    apply(next)
    window.localStorage.setItem(THEME_STORAGE_KEY, next)
    setTheme(next)
  }, [theme])

  const value = useMemo(() => ({ theme, toggleTheme }), [theme, toggleTheme])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}
