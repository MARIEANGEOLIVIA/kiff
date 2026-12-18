import { useCallback, useMemo, useState } from 'react'
import Modal from '../ui/Modal'
import ReportDialog from './ReportDialog'
import ProblemDialog from './ProblemDialog'
import { ReportContext } from '../../lib/reportContext'

const TITLES = {
  USER: 'Signaler un compte',
  POST: 'Signaler une publication',
  COMMENT: 'Signaler un commentaire',
  LOOP: 'Signaler un loop',
  STORY: 'Signaler une story',
  MESSAGE: 'Signaler un message',
}

/** Rend les fenêtres de signalement disponibles partout via useReport(). */
export default function ReportProvider({ children }) {
  const [state, setState] = useState(null)
  // Compteur pour repartir d'un formulaire vierge à chaque ouverture.
  const [session, setSession] = useState(0)

  const close = useCallback(() => setState(null), [])

  const value = useMemo(
    () => ({
      reportContent: (target) => {
        setSession((s) => s + 1)
        setState({ kind: 'content', target })
      },
      reportProblem: () => {
        setSession((s) => s + 1)
        setState({ kind: 'problem' })
      },
    }),
    [],
  )

  const isContent = state?.kind === 'content'

  return (
    <ReportContext.Provider value={value}>
      {children}
      <Modal
        open={Boolean(state)}
        onClose={close}
        title={isContent ? TITLES[state.target.type] ?? 'Signaler' : 'Signaler un problème'}
        description={isContent ? undefined : 'Un bug, un souci de connexion, une idée ? Dites-nous tout.'}
      >
        {isContent && <ReportDialog key={session} target={state.target} onDone={close} />}
        {state?.kind === 'problem' && <ProblemDialog key={session} onDone={close} />}
      </Modal>
    </ReportContext.Provider>
  )
}
