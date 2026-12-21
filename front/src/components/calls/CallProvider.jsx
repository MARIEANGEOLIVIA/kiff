import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Mic, MicOff, Phone, PhoneOff, Video, VideoOff } from 'lucide-react'
import Avatar from '../ui/Avatar'
import { apiGet, apiPost } from '../../lib/api'
import { CallContext } from '../../lib/callContext'
import { onRealtime } from '../../lib/realtime'
import { DEFAULT_AVATAR } from '../../lib/store'
import { toast } from '../../lib/toast'

/*
 * Appels audio et vidéo entre amis, en pair-à-pair (WebRTC) : le son et l'image passent directement d'un navigateur
 * à l'autre. L'API relaie seulement la mise en relation (invitation, offre, réponse, candidats ICE, raccrocher)
 * par le flux temps réel. useCall().startCall(person, 'audio' | 'video') lance un appel depuis n'importe quelle page.
 */

const FALLBACK_ICE = [{ urls: ['stun:stun.l.google.com:19302'] }]
let iceServersPromise = null
const iceServers = () => (iceServersPromise ??= apiGet('/calls/ice-servers').then((r) => r.iceServers).catch(() => FALLBACK_ICE))

const signal = (body) => apiPost('/calls/signal', body)
const withAvatar = (p) => ({ ...p, photo: p?.photo || DEFAULT_AVATAR })

function mediaError(e) {
  if (e?.name === 'NotAllowedError') return 'Autorisez le micro (et la caméra) dans votre navigateur pour appeler.'
  if (e?.name === 'NotFoundError') return 'Aucun micro ou caméra détecté sur cet appareil.'
  if (!window.isSecureContext) return 'Les appels demandent une connexion sécurisée (https).'
  return 'Impossible d’accéder au micro ou à la caméra.'
}

/** Petite sonnerie (bips) tant qu'un appel sonne : WebAudio, sans fichier son. */
function useRingtone(active) {
  useEffect(() => {
    if (!active) return undefined
    let ctx
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)()
    } catch {
      return undefined
    }
    const beep = () => {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {})
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.frequency.value = 660
      gain.gain.setValueAtTime(0.0001, ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.15, ctx.currentTime + 0.05)
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6)
      osc.connect(gain).connect(ctx.destination)
      osc.start()
      osc.stop(ctx.currentTime + 0.65)
      navigator.vibrate?.([300, 200, 300])
    }
    beep()
    const timer = setInterval(beep, 2000)
    return () => {
      clearInterval(timer)
      ctx.close().catch(() => {})
      navigator.vibrate?.(0)
    }
  }, [active])
}

function formatDuration(s) {
  const m = Math.floor(s / 60)
  return `${m}:${String(s % 60).padStart(2, '0')}`
}

function VideoView({ stream, muted = false, className = '', mirror = false }) {
  const ref = useRef(null)
  useEffect(() => {
    if (ref.current && ref.current.srcObject !== stream) ref.current.srcObject = stream ?? null
  }, [stream])
  return <video ref={ref} autoPlay playsInline muted={muted} className={`${className} ${mirror ? '-scale-x-100' : ''}`} />
}

function AudioOut({ stream }) {
  const ref = useRef(null)
  useEffect(() => {
    if (ref.current && ref.current.srcObject !== stream) ref.current.srcObject = stream ?? null
  }, [stream])
  return <audio ref={ref} autoPlay />
}

function RoundButton({ onClick, label, danger, active, children }) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.9 }}
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`grid h-14 w-14 place-items-center rounded-full transition ${
        danger ? 'bg-red-500 text-white hover:bg-red-600' : active ? 'bg-white text-black' : 'bg-white/15 text-white hover:bg-white/25'
      }`}
    >
      {children}
    </motion.button>
  )
}

