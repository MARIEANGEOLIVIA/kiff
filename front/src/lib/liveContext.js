import { createContext, useContext } from 'react'

/**
 * Kiff Live, fourni par LiveProvider : lives en cours des amis, useLive().startLive() pour se lancer,
 * useLive().watch(live) pour regarder.
 */
export const LiveContext = createContext({ lives: [], startLive: () => {}, watch: () => {}, busy: false })
export const useLive = () => useContext(LiveContext)
