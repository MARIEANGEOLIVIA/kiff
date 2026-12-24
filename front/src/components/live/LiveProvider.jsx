import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Eye, Heart, Mic, MicOff, Radio, SendHorizontal, SwitchCamera, Video, VideoOff, Volume2, X } from 'lucide-react'
import Avatar from '../ui/Avatar'
import KiffLoader from '../ui/KiffLoader'
import { apiDelete, apiGet, apiPost } from '../../lib/api'
import { LiveContext } from '../../lib/liveContext'
import { onRealtime } from '../../lib/realtime'
import { DEFAULT_AVATAR } from '../../lib/store'
import { toast } from '../../lib/toast'

/*
 * Kiff Live : un membre filme en direct pour ses amis. Comme les appels, l'image passe de navigateur à navigateur
 * (WebRTC) : l'hôte ouvre une connexion par spectateur (20 au plus). L'API garde qui est en live et qui regarde,
 * relaie la mise en relation (offre, réponse, candidats ICE), les commentaires et les réactions par le flux temps réel.
 */

const FALLBACK_ICE = [{ urls: ['stun:stun.l.google.com:19302'] }]
let iceServersPromise = null
const iceServers = () => (iceServersPromise ??= apiGet('/calls/ice-servers').then((r) => r.iceServers).catch(() => FALLBACK_ICE))

const REACTIONS = ['❤️', '🔥', '😂', '😮', '👏', '🎉']
const withAvatar = (p) => ({ ...p, photo: p?.photo || DEFAULT_AVATAR })

function mediaError(e) {
  if (e?.name === 'NotAllowedError') return 'Autorisez la caméra et le micro dans votre navigateur pour lancer un live.'
  if (e?.name === 'NotFoundError') return 'Aucune caméra détectée sur cet appareil.'
  if (!window.isSecureContext) return 'Le live demande une connexion sécurisée (https).'
  return 'Impossible d’accéder à la caméra.'
}

function formatDuration(s) {
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}

/** Candidats ICE regroupés par destinataire et envoyés par lots : beaucoup moins de requêtes avec 20 spectateurs. */
function createIceBatcher(liveIdRef) {
  const queues = new Map()
  return (to, candidate) => {
    let q = queues.get(to)
    if (!q) {
      q = []
      queues.set(to, q)
      setTimeout(() => {
        queues.delete(to)
        if (liveIdRef.current) apiPost(`/lives/${liveIdRef.current}/signal`, { to, type: 'ice', data: q }).catch(() => {})
      }, 250)
    }
    q.push(candidate)
  }
}

/** Caméra en 720p ; son sens (hauteur ou largeur) est ensuite ajusté à l'écran par fitCameraToScreen. */
function cameraConstraints(facingMode) {
  return { facingMode, width: { ideal: 1280 }, height: { ideal: 720 } }
}

// Orientation de l'écran (pas la taille de la fenêtre : le clavier ouvert la réduit).
const screenIsPortrait = () => {
  const type = window.screen?.orientation?.type
  return type ? type.startsWith('portrait') : window.screen.height >= window.screen.width
}
const trackIsPortrait = (track) => {
  const { width, height } = track.getSettings()
  return width && height ? height >= width : null
}

/**
 * Le live prend la forme de l'appareil : image en hauteur sur un téléphone tenu droit, en largeur sinon.
 * Selon le navigateur, largeur et hauteur demandées s'appliquent au capteur (en paysage) ou à l'écran :
 * si l'image reçue n'est pas dans le sens de l'écran, on redemande avec les deux inversées.
 */
async function fitCameraToScreen(track) {
  if (!track || track.readyState !== 'live') return
  const want = screenIsPortrait()
  const got = trackIsPortrait(track)
  if (got === null || got === want) return
  const { width, height } = track.getSettings()
  try {
    await track.applyConstraints({ width: { ideal: height }, height: { ideal: width } })
  } catch {
    // Caméra qui ne sait pas faire : l'image reste entière (fond flouté autour).
  }
}