export default function CallProvider({ children }) {
  // phase : idle | outgoing (ça sonne chez l'autre) | incoming (ça sonne chez moi) | connecting | active
  const [call, setCall] = useState({ phase: 'idle' })
  const [localStream, setLocalStream] = useState(null)
  const [remoteStream, setRemoteStream] = useState(null)
  const [muted, setMuted] = useState(false)
  const [cameraOff, setCameraOff] = useState(false)
  const [now, setNow] = useState(() => Date.now())

  const callRef = useRef(call)
  const pcRef = useRef(null)
  const localRef = useRef(null)
  const pendingIce = useRef([])
  useEffect(() => {
    callRef.current = call
  }, [call])

  useRingtone(call.phase === 'incoming' || call.phase === 'outgoing')

  useEffect(() => {
    if (call.phase !== 'active') return undefined
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [call.phase])
  const seconds = call.activeAt ? Math.max(0, Math.round((now - call.activeAt) / 1000)) : 0

  const cleanup = useCallback(() => {
    pcRef.current?.close()
    pcRef.current = null
    localRef.current?.getTracks().forEach((t) => t.stop())
    localRef.current = null
    pendingIce.current = []
    setLocalStream(null)
    setRemoteStream(null)
    setMuted(false)
    setCameraOff(false)
    setCall({ phase: 'idle' })
  }, [])

  const getMedia = async (media) => {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
      video: media === 'video' ? { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } } : false,
    })
    localRef.current = stream
    setLocalStream(stream)
    return stream
  }

  const createPeer = async (c) => {
    const pc = new RTCPeerConnection({ iceServers: await iceServers() })
    pcRef.current = pc
    localRef.current?.getTracks().forEach((t) => pc.addTrack(t, localRef.current))
    pc.onicecandidate = (e) => {
      if (e.candidate) signal({ to: c.peer.id, callId: c.callId, type: 'ice', data: e.candidate.toJSON() }).catch(() => {})
    }
    pc.ontrack = (e) => setRemoteStream(e.streams[0] ?? new MediaStream([e.track]))
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') setCall((cur) => (cur.callId === c.callId && cur.phase !== 'active' ? { ...cur, phase: 'active', activeAt: Date.now() } : cur))
      if (pc.connectionState === 'failed') {
        toast('La connexion de l’appel a échoué (réseau trop restrictif).', { tone: 'error', duration: 4000 })
        signal({ to: c.peer.id, callId: c.callId, type: 'end' }).catch(() => {})
        cleanup()
      }
    }
    return pc
  }

  const flushIce = async (pc) => {
    for (const candidate of pendingIce.current.splice(0)) await pc.addIceCandidate(candidate).catch(() => {})
  }

  const startCall = useCallback(
    async (person, media = 'audio') => {
      if (callRef.current.phase !== 'idle') return toast('Un appel est déjà en cours.')
      if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) return toast('Ce navigateur ne permet pas les appels.', { tone: 'error' })
      const c = { phase: 'outgoing', callId: crypto.randomUUID(), peer: withAvatar(person), media }
      setCall(c)
      try {
        await getMedia(media)
      } catch (e) {
        cleanup()
        return toast(mediaError(e), { tone: 'error', duration: 4500 })
      }
      try {
        const res = await signal({ to: person.id, callId: c.callId, type: 'invite', media })
        if (res.status === 'busy') {
          toast(`${person.first ?? person.name} est déjà en appel.`)
          cleanup()
        } else if (res.status === 'offline') {
          toast(`${person.first ?? person.name} n’est pas connecté(e) : appel manqué enregistré.`, { duration: 4000 })
          cleanup()
        }
      } catch (e) {
        toast(e.message, { tone: 'error' })
        cleanup()
      }
    },
    [cleanup],
  )

  const accept = async () => {
    const c = callRef.current
    if (c.phase !== 'incoming') return
    setCall({ ...c, phase: 'connecting' })
    try {
      await getMedia(c.media)
    } catch (e) {
      toast(mediaError(e), { tone: 'error', duration: 4500 })
      signal({ to: c.peer.id, callId: c.callId, type: 'decline' }).catch(() => {})
      return cleanup()
    }
    await createPeer(c)
    await signal({ to: c.peer.id, callId: c.callId, type: 'accept' }).catch(() => cleanup())
  }

  const decline = () => {
    const c = callRef.current
    if (c.phase === 'idle') return
    signal({ to: c.peer.id, callId: c.callId, type: c.phase === 'incoming' ? 'decline' : 'end' }).catch(() => {})
    cleanup()
  }

  // Signaux reçus de l'autre membre.
  useEffect(
    () =>
      onRealtime('call', async (s) => {
        const c = callRef.current
        if (s.type === 'invite') {
          if (c.phase !== 'idle') {
            signal({ to: s.from, callId: s.callId, type: 'decline' }).catch(() => {})
            return
          }
          setCall({ phase: 'incoming', callId: s.callId, peer: withAvatar(s.caller ?? { id: s.from, name: 'Un ami' }), media: s.media })
          return
        }
        if (s.callId !== c.callId) return
        try {
          if (s.type === 'accept' && c.phase === 'outgoing') {
            setCall({ ...c, phase: 'connecting' })
            const pc = await createPeer(c)
            const offer = await pc.createOffer()
            await pc.setLocalDescription(offer)
            await signal({ to: c.peer.id, callId: c.callId, type: 'offer', data: pc.localDescription.toJSON() })
          } else if (s.type === 'offer') {
            const pc = pcRef.current ?? (await createPeer(c))
            await pc.setRemoteDescription(s.data)
            await flushIce(pc)
            const answer = await pc.createAnswer()
            await pc.setLocalDescription(answer)
            await signal({ to: c.peer.id, callId: c.callId, type: 'answer', data: pc.localDescription.toJSON() })
          } else if (s.type === 'answer') {
            await pcRef.current?.setRemoteDescription(s.data)
            if (pcRef.current) await flushIce(pcRef.current)
          } else if (s.type === 'ice') {
            const pc = pcRef.current
            if (pc?.remoteDescription) await pc.addIceCandidate(s.data).catch(() => {})
            else pendingIce.current.push(s.data)
          } else if (s.type === 'decline') {
            toast(`${c.peer.first ?? c.peer.name} a refusé l’appel.`)
            cleanup()
          } else if (s.type === 'end') {
            if (s.data?.reason === 'timeout') toast(c.phase === 'incoming' ? 'Appel manqué.' : 'Pas de réponse.')
            else if (c.phase === 'incoming') toast('Appel manqué.')
            else toast('Appel terminé.')
            cleanup()
          }
        } catch (e) {
          console.error(e)
          toast('Erreur pendant l’appel.', { tone: 'error' })
          signal({ to: c.peer.id, callId: c.callId, type: 'end' }).catch(() => {})
          cleanup()
        }
      }),
    // createPeer et flushIce lisent des refs : l'abonnement est posé une seule fois.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cleanup],
  )

  // Fermeture de l'onglet pendant un appel : on prévient l'autre membre.
  useEffect(() => {
    const onUnload = () => {
      const c = callRef.current
      if (c.phase !== 'idle') decline()
    }
    window.addEventListener('pagehide', onUnload)
    return () => window.removeEventListener('pagehide', onUnload)
  })

  const toggleMute = () => {
    localRef.current?.getAudioTracks().forEach((t) => (t.enabled = muted))
    setMuted(!muted)
  }
  const toggleCamera = () => {
    localRef.current?.getVideoTracks().forEach((t) => (t.enabled = cameraOff))
    setCameraOff(!cameraOff)
  }

  const isVideo = call.media === 'video'
  const status =
    call.phase === 'outgoing'
      ? 'Appel en cours…'
      : call.phase === 'incoming'
        ? isVideo
          ? 'Appel vidéo entrant'
          : 'Appel audio entrant'
        : call.phase === 'connecting'
          ? 'Connexion…'
          : formatDuration(seconds)

  return (
    <CallContext.Provider value={{ startCall, inCall: call.phase !== 'idle' }}>
      {children}
      <AnimatePresence>
        {call.phase !== 'idle' && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={`Appel avec ${call.peer.name}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[90] flex flex-col overflow-hidden bg-neutral-950 text-white"
            data-lenis-prevent
          >
            {isVideo && remoteStream && call.phase === 'active' ? (
              <VideoView stream={remoteStream} className="absolute inset-0 h-full w-full object-cover" />
            ) : (
              <div className="absolute inset-0 bg-gradient-to-br from-grad-from/40 via-neutral-950 to-grad-to/40" />
            )}
            {!isVideo && remoteStream && <AudioOut stream={remoteStream} />}

            <div className={`relative z-10 flex flex-col items-center px-6 pt-16 text-center ${isVideo && call.phase === 'active' ? 'drop-shadow-lg' : ''}`}>
              {!(isVideo && call.phase === 'active') && (
                <motion.div animate={call.phase === 'incoming' || call.phase === 'outgoing' ? { scale: [1, 1.06, 1] } : {}} transition={{ repeat: Infinity, duration: 1.6 }}>
                  <Avatar person={call.peer} size="h-28 w-28" className="rounded-full ring-4 ring-white/20" />
                </motion.div>
              )}
              <p className="mt-4 text-2xl font-semibold">{call.peer.name}</p>
              <p className="mt-1 text-sm opacity-80">{status}</p>
            </div>

            {isVideo && localStream && call.phase !== 'incoming' && (
              <VideoView
                stream={localStream}
                muted
                mirror
                className={`absolute right-4 top-4 z-20 aspect-[3/4] w-28 rounded-2xl border border-white/20 bg-black object-cover shadow-xl sm:w-40 ${cameraOff ? 'opacity-0' : ''}`}
              />
            )}

            <div className="relative z-10 mt-auto flex justify-center gap-5 pb-12">
              {call.phase === 'incoming' ? (
                <>
                  <RoundButton onClick={decline} label="Refuser" danger>
                    <PhoneOff size={24} />
                  </RoundButton>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.9 }}
                    onClick={accept}
                    aria-label="Répondre"
                    title="Répondre"
                    className="grid h-14 w-14 place-items-center rounded-full bg-emerald-500 text-white hover:bg-emerald-600"
                  >
                    {isVideo ? <Video size={24} /> : <Phone size={24} />}
                  </motion.button>
                </>
              ) : (
                <>
                  <RoundButton onClick={toggleMute} label={muted ? 'Réactiver le micro' : 'Couper le micro'} active={muted}>
                    {muted ? <MicOff size={22} /> : <Mic size={22} />}
                  </RoundButton>
                  {isVideo && (
                    <RoundButton onClick={toggleCamera} label={cameraOff ? 'Activer la caméra' : 'Couper la caméra'} active={cameraOff}>
                      {cameraOff ? <VideoOff size={22} /> : <Video size={22} />}
                    </RoundButton>
                  )}
                  <RoundButton onClick={decline} label="Raccrocher" danger>
                    <PhoneOff size={24} />
                  </RoundButton>
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </CallContext.Provider>
  )
}
