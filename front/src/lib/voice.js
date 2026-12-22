import { useEffect, useRef, useState } from 'react'

/** Notes vocales : 3 minutes au plus (même limite que l'API). */
export const MAX_VOICE_SECONDS = 180

export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** Format d'enregistrement : WebM/Opus (Chrome, Firefox, Android) ou MP4/AAC (Safari, iPhone). */
function pickMime() {
  if (typeof MediaRecorder === 'undefined') return null
  return ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].find((t) => MediaRecorder.isTypeSupported(t)) ?? ''
}

export const canRecordVoice = () => typeof window !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && pickMime() !== null

/**
 * Enregistrement au micro. start() demande l'accès au micro ; stop() renvoie { file, seconds } ;
 * cancel() jette l'enregistrement. Le micro est toujours relâché à la fin (et si la page change).
 */
export function useVoiceRecorder({ onLimit } = {}) {
  const [recording, setRecording] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const rec = useRef(null) // { recorder, stream, chunks, startedAt, timer, resolve }

  const release = () => {
    const r = rec.current
    if (!r) return
    clearInterval(r.timer)
    r.stream.getTracks().forEach((t) => t.stop())
    rec.current = null
    setRecording(false)
    setSeconds(0)
  }

  useEffect(() => () => {
    if (rec.current?.recorder.state === 'recording') rec.current.recorder.stop()
    release()
  }, [])

  const start = async () => {
    if (rec.current) return
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
    const mimeType = pickMime()
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType, audioBitsPerSecond: 48_000 } : undefined)
    const r = { recorder, stream, chunks: [], startedAt: Date.now(), timer: null, resolve: null }
    recorder.ondataavailable = (e) => e.data.size && r.chunks.push(e.data)
    recorder.onstop = () => {
      const seconds = Math.max(1, Math.min(MAX_VOICE_SECONDS, Math.round((Date.now() - r.startedAt) / 1000)))
      const type = recorder.mimeType || mimeType || 'audio/webm'
      const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm'
      const file = new File(r.chunks, `note-vocale.${ext}`, { type: type.split(';')[0] })
      r.resolve?.({ file, seconds })
    }
    r.timer = setInterval(() => {
      const s = Math.floor((Date.now() - r.startedAt) / 1000)
      setSeconds(s)
      if (s >= MAX_VOICE_SECONDS && !r.limitReached) {
        r.limitReached = true // une seule fois, même si le minuteur tourne encore pendant l'envoi
        onLimit?.()
      }
    }, 250)
    rec.current = r
    recorder.start(250)
    setRecording(true)
  }

  const stop = () =>
    new Promise((resolve) => {
      const r = rec.current
      if (!r) return resolve(null)
      r.resolve = (result) => {
        release()
        resolve(result)
      }
      r.recorder.stop()
    })

  const cancel = () => {
    const r = rec.current
    if (!r) return
    r.resolve = null
    if (r.recorder.state !== 'inactive') r.recorder.stop()
    release()
  }

  return { recording, seconds, start, stop, cancel }
}