/**
 * Image du live. Si la caméra filme dans un autre format que l'écran (webcam 16:9 sur un écran en hauteur),
 * l'image est montrée en entier et le reste de l'écran est rempli par la même image floutée ;
 * si les formats sont proches, elle remplit l'écran.
 */
function LiveVideo({ stream, muted = false, mirror = false, onBlocked }) {
  const ref = useRef(null)
  const [fit, setFit] = useState('cover')
  const measure = () => {
    const el = ref.current
    if (!el?.videoWidth || !el.clientHeight) return
    const ratio = el.videoWidth / el.videoHeight / (el.clientWidth / el.clientHeight)
    setFit(ratio > 1.2 || ratio < 1 / 1.2 ? 'contain' : 'cover')
  }
  useEffect(() => {
    const el = ref.current
    if (!el) return undefined
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  useEffect(() => {
    const el = ref.current
    if (!el || el.srcObject === stream) return
    el.srcObject = stream ?? null
    if (stream) el.play?.().catch(() => onBlocked?.())
  }, [stream, onBlocked])
  useEffect(() => {
    if (ref.current) ref.current.muted = muted
  }, [muted])
  // Fond flouté : même flux, toujours muet.
  const backdrop = useCallback(
    (el) => {
      if (el && el.srcObject !== stream) {
        el.srcObject = stream ?? null
        el.play?.().catch(() => {})
      }
    },
    [stream],
  )
  return (
    <>
    {fit === 'contain' && stream && (
      <video
        ref={backdrop}
        autoPlay
        playsInline
        muted
        aria-hidden="true"
        className={`absolute inset-0 h-full w-full scale-125 object-cover opacity-70 blur-2xl ${mirror ? '-scale-x-125' : ''}`}
      />
    )}
    <video
      ref={ref}
      autoPlay
      playsInline
      muted={muted}
      onLoadedMetadata={measure}
      onResize={measure}
      className={`absolute inset-0 h-full w-full ${fit === 'contain' ? 'object-contain' : 'bg-black object-cover'} ${mirror ? '-scale-x-100' : ''}`}
    />
    </>
  )
}

function IconButton({ onClick, label, active, children, className = '' }) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.9 }}
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`grid h-11 w-11 place-items-center rounded-full backdrop-blur transition ${active ? 'bg-white text-black' : 'bg-black/40 text-white hover:bg-black/60'} ${className}`}
    >
      {children}
    </motion.button>
  )
}

