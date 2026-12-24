/** Règles du mot de passe : les mêmes que celles de l'API (inscription, réinitialisation). */
export const PASSWORD_RULES = [
  { id: 'length', label: '8 caractères minimum', test: (v) => v.length >= 8 },
  { id: 'upper', label: 'Une majuscule', test: (v) => /[A-Z]/.test(v) },
  { id: 'digit', label: 'Un chiffre', test: (v) => /\d/.test(v) },
  { id: 'special', label: 'Un caractère spécial', test: (v) => /[^A-Za-z0-9]/.test(v) },
]
