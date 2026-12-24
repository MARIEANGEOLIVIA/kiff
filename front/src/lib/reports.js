import { apiDelete, apiGet, apiPost } from './api'
import { loadAll } from './store'

/*
 * Signalements (cahier des charges 6.2 et 8 : POST /reports, modèle Report).
 * targetType : USER | POST | COMMENT | LOOP | STORY | MESSAGE pour un contenu ou un compte,
 * PROBLEM pour un problème technique (bug, connexion…), sans cible.
 */

/** Motifs de signalement. `only` limite un motif à certains types de cible. */
export const REPORT_REASONS = [
  { id: 'SPAM', label: 'Spam ou publicité', hint: 'Messages répétitifs, liens douteux, faux abonnés.' },
  { id: 'HARASSMENT', label: 'Harcèlement ou intimidation', hint: 'Insultes, menaces, acharnement contre une personne.' },
  { id: 'HATE', label: 'Discours haineux', hint: 'Attaque liée à l’origine, la religion, le genre, l’orientation, le handicap…' },
  { id: 'VIOLENCE', label: 'Violence ou menace', hint: 'Appel à la violence, images choquantes.' },
  { id: 'NUDITY', label: 'Nudité ou contenu sexuel', hint: 'Contenu sexuel ou nudité non autorisés.' },
  { id: 'IMPERSONATION', label: 'Usurpation d’identité', hint: 'Le compte se fait passer pour vous ou pour quelqu’un d’autre.', only: ['USER'] },
  { id: 'SCAM', label: 'Arnaque ou fraude', hint: 'Demande d’argent, faux concours, hameçonnage.' },
  { id: 'FALSE_INFO', label: 'Fausse information', hint: 'Information trompeuse qui peut causer du tort.', only: ['POST', 'COMMENT', 'LOOP', 'STORY'] },
  { id: 'MINOR_SAFETY', label: 'Mise en danger d’un mineur', hint: 'Contenu qui exploite ou met en danger un enfant.', urgent: true },
  { id: 'SELF_HARM', label: 'Suicide ou automutilation', hint: 'Quelqu’un semble en danger.', urgent: true },
  { id: 'OTHER', label: 'Autre chose', hint: 'Précisez le problème à l’étape suivante.' },
]

export function reasonsFor(targetType) {
  return REPORT_REASONS.filter((r) => !r.only || r.only.includes(targetType))
}

export const PROBLEM_CATEGORIES = [
  { id: 'BUG', label: 'Quelque chose ne marche pas' },
  { id: 'ACCOUNT', label: 'Compte ou connexion' },
  { id: 'CONTENT', label: 'Contenu qui ne s’affiche pas' },
  { id: 'PERFORMANCE', label: 'Lenteur' },
  { id: 'SUGGESTION', label: 'Suggestion' },
  { id: 'OTHER', label: 'Autre' },
]

/** Signale un compte ou un contenu. Le signalement est anonyme pour la personne signalée. */
export function submitReport({ targetType, targetId, reason, details }) {
  return apiPost('/reports', { targetType, targetId, reason, details: details?.trim() || undefined })
}

/** Bloque un utilisateur (POST /users/:id/block). */
export async function blockUser(userId) {
  await apiPost(`/users/${encodeURIComponent(userId)}/block`)
  loadAll().catch(() => {})
}

/** Informations techniques jointes à un signalement de problème, avec l'accord de l'utilisateur. */
export function technicalContext() {
  return {
    url: window.location.pathname,
    userAgent: navigator.userAgent,
    viewport: `${window.innerWidth}×${window.innerHeight}`,
    language: navigator.language,
  }
}

/** Signale un problème technique ou envoie une suggestion. */
export function submitProblem({ category, description, includeContext }) {
  return apiPost('/reports', {
    targetType: 'PROBLEM',
    reason: category,
    details: description.trim(),
    context: includeContext ? technicalContext() : undefined,
  })
}

/** Comptes que j'ai bloqués (Paramètres). */
export function loadBlocked() {
  return apiGet('/users/me/blocked')
}

/** Débloque un compte (DELETE /users/:id/block). */
export function unblockUser(userId) {
  return apiDelete(`/users/${encodeURIComponent(userId)}/block`)
}