/** Commentaires, réactions qui s'envolent et barre d'écriture : communs à l'hôte et aux spectateurs. */
function LiveChat({ liveId, comments, bursts, onBurstDone }) {
  const [text, setText] = useState('')
  const listRef = useRef(null)

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })
  }, [comments.length])

  const send = async (e) => {
    e.preventDefault()
    const body = text.trim()
    if (!body) return
    setText('')
    try {
      await apiPost(`/lives/${liveId}/comments`, { text: body })
    } catch (err) {
      toast(err.message || 'Envoi impossible.', { tone: 'error' })
    }
  }

  const react = (emoji) => {
    onBurstDone(null, emoji)
    apiPost(`/lives/${liveId}/reactions`, { emoji }).catch(() => {})
  }

  return (
    <div className="relative z-10 mt-auto space-y-3 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-16">
      <div className="pointer-events-none absolute bottom-28 right-4 h-64 w-16">
        <AnimatePresence>
          {bursts.map((b) => (
            <motion.span
              key={b.key}
              initial={{ y: 0, x: 0, opacity: 1, scale: 0.8 }}
              animate={{ y: -240, x: b.drift, opacity: 0, scale: 1.6 }}
              transition={{ duration: 1.8, ease: 'easeOut' }}
              onAnimationComplete={() => onBurstDone(b.key)}
              className="absolute bottom-0 left-1/2 text-3xl"
            >
              {b.emoji}
            </motion.span>
          ))}
        </AnimatePresence>
      </div>

      <ul ref={listRef} aria-live="polite" className="no-scrollbar max-h-52 space-y-2 overflow-y-auto pr-16 [mask-image:linear-gradient(to_bottom,transparent,black_30%)]">
        {comments.map((c) => (
          <li key={c.id} className="flex items-start gap-2 text-sm text-white">
            <Avatar person={withAvatar(c.author)} size="h-7 w-7" />
            <p className="min-w-0 drop-shadow">
              <span className="font-semibold">{c.author.first ?? c.author.name}</span> <span className="break-words opacity-95">{c.text}</span>
            </p>
          </li>
        ))}
      </ul>

      <div className="flex gap-1.5">
        {REACTIONS.map((emoji) => (
          <motion.button key={emoji} type="button" whileTap={{ scale: 1.4 }} onClick={() => react(emoji)} aria-label={`Réagir ${emoji}`} className="grid h-9 w-9 place-items-center rounded-full bg-white/10 text-lg backdrop-blur">
            {emoji}
          </motion.button>
        ))}
      </div>

      <form onSubmit={send} className="flex items-center gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={300}
          placeholder="Écrire un commentaire…"
          aria-label="Écrire un commentaire"
          className="min-w-0 flex-1 rounded-full border border-white/25 bg-black/30 px-4 py-2.5 text-sm text-white outline-none backdrop-blur placeholder:text-white/60 focus:border-white/60"
        />
        <button type="submit" disabled={!text.trim()} aria-label="Envoyer" className="grid h-10 w-10 place-items-center rounded-full bg-primary text-on-primary disabled:opacity-40">
          <SendHorizontal size={18} />
        </button>
      </form>
    </div>
  )
}

