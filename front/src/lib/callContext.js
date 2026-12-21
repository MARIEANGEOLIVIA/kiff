import { createContext, useContext } from 'react'

/** Appels audio et vidéo : useCall().startCall(person, 'audio' | 'video'), fourni par CallProvider. */
export const CallContext = createContext({ startCall: () => {}, inCall: false })
export const useCall = () => useContext(CallContext)
