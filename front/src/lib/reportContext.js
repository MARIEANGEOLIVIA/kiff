import { createContext, useContext } from 'react'

export const ReportContext = createContext({
  /** Ouvre le signalement d'un compte ou d'un contenu. */
  reportContent: () => {},
  /** Ouvre le formulaire « Signaler un problème ». */
  reportProblem: () => {},
})

export function useReport() {
  return useContext(ReportContext)
}