export default function LiveProvider({ children }) {
  const [lives, setLives] = useState([])
  // session : null | { role: 'host', phase: 'setup' | 'starting' | 'live', live? } | { role: 'viewer', phase: 'connecting' | 'watching', live }
  const [session, setSession] = useState(null)
  const [localStream, setLocalStream] = useState(null)
  // Téléphone tourné pendant le live : l'image suit le nouveau sens de l'écran.
  useEffect(() => {
    if (!localStream) return undefined
    const refit = () => fitCameraToScreen(localStream.getVideoTracks()[0])
    const orientation = window.screen?.orientation
    if (orientation) orientation.addEventListener('change', refit)
    else window.addEventListener('orientationchange', refit)
    return () => {
      if (orientation) orientation.removeEventListener('change', refit)
      else window.removeEventListener('orientationchange', refit)
    }
  }, [localStream])
  const [remoteStream, setRemoteStream] = useState(null)
  const [title, setTitle] = useState('')
  const [comments, setComments] = useState([])
  const [bursts, setBursts] = useState([])
  const [viewers, setViewers] = useState(0)
  const [likes, setLikes] = useState(0)
  const [muted, setMuted] = useState(false)
  const [cameraOff, setCameraOff] = useState(false)
  const [facing, setFacing] = useState('user')
  const [soundBlocked, setSoundBlocked] = useState(false)
  const [now, setNow] = useState(() => Date.now())

  const sessionRef = useRef(session)
  const liveIdRef = useRef(null)
  const localRef = useRef(null)
  const peers = useRef(new Map()) // hôte : viewerId -> RTCPeerConnection ; spectateur : hostId -> RTCPeerConnection
  const pendingIce = useRef(new Map())
  const sendIce = useRef(null)
  sendIce.current ??= createIceBatcher(liveIdRef)

  useEffect(() => {
    sessionRef.current = session
    liveIdRef.current = session?.live?.id ?? null
  }, [session])

  const refresh = useCallback(() => {
    apiGet('/lives')
      .then((list) => setLives(list.map((l) => ({ ...l, host: withAvatar(l.host) }))))
      .catch(() => {})
  }, [])
  useEffect(() => {
    refresh()
    return onRealtime('open', refresh)
  }, [refresh])

  useEffect(() => {
    if (session?.phase !== 'live' && session?.phase !== 'watching') return undefined
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [session?.phase])

  const addBurst = useCallback((doneKey, emoji) => {
    if (doneKey != null) return setBursts((b) => b.filter((x) => x.key !== doneKey))
    setBursts((b) => [...b.slice(-15), { key: crypto.randomUUID(), emoji, drift: Math.round(Math.random() * 40 - 20) }])
  }, [])

  const closePeers = () => {
    peers.current.forEach((pc) => pc.close())
    peers.current.clear()
    pendingIce.current.clear()
  }

  const reset = useCallback(() => {
    closePeers()
    localRef.current?.getTracks().forEach((t) => t.stop())
    localRef.current = null
    liveIdRef.current = null
    setLocalStream(null)
    setRemoteStream(null)
    setComments([])
    setBursts([])
    setViewers(0)
    setLikes(0)
    setMuted(false)
    setCameraOff(false)
    setSoundBlocked(false)
    setTitle('')
    setSession(null)
  }, [])

  const getCamera = async (facingMode) => {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
      video: cameraConstraints(facingMode),
    })
    localRef.current?.getTracks().forEach((t) => t.stop())
    await fitCameraToScreen(stream.getVideoTracks()[0])
    localRef.current = stream
    setLocalStream(stream)
    return stream
  }

  // ——— Hôte ———

  const startLive = useCallback(async () => {
    if (sessionRef.current) return toast('Un live est déjà ouvert.')
    if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) return toast('Ce navigateur ne permet pas les lives.', { tone: 'error' })
    setSession({ role: 'host', phase: 'setup' })
    try {
      await getCamera('user')
      setFacing('user')
    } catch (e) {
      reset()
      toast(mediaError(e), { tone: 'error', duration: 4500 })
    }
  }, [reset])

  const goLive = async () => {
    setSession({ role: 'host', phase: 'starting' })
    try {
      const live = await apiPost('/lives', { title: title.trim() })
      setSession({ role: 'host', phase: 'live', live: { ...live, host: withAvatar(live.host) } })
    } catch (e) {
      toast(e.message || 'Impossible de lancer le live.', { tone: 'error' })
      setSession({ role: 'host', phase: 'setup' })
    }
  }

  const offerTo = async (viewerId) => {
    peers.current.get(viewerId)?.close()
    const pc = new RTCPeerConnection({ iceServers: await iceServers() })
    peers.current.set(viewerId, pc)
    localRef.current?.getTracks().forEach((t) => pc.addTrack(t, localRef.current))
    pc.onicecandidate = (e) => e.candidate && sendIce.current(viewerId, e.candidate.toJSON())
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' && peers.current.get(viewerId) === pc) {
        pc.close()
        peers.current.delete(viewerId)
      }
    }
    const offer = await pc.createOffer()
    await pc.setLocalDescription(offer)
    await apiPost(`/lives/${liveIdRef.current}/signal`, { to: viewerId, type: 'offer', data: pc.localDescription.toJSON() })
  }

  const switchCamera = async () => {
    const next = facing === 'user' ? 'environment' : 'user'
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: cameraConstraints(next) })
      const track = stream.getVideoTracks()[0]
      await fitCameraToScreen(track)
      const old = localRef.current?.getVideoTracks()[0]
      peers.current.forEach((pc) => pc.getSenders().find((s) => s.track?.kind === 'video')?.replaceTrack(track))
      if (old) {
        localRef.current.removeTrack(old)
        old.stop()
      }
      track.enabled = !cameraOff
      localRef.current?.addTrack(track)
      setLocalStream(new MediaStream(localRef.current.getTracks()))
      setFacing(next)
    } catch {
      toast('Impossible de changer de caméra.', { tone: 'error' })
    }
  }

  const endLive = async () => {
    const s = sessionRef.current
    if (s?.role === 'host' && s.live) {
      try {
        const res = await apiDelete(`/lives/${s.live.id}`)
        if (res?.seconds != null) toast(`Live terminé · ${formatDuration(res.seconds)} · ${res.likes} réaction${res.likes > 1 ? 's' : ''}`, { duration: 4000 })
      } catch {
        /* le live sera fermé côté API au prochain nettoyage */
      }
    } else if (s?.role === 'viewer') {
      apiPost(`/lives/${s.live.id}/leave`).catch(() => {})
    }
    reset()
  }

  // ——— Spectateur ———

  const watch = useCallback(
    async (live) => {
      const cur = sessionRef.current
      if (cur?.live?.id === live.id) return
      if (cur) return toast('Quittez d’abord le live en cours.')
      if (!window.RTCPeerConnection) return toast('Ce navigateur ne permet pas de regarder les lives.', { tone: 'error' })
      setSession({ role: 'viewer', phase: 'connecting', live: { ...live, host: withAvatar(live.host) } })
      try {
        const res = await apiPost(`/lives/${live.id}/join`)
        setComments(res.comments ?? [])
        setViewers(res.viewers)
        setLikes(res.likes)
      } catch (e) {
        toast(e.message || 'Impossible de rejoindre le live.', { tone: 'error' })
        reset()
        refresh()
      }
    },
    [reset, refresh],
  )

  const answerOffer = async (hostId, offer) => {
    peers.current.get(hostId)?.close()
    const pc = new RTCPeerConnection({ iceServers: await iceServers() })
    peers.current.set(hostId, pc)
    pc.onicecandidate = (e) => e.candidate && sendIce.current(hostId, e.candidate.toJSON())
    pc.ontrack = (e) => {
      setRemoteStream(e.streams[0] ?? new MediaStream([e.track]))
      setSession((cur) => (cur?.role === 'viewer' ? { ...cur, phase: 'watching' } : cur))
    }
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') toast('Connexion au live impossible (réseau trop restrictif).', { tone: 'error', duration: 4000 })
    }
    await pc.setRemoteDescription(offer)
    for (const c of pendingIce.current.get(hostId)?.splice(0) ?? []) await pc.addIceCandidate(c).catch(() => {})
    const answer = await pc.createAnswer()
    await pc.setLocalDescription(answer)
    await apiPost(`/lives/${liveIdRef.current}/signal`, { to: hostId, type: 'answer', data: pc.localDescription.toJSON() })
  }

  // ——— Événements temps réel ———

  useEffect(
    () =>
      onRealtime('live', async (e) => {
        if (e.type === 'started') {
          setLives((list) => [{ ...e.live, host: withAvatar(e.live.host) }, ...list.filter((l) => l.id !== e.live.id && l.host.id !== e.live.host.id)])
          if (!sessionRef.current) toast(`🔴 ${e.live.host.first ?? e.live.host.name} est en direct`, { duration: 4000 })
          return
        }
        if (e.type === 'ended') {
          setLives((list) => list.filter((l) => l.id !== e.liveId))
          const s = sessionRef.current
          if (s?.role === 'viewer' && s.live.id === e.liveId) {
            toast('Le live est terminé.')
            reset()
          }
          return
        }
        if (e.type === 'viewers') setLives((list) => list.map((l) => (l.id === e.liveId ? { ...l, viewers: e.viewers } : l)))

        const s = sessionRef.current
        if (!s?.live || e.liveId !== s.live.id) return
        try {
          if (e.type === 'viewers') setViewers(e.viewers)
          else if (e.type === 'comment') setComments((c) => [...c.slice(-49), e.comment])
          else if (e.type === 'reaction') {
            setLikes(e.likes)
            addBurst(null, e.emoji)
          } else if (e.type === 'viewer_joined' && s.role === 'host') await offerTo(e.viewer.id)
          else if (e.type === 'viewer_left' && s.role === 'host') {
            peers.current.get(e.viewerId)?.close()
            peers.current.delete(e.viewerId)
          } else if (e.type === 'signal') {
            const pc = peers.current.get(e.from)
            if (e.kind === 'offer' && s.role === 'viewer') await answerOffer(e.from, e.data)
            else if (e.kind === 'answer' && pc) {
              await pc.setRemoteDescription(e.data)
              for (const c of pendingIce.current.get(e.from)?.splice(0) ?? []) await pc.addIceCandidate(c).catch(() => {})
            } else if (e.kind === 'ice') {
              const list = Array.isArray(e.data) ? e.data : [e.data]
              if (pc?.remoteDescription) for (const c of list) await pc.addIceCandidate(c).catch(() => {})
              else pendingIce.current.set(e.from, [...(pendingIce.current.get(e.from) ?? []), ...list])
            }
          }
        } catch (err) {
          console.error(err)
        }
      }),
    // offerTo et answerOffer lisent des refs : l'abonnement est posé une seule fois.
    [reset, addBurst],
  )

  // Fermeture de l'onglet : on termine (hôte) ou on quitte (spectateur). L'API fait le ménage sinon.
  useEffect(() => {
    const onHide = () => {
      const s = sessionRef.current
      if (s?.role === 'host' && s.live) apiDelete(`/lives/${s.live.id}`).catch(() => {})
      if (s?.role === 'viewer') apiPost(`/lives/${s.live.id}/leave`).catch(() => {})
    }
    window.addEventListener('pagehide', onHide)
    return () => window.removeEventListener('pagehide', onHide)
  }, [])

  const toggleMute = () => {
    localRef.current?.getAudioTracks().forEach((t) => (t.enabled = muted))
    setMuted(!muted)
  }
  const toggleCamera = () => {
    localRef.current?.getVideoTracks().forEach((t) => (t.enabled = cameraOff))
    setCameraOff(!cameraOff)
  }
  const onSoundBlocked = useCallback(() => setSoundBlocked(true), [])

  const isHost = session?.role === 'host'
  const live = session?.live
  const seconds = live ? Math.max(0, Math.round((now - new Date(live.startedAt).getTime()) / 1000)) : 0
  const onAir = session?.phase === 'live' || session?.phase === 'watching'

  return (
    <LiveContext.Provider value={{ lives, startLive, watch, busy: Boolean(session) }}>
      {children}
      <AnimatePresence>
        {session && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={isHost ? 'Votre live' : `Live de ${live?.host.name}`}
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 40 }}
            className="fixed inset-0 z-[85] flex justify-center bg-black text-white"
            data-lenis-prevent
          >
            <div className="relative flex h-full w-full max-w-md flex-col overflow-hidden">
              {isHost && localStream && <LiveVideo stream={localStream} muted mirror={facing === 'user'} />}
              {!isHost && remoteStream && <LiveVideo stream={remoteStream} muted={soundBlocked} onBlocked={onSoundBlocked} />}
              {((isHost && cameraOff) || (!isHost && !remoteStream)) && (
                <div className="absolute inset-0 grid place-items-center bg-gradient-to-br from-grad-from/40 via-neutral-950 to-grad-to/40">
                  <div className="flex flex-col items-center gap-3">
                    <Avatar person={isHost ? withAvatar(live?.host ?? {}) : live.host} size="h-24 w-24" className="rounded-full ring-4 ring-white/20" />
                    {!isHost && <KiffLoader size={28} />}
                    {!isHost && <p className="text-sm opacity-80">Connexion au live…</p>}
                  </div>
                </div>
              )}

              {/* En-tête */}
              <div className="relative z-10 flex items-start gap-3 bg-gradient-to-b from-black/70 to-transparent px-3 pb-10 pt-[max(0.75rem,env(safe-area-inset-top))]">
                {live && (
                  <div className="flex min-w-0 items-center gap-2 rounded-full bg-black/40 py-1 pl-1 pr-3 backdrop-blur">
                    <Avatar person={live.host} size="h-8 w-8" />
                    <div className="min-w-0 leading-tight">
                      <p className="truncate text-sm font-semibold">{live.host.name}</p>
                      {live.title && <p className="truncate text-xs opacity-80">{live.title}</p>}
                    </div>
                  </div>
                )}
                {onAir && (
                  <div className="flex shrink-0 items-center gap-1.5 pt-1.5">
                    <span className="flex items-center gap-1 rounded-md bg-red-600 px-2 py-0.5 text-xs font-bold tracking-wide">
                      <motion.span animate={{ opacity: [1, 0.3, 1] }} transition={{ repeat: Infinity, duration: 1.4 }} className="h-1.5 w-1.5 rounded-full bg-white" />
                      LIVE
                    </span>
                    <span className="rounded-md bg-black/40 px-2 py-0.5 text-xs tabular-nums backdrop-blur">{formatDuration(seconds)}</span>
                    <span className="flex items-center gap-1 rounded-md bg-black/40 px-2 py-0.5 text-xs backdrop-blur" title="Spectateurs">
                      <Eye size={13} /> {viewers}
                    </span>
                    {likes > 0 && (
                      <span className="flex items-center gap-1 rounded-md bg-black/40 px-2 py-0.5 text-xs backdrop-blur" title="Réactions">
                        <Heart size={13} /> {likes}
                      </span>
                    )}
                  </div>
                )}
                <IconButton onClick={endLive} label={isHost && onAir ? 'Terminer le live' : 'Fermer'} className="ml-auto shrink-0">
                  <X size={20} />
                </IconButton>
              </div>

              {/* Hôte : réglages à droite */}
              {isHost && (
                <div className="relative z-10 ml-auto mr-3 flex flex-col gap-2">
                  <IconButton onClick={switchCamera} label="Changer de caméra">
                    <SwitchCamera size={19} />
                  </IconButton>
                  <IconButton onClick={toggleMute} label={muted ? 'Réactiver le micro' : 'Couper le micro'} active={muted}>
                    {muted ? <MicOff size={19} /> : <Mic size={19} />}
                  </IconButton>
                  <IconButton onClick={toggleCamera} label={cameraOff ? 'Activer la caméra' : 'Couper la caméra'} active={cameraOff}>
                    {cameraOff ? <VideoOff size={19} /> : <Video size={19} />}
                  </IconButton>
                </div>
              )}

              {!isHost && soundBlocked && (
                <button
                  type="button"
                  onClick={() => setSoundBlocked(false)}
                  className="relative z-10 mx-auto mt-4 flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-black"
                >
                  <Volume2 size={16} /> Activer le son
                </button>
              )}

              {/* Bas : préparation (hôte) ou commentaires */}
              {isHost && !onAir ? (
                <div className="relative z-10 mt-auto space-y-3 bg-gradient-to-t from-black/80 to-transparent px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-16">
                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    maxLength={80}
                    placeholder="Donnez un titre à votre live (facultatif)"
                    aria-label="Titre du live"
                    className="w-full rounded-xl border border-white/25 bg-black/30 px-4 py-3 text-sm text-white outline-none backdrop-blur placeholder:text-white/60 focus:border-white/60"
                  />
                  <p className="text-center text-xs opacity-75">Vos amis seront prévenus. Jusqu’à 20 spectateurs en même temps.</p>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={goLive}
                    disabled={!localStream || session.phase === 'starting'}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 py-3.5 font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
                  >
                    {session.phase === 'starting' ? <KiffLoader size={18} /> : <Radio size={18} />}
                    Passer en direct
                  </motion.button>
                </div>
              ) : (
                live && <LiveChat liveId={live.id} comments={comments} bursts={bursts} onBurstDone={addBurst} />
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </LiveContext.Provider>
  )
}
