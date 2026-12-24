import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import {
  Bookmark, Download, Flag, Heart, ImagePlus, Link2, MessageCircle, MoreHorizontal, Music2, Pause, Pencil, Play, Plus, Repeat2, Send, SendHorizontal, Trash2, Upload, Volume2, VolumeX,
} from 'lucide-react'
import KiffLoader from '../components/ui/KiffLoader'
import PageHeader, { Empty, Tabs } from '../components/app/PageHeader'
import Avatar from '../components/ui/Avatar'
import ProfileLink from '../components/ui/ProfileLink'
import Menu from '../components/ui/Menu'
import Modal from '../components/ui/Modal'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import MediaEditor from '../components/ui/MediaEditor'
import ExpandableText from '../components/ui/ExpandableText'
import ShareDialog from '../components/feed/ShareDialog'
import { ReplyTag, ReplyingBanner } from '../components/feed/CommentReply'
import VideoEditor, { EditedVideo } from '../components/ui/VideoEditor'
import { EMPTY_VIDEO_EDIT, videoEditPayload } from '../lib/videoEdit'
import { MusicChip, MusicPicker } from '../components/feed/PostMusic'
import { stopMusic, toMusicBody } from '../lib/music'
import {
  MAX_CAPTION_LENGTH, MAX_COMMENT_LENGTH, MAX_VIDEO_SIZE, ME_KEY, addLoopComment, createLoop, deleteLoop, deleteLoopComment, editLoop, repostLoop,
  fetchLoopComments, loadSavedLoops, markLoopViewed, person, toggleLoopLike, toggleLoopSave, useDemo,
} from '../lib/store'
import { formatCount, timeAgo } from '../lib/format'
import { useReport } from '../lib/reportContext'
import { toast, useNow } from '../lib/toast'

const ACCEPTED = 'video/mp4,video/webm,video/quicktime,image/jpeg,image/png,image/webp'

/** Formulaire « Créer un loop » / « Modifier la légende ». Monté à chaque ouverture. */
function LoopForm({ loop, onDone }) {
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null) // { kind, url }
  const [caption, setCaption] = useState(loop?.caption ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const input = useRef(null)
  const [photo, setPhoto] = useState(null) // photo d'origine, gardée pour pouvoir la retoucher à nouveau
  const [editing, setEditing] = useState(null) // photo ouverte dans l'éditeur
  const cancelEdit = useCallback(() => setEditing(null), [])
  const [videoEdit, setVideoEdit] = useState(EMPTY_VIDEO_EDIT) // retouches de la vidéo choisie
  const [duration, setDuration] = useState(0)
  const [editingVideo, setEditingVideo] = useState(false)
  const cancelVideoEdit = useCallback(() => setEditingVideo(false), [])
  const [music, setMusic] = useState(null) // { source, title, artist, url, cover }
  const [choosingMusic, setChoosingMusic] = useState(false)
  const [keepSound, setKeepSound] = useState(false) // avec une musique : garder aussi le son de la vidéo

  useEffect(() => stopMusic, [])
  useEffect(() => () => preview?.kind === 'video' && URL.revokeObjectURL(preview.url), [preview])

  const pick = async (f) => {
    if (!f) return
    setError('')
    if (f.type.startsWith('video/')) {
      if (f.size > MAX_VIDEO_SIZE) return setError('Vidéo trop lourde (60 Mo maximum).')
      setFile(f)
      setPreview({ kind: 'video', url: URL.createObjectURL(f) })
      setVideoEdit(EMPTY_VIDEO_EDIT)
      setDuration(0)
      setEditingVideo(true)
    } else {
      setEditing(f)
    }
  }

  const edited = (url) => {
    setPhoto(editing)
    setEditing(null)
    setFile(null)
    setPreview({ kind: 'image', url })
  }

  const submit = async (e) => {
    e.preventDefault()
    if (busy) return
    if (loop) {
      setBusy(true)
      try {
        await editLoop(loop.id, caption)
        toast('Légende modifiée')
        return onDone()
      } catch (err) {
        setBusy(false)
        return setError(err.message || 'Modification impossible.')
      }
    }
    if (!preview) return setError('Choisissez une vidéo ou une photo.')
    setBusy(true)
    try {
      await createLoop({
        file: preview.kind === 'video' ? file : null,
        image: preview.kind === 'image' ? preview.url : null,
        caption,
        // Avec une musique, le son de la vidéo est coupé, sauf si on choisit de le garder.
        edit: preview.kind === 'video' ? videoEditPayload({ ...videoEdit, muted: videoEdit.muted || (Boolean(music) && !keepSound) }, duration) : undefined,
        overlayImage: preview.kind === 'video' ? videoEdit.overlayImage : null,
        music: toMusicBody(music),
      })
      toast('Loop publié 🎬')
      onDone()
    } catch (err) {
      setError(err.message || 'Publication impossible.')
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {!loop && (
        <>
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="relative mx-auto grid aspect-[9/16] w-48 place-items-center overflow-hidden rounded-2xl border-2 border-dashed border-line bg-surface text-sm text-muted transition hover:border-primary"
          >
            {preview?.kind === 'video' && !editingVideo && (
              <span className="absolute inset-0 grid place-items-center bg-black">
                <EditedVideo src={preview.url} edit={{ ...videoEdit, muted: true }} box={{ w: 192, h: 341 }} onMeta={setDuration} className="!rounded-none">
                  {videoEdit.overlayImage && <img src={videoEdit.overlayImage} alt="" className="pointer-events-none absolute inset-0 h-full w-full" />}
                </EditedVideo>
              </span>
            )}
            {preview?.kind === 'image' && <img src={preview.url} alt="Aperçu" className="absolute inset-0 h-full w-full object-cover" />}
            {!preview && (
              <span className="flex flex-col items-center gap-2 px-4 text-center">
                {busy ? <KiffLoader size={28} /> : <Upload />}
                Choisir une vidéo ou une photo
                <span className="text-[11px]">MP4, WebM, MOV · 60 Mo max</span>
              </span>
            )}
          </button>
          {preview && (
            <div className="flex items-center justify-center gap-4">
              {preview.kind === 'video' && (
                <button type="button" onClick={() => setEditingVideo(true)} className="flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
                  <Pencil size={16} /> Modifier la vidéo
                </button>
              )}
              {preview.kind === 'image' && photo && (
                <button type="button" onClick={() => setEditing(photo)} className="flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
                  <ImagePlus size={16} /> Modifier la photo
                </button>
              )}
              <button type="button" onClick={() => input.current?.click()} className="text-sm font-medium text-primary hover:underline">
                Changer de fichier
              </button>
            </div>
          )}
          {preview && !music && !choosingMusic && (
            <button type="button" onClick={() => setChoosingMusic(true)} className="mx-auto flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
              <Music2 size={16} /> Ajouter une musique
            </button>
          )}
          {music && !choosingMusic && <MusicChip music={music} onChange={() => setChoosingMusic(true)} onRemove={() => setMusic(null)} />}
          {choosingMusic && <MusicPicker onClose={() => setChoosingMusic(false)} onPick={setMusic} />}
          {music && preview?.kind === 'video' && !videoEdit.muted && (
            <label className="flex items-center justify-center gap-2 text-sm text-muted">
              <input type="checkbox" checked={keepSound} onChange={(e) => setKeepSound(e.target.checked)} className="accent-primary" />
              Garder aussi le son de la vidéo
            </label>
          )}
          <AnimatePresence>
            {editingVideo && preview?.kind === 'video' && (
              <VideoEditor
                src={preview.url}
                initial={videoEdit}
                onCancel={cancelVideoEdit}
                onDone={(edit, d) => {
                  setVideoEdit(edit)
                  setDuration(d)
                  setEditingVideo(false)
                }}
              />
            )}
            {editing && <MediaEditor file={editing} defaultRatio="9:16" title="Modifier la photo" onDone={edited} onCancel={cancelEdit} />}
          </AnimatePresence>
          <input
            ref={input}
            type="file"
            accept={ACCEPTED}
            hidden
            onChange={(e) => {
              pick(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </>
      )}
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-fg">Légende</span>
        <textarea
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          maxLength={MAX_CAPTION_LENGTH}
          rows={3}
          placeholder="Décrivez votre loop… #hashtags"
          className="w-full resize-none rounded-xl bg-surface px-4 py-3 text-sm text-fg outline-none ring-primary/40 placeholder:text-muted/70 focus:ring-2"
        />
        <span className="mt-1 block text-right text-xs text-muted">
          {caption.length}/{MAX_CAPTION_LENGTH}
        </span>
      </label>
      {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
      <button
        type="submit"
        disabled={busy}
        className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-on-primary transition disabled:opacity-60"
      >
        {busy && <KiffLoader size={18} />}
        {loop ? 'Enregistrer' : 'Publier le loop'}
      </button>
    </form>
  )
}

/** Messages laissés sous un loop : liste, envoi, suppression (son message, ou tout message reçu sur son loop). */
function LoopComments({ loop }) {
  const now = useNow()
  const { reportContent } = useReport()
  const [comments, setComments] = useState(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const list = useRef(null)
  const field = useRef(null)
  const [replyTo, setReplyTo] = useState(null) // message auquel on répond
  const me = person(ME_KEY)
  const loopMine = loop.author === ME_KEY
  const target = replyTo && comments?.find((c) => c.id === replyTo.id)

  useEffect(() => {
    let alive = true
    fetchLoopComments(loop.id)
      .then((c) => alive && setComments(c))
      .catch((err) => alive && setError(err.message))
    return () => {
      alive = false
    }
  }, [loop.id])

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight })
  }, [comments?.length])

  const send = async (e) => {
    e.preventDefault()
    const value = text.trim()
    if (!value || busy) return
    setBusy(true)
    setError('')
    try {
      const c = await addLoopComment(loop.id, value, target?.id ?? null)
      setComments((cs) => [...(cs ?? []), c])
      setText('')
      setReplyTo(null)
    } catch (err) {
      setError(err.message || 'Envoi impossible.')
    } finally {
      setBusy(false)
    }
  }

  const remove = async (id) => {
    const before = comments
    setComments((cs) => cs.filter((c) => c.id !== id))
    try {
      await deleteLoopComment(loop.id, id)
    } catch (err) {
      setComments(before)
      toast(err.message || 'Suppression impossible.', { tone: 'error' })
    }
  }

  return (
    <div className="flex max-h-[70svh] flex-col">
      <div ref={list} className="-mx-1 min-h-32 flex-1 overflow-y-auto px-1" data-lenis-prevent>
        {comments === null ? (
          !error && (
            <div className="grid place-items-center py-10">
              <KiffLoader size={26} />
            </div>
          )
        ) : comments.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted">Aucun message pour l’instant. Soyez le premier à réagir !</p>
        ) : (
          <ul className="space-y-3 py-1">
            {comments.map((c) => {
              const author = person(c.author)
              const mine = c.author === ME_KEY
              const items = [
                (mine || loopMine) && { label: 'Supprimer', icon: Trash2, danger: true, onSelect: () => remove(c.id) },
                !mine && {
                  label: 'Signaler le message',
                  icon: Flag,
                  danger: true,
                  onSelect: () => reportContent({ type: 'COMMENT', id: c.id, label: `le message de ${author.first}`, author: { id: author.handle, handle: author.handle } }),
                },
              ].filter(Boolean)
              return (
                <li key={c.id} id={`comment-${c.id}`} className={`flex gap-2.5 rounded-2xl ${c.replyTo ? 'ml-8' : ''}`}>
                  <ProfileLink person={author} aria-label={`Profil de ${author.name}`}>
                    <Avatar person={author} size="h-8 w-8" />
                  </ProfileLink>
                  <div className="min-w-0 flex-1">
                    <ReplyTag replyTo={c.replyTo} />
                    <div className="inline-block max-w-full rounded-2xl bg-surface-strong px-3.5 py-2">
                      <ProfileLink person={author} className="block text-sm font-semibold text-fg hover:underline">{mine ? 'Vous' : author.name}</ProfileLink>
                      <ExpandableText text={c.text} lines={4} className="text-sm text-fg" buttonClassName="text-xs text-muted hover:text-fg" />
                    </div>
                    <p className="mt-0.5 flex items-center gap-2 px-2 text-[11px] text-muted">
                      <span>{timeAgo(c.createdAt, now)}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setReplyTo(c)
                          field.current?.focus()
                        }}
                        className="font-semibold hover:text-primary"
                      >
                        Répondre
                      </button>
                    </p>
                  </div>
                  {items.length > 0 && <Menu label={`Options du message de ${author.first}`} icon={MoreHorizontal} buttonClassName="h-8 w-8" items={items} />}
                </li>
              )
            })}
          </ul>
        )}
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-red-500">{error}</p>}
      <div className="mt-3 border-t border-line pt-3">
      <ReplyingBanner comment={target} onCancel={() => setReplyTo(null)} />
      <form onSubmit={send} className="flex items-center gap-2.5">
        <Avatar person={me} size="h-8 w-8" />
        <label className="flex-1">
          <span className="sr-only">Écrire un message</span>
          <input
            ref={field}
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={MAX_COMMENT_LENGTH}
            onKeyDown={(e) => e.key === 'Escape' && target && (e.stopPropagation(), setReplyTo(null))}
            placeholder={target ? `Répondre à ${target.author === ME_KEY ? 'vous-même' : person(target.author).first}…` : loopMine ? 'Répondre…' : `Réagir au loop de ${person(loop.author).first}…`}
            className="w-full rounded-full bg-surface-strong px-4 py-2.5 text-sm text-fg outline-none ring-primary/40 placeholder:text-muted/70 focus:ring-2"
          />
        </label>
        <button
          type="submit"
          disabled={!text.trim() || busy}
          aria-label="Envoyer le message"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary text-on-primary transition disabled:opacity-40"
        >
          {busy ? <KiffLoader size={16} /> : <SendHorizontal size={17} />}
        </button>
      </form>
      </div>
    </div>
  )
}

/** Musique d'un loop : jouée en boucle tant qu'il est à l'écran, pas en pause et avec le son activé. */
function LoopMusic({ music, playing }) {
  const ref = useRef(null)
  useEffect(() => {
    const a = ref.current
    if (!a) return
    if (playing) {
      stopMusic() // une musique de publication en cours s'arrête
      a.play().catch(() => {})
    } else a.pause()
  }, [playing])
  return <audio ref={ref} src={music.url} loop preload="none" />
}

function LoopMedia({ loop, active, paused, muted }) {
  const videoUrl = loop.kind === 'video' ? loop.src : null
  const video = useRef(null)
  // Une vidéo retouchée est préparée par Cloudinary après la publication : on réessaie tant qu'elle n'est pas prête.
  const [attempt, setAttempt] = useState(0)
  const retry = useRef(null)
  useEffect(() => () => clearTimeout(retry.current), [])
  const onVideoError = () => {
    if (attempt >= 20) return
    retry.current = setTimeout(() => setAttempt((n) => n + 1), 4000)
  }

  useEffect(() => {
    const v = video.current
    if (!v) return
    if (active && !paused) v.play().catch(() => {})
    else v.pause()
  }, [active, paused, videoUrl, attempt])

  useEffect(() => {
    if (active) markLoopViewed(loop.id)
  }, [active, loop.id])

  const song = loop.music ? <LoopMusic music={loop.music} playing={active && !paused && !muted} /> : null

  if (loop.kind === 'video') {
    return videoUrl ? (
      <>
      {song}
      <video key={attempt} ref={video} src={videoUrl} muted={muted} loop playsInline onError={onVideoError} className="absolute inset-0 h-full w-full object-cover" />
      </>
    ) : (
      <div className="absolute inset-0 grid place-items-center bg-black text-white/60">
        <KiffLoader size={28} />
      </div>
    )
  }
  // Loop photo : léger zoom continu (effet « Ken Burns ») quand il est à l'écran.
  return (
    <>
    {song}
    <motion.img
      src={loop.src}
      alt=""
      animate={active && !paused ? { scale: [1, 1.12] } : { scale: 1 }}
      transition={active ? { duration: 8, ease: 'linear', repeat: Infinity, repeatType: 'reverse' } : { duration: 0.3 }}
      className="absolute inset-0 h-full w-full object-cover"
    />
    </>
  )
}

function LoopItem({ loop, now, muted, onToggleMute, onEdit, onDelete, onComments }) {
  const { reportContent } = useReport()
  const root = useRef(null)
  const [active, setActive] = useState(false)
  const [burst, setBurst] = useState(0)
  const [paused, setPaused] = useState(false)
  const [sharing, setSharing] = useState(false)
  const tapTimer = useRef(null)
  const author = person(loop.author)
  const mine = loop.author === ME_KEY

  useEffect(() => {
    const io = new IntersectionObserver(([entry]) => setActive(entry.intersectionRatio > 0.6), { threshold: [0, 0.6, 1] })
    io.observe(root.current)
    return () => io.disconnect()
  }, [])

  // Loop qui sort de l'écran : la pause est oubliée, il repart au retour.
  const [wasActive, setWasActive] = useState(active)
  if (wasActive !== active) {
    setWasActive(active)
    if (!active) setPaused(false)
  }
  useEffect(() => () => clearTimeout(tapTimer.current), [])

  // Un toucher = pause / lecture ; deux touchers rapprochés = j'aime (le premier est annulé).
  const onTap = (e) => {
    if (e.target.closest('button, a, [role="menu"]')) return
    clearTimeout(tapTimer.current)
    if (e.detail > 1) return
    tapTimer.current = setTimeout(() => setPaused((p) => !p), 250)
  }

  const download = async () => {
    const ext = loop.kind === 'video' ? 'mp4' : 'jpg'
    const name = `kiff-loop-${author.handle ?? 'kiff'}-${loop.id.slice(0, 8)}.${ext}`
    toast('Téléchargement…')
    try {
      const res = await fetch(loop.src, { mode: 'cors' })
      if (!res.ok) throw new Error(String(res.status))
      const url = URL.createObjectURL(await res.blob())
      const a = Object.assign(document.createElement('a'), { href: url, download: name })
      document.body.append(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
    } catch {
      // Repli : Cloudinary envoie le fichier en pièce jointe (fl_attachment) ; sinon, ouverture dans un onglet.
      const attach = loop.src.includes('/upload/') ? loop.src.replace('/upload/', '/upload/fl_attachment/') : loop.src
      window.open(attach, '_blank', 'noopener')
    }
  }

  const like = () => toggleLoopLike(loop.id)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/loops/${loop.id}`)
      toast('Lien copié')
    } catch {
      toast('Impossible de copier le lien.', { tone: 'error' })
    }
  }

  const items = mine
    ? [
        { label: 'Modifier la légende', icon: Pencil, onSelect: onEdit },
        ...(loop.canShare ? [{ label: 'Partager à un ami', icon: Send, onSelect: () => setSharing(true) }] : []),
        { label: loop.kind === 'video' ? 'Télécharger la vidéo' : 'Télécharger l’image', icon: Download, onSelect: download },
        { label: 'Copier le lien', icon: Link2, onSelect: copy },
        { label: 'Supprimer', icon: Trash2, danger: true, onSelect: onDelete },
      ]
    : [
        // Seulement si l'auteur de l'original l'autorise (Paramètres).
        ...(loop.canRepost
          ? [{ label: 'Republier dans mes loops', icon: Repeat2, onSelect: () => repostLoop(loop.id).then(() => toast('Loop republié'), (e) => toast(e.message, { tone: 'error' })) }]
          : []),
        ...(loop.canShare ? [{ label: 'Partager à un ami', icon: Send, onSelect: () => setSharing(true) }] : []),
        { label: loop.kind === 'video' ? 'Télécharger la vidéo' : 'Télécharger l’image', icon: Download, onSelect: download },
        { label: 'Copier le lien', icon: Link2, onSelect: copy },
        {
          label: 'Signaler ce loop',
          icon: Flag,
          danger: true,
          onSelect: () => reportContent({ type: 'LOOP', id: loop.id, label: `le loop de ${author.first}`, author: { id: author.handle, handle: author.handle } }),
        },
      ]

  const side = 'flex flex-col items-center gap-0.5 text-[11px] font-semibold leading-tight text-white drop-shadow'

  return (
    <section ref={root} id={`loop-${loop.id}`} className="flex h-[var(--loop-h)] snap-start snap-always items-center justify-center py-2">
      <div
        className="relative h-full max-h-[820px] w-full max-w-[min(100%,calc(var(--loop-h)*0.5625))] overflow-hidden rounded-[1.75rem] bg-black shadow-2xl shadow-black/30"
        onClick={onTap}
        onDoubleClick={(e) => {
          if (e.target.closest('button, a, [role="menu"]')) return
          clearTimeout(tapTimer.current)
          if (!loop.liked) like()
          setBurst((b) => b + 1)
        }}
      >
        <LoopMedia loop={loop} active={active} paused={paused} muted={muted} />

        {/* En pause : gros bouton lecture au centre. */}
        <AnimatePresence>
          {paused && (
            <motion.button
              type="button"
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.2 }}
              onClick={() => setPaused(false)}
              aria-label="Reprendre la lecture"
              className="absolute left-1/2 top-1/2 z-10 grid h-20 w-20 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-black/45 text-white backdrop-blur"
            >
              <Play size={38} className="translate-x-0.5 fill-white" />
            </motion.button>
          )}
        </AnimatePresence>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/30 via-transparent to-black/75" />

        {/* Cœur au double-clic */}
        <AnimatePresence>
          {burst > 0 && (
            <motion.span
              key={burst}
              initial={{ scale: 0.3, opacity: 0 }}
              animate={{ scale: [0.3, 1.2, 1], opacity: [0, 1, 0] }}
              transition={{ duration: 0.9 }}
              className="pointer-events-none absolute inset-0 grid place-items-center"
            >
              <Heart size={110} className="fill-red-500 text-red-500 drop-shadow-2xl" />
            </motion.span>
          )}
        </AnimatePresence>

        {/* Son et pause en haut à gauche : la colonne d'actions (à droite) monte jusqu'en haut sur les petits écrans. */}
        {loop.kind === 'video' && (
          <div className="absolute left-3 top-3 flex gap-2">
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              aria-label={paused ? 'Lecture' : 'Pause'}
              className="grid h-10 w-10 place-items-center rounded-full bg-black/35 text-white backdrop-blur transition hover:bg-black/55"
            >
              {paused ? <Play size={18} className="translate-x-px" /> : <Pause size={18} />}
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Activer le son' : 'Couper le son'}
              className="grid h-10 w-10 place-items-center rounded-full bg-black/35 text-white backdrop-blur transition hover:bg-black/55"
            >
              {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>
          </div>
        )}

        {/* Actions */}
        <div className="absolute bottom-24 right-2.5 flex flex-col items-center gap-2 [@media(min-height:760px)]:gap-3">
          <ProfileLink person={author} aria-label={`Profil de ${author.name}`}>
            <Avatar person={author} size="h-10 w-10" className="mb-1 rounded-full ring-2 ring-white" />
          </ProfileLink>
          <motion.button type="button" whileTap={{ scale: 0.8 }} onClick={like} aria-pressed={loop.liked} aria-label={loop.liked ? 'Je n’aime plus' : 'J’aime'} className={side}>
            <span className="grid h-10 w-10 place-items-center rounded-full bg-black/30 backdrop-blur">
              <Heart size={22} className={loop.liked ? 'fill-red-500 text-red-500' : ''} />
            </span>
            {formatCount(loop.likes)}
          </motion.button>
          <motion.button type="button" whileTap={{ scale: 0.8 }} onClick={onComments} aria-label={`Messages (${loop.comments ?? 0})`} className={side}>
            <span className="grid h-10 w-10 place-items-center rounded-full bg-black/30 backdrop-blur">
              <MessageCircle size={21} />
            </span>
            {formatCount(loop.comments ?? 0)}
          </motion.button>
          {loop.canShare && (
            <motion.button type="button" whileTap={{ scale: 0.8 }} onClick={() => setSharing(true)} aria-label="Partager à un ami" className={side}>
              <span className="grid h-10 w-10 place-items-center rounded-full bg-black/30 backdrop-blur">
                <Send size={20} />
              </span>
              Partager
            </motion.button>
          )}
          <motion.button
            type="button"
            whileTap={{ scale: 0.8 }}
            onClick={() => {
              toggleLoopSave(loop.id)
              toast(loop.saved ? 'Retiré des enregistrements' : 'Loop enregistré')
            }}
            aria-pressed={loop.saved}
            aria-label={loop.saved ? 'Retirer des enregistrements' : 'Enregistrer'}
            className={side}
          >
            <span className="grid h-10 w-10 place-items-center rounded-full bg-black/30 backdrop-blur">
              <Bookmark size={20} className={loop.saved ? 'fill-white' : ''} />
            </span>
            {loop.saved ? 'Enregistré' : 'Garder'}
          </motion.button>
          <div className="rounded-full bg-black/30 backdrop-blur">
            <Menu label={`Options du loop de ${author.first}`} icon={MoreHorizontal} direction="up" buttonClassName="h-10 w-10 text-white! hover:bg-white/10!" items={items} />
          </div>
        </div>

        <div className="absolute inset-x-4 bottom-4 pr-14 text-white">
          {loop.repostOf && (
            <p className="mb-0.5 flex items-center gap-1 text-xs opacity-90 drop-shadow">
              <Repeat2 size={13} /> Republié de{' '}
              <ProfileLink person={person(loop.repostOf.author)} className="font-semibold hover:underline">{person(loop.repostOf.author).name}</ProfileLink>
            </p>
          )}
          <p className="font-semibold drop-shadow">
            {mine ? 'Vous' : <ProfileLink person={author} className="hover:underline">{author.name}</ProfileLink>} <span className="font-normal opacity-80">· {timeAgo(loop.createdAt, now)}</span>
          </p>
          {loop.caption && <ExpandableText text={loop.caption} lines={3} className="mt-1 max-h-[45svh] overflow-y-auto text-sm drop-shadow" buttonClassName="text-white/80 hover:text-white" />}
          <p className="mt-2 flex items-center gap-1.5 text-xs opacity-90">
            <Music2 size={13} /> {loop.sound} · {formatCount(loop.views)} vues
          </p>
        </div>
      </div>
      {loop.canShare && <ShareDialog open={sharing} onClose={() => setSharing(false)} kind="loop" id={loop.repostOf?.id ?? loop.id} />}
    </section>
  )
}

export default function Loops() {
  const feed = useDemo((s) => s.loops)
  const saved = useDemo((s) => s.savedLoops)
  const memberLoops = useDemo((s) => s.member?.loops)
  const now = useNow()
  const [params, setParams] = useSearchParams()
  const focusId = params.get('loop')
  const [tab, setTab] = useState('all')
  const [commentsFor, setCommentsFor] = useState(null) // loop dont le panneau de messages est ouvert
  const [muted, setMuted] = useState(true)
  const scroller = useRef(null)
  const [form, setForm] = useState(null) // null | { loop?: object }
  const [toDelete, setToDelete] = useState(null)

  useEffect(() => {
    document.title = 'Loops · Kiff'
  }, [])

  // Onglet « Enregistrés » : rechargé à chaque ouverture (enregistrements faits ailleurs).
  useEffect(() => {
    if (tab !== 'saved') return
    loadSavedLoops().catch((err) => toast(err.message || 'Chargement impossible.', { tone: 'error' }))
  }, [tab])

  // Loop ouvert depuis un profil (/loops?loop=…) : ajouté en tête s'il n'est pas dans le fil.
  const focused = focusId && !feed.some((l) => l.id === focusId) ? memberLoops?.find((l) => l.id === focusId) : null
  const loops = tab === 'saved' ? saved : focused ? [focused, ...feed] : feed

  useEffect(() => {
    if (!focusId || tab !== 'all') return
    const el = document.getElementById(`loop-${focusId}`)
    if (el) scroller.current?.scrollTo({ top: el.offsetTop - scroller.current.offsetTop })
  }, [focusId, tab])

  const switchTab = (t) => {
    setTab(t)
    if (focusId) setParams({}, { replace: true })
    scroller.current?.scrollTo({ top: 0 })
  }
  // Le panneau suit le loop (compteur de messages à jour).
  const commentsLoop = commentsFor && (loops ?? []).find((l) => l.id === commentsFor)

  return (
    <>
      <PageHeader
        title="Loops"
        subtitle={<span className="hidden sm:inline">Des vidéos courtes, plein écran. Double-cliquez pour aimer.</span>}
        action={
          <button type="button" onClick={() => setForm({})} className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary">
            <Plus size={18} /> Créer un loop
          </button>
        }
      />

      <Tabs
        label="Loops à afficher"
        value={tab}
        onChange={switchTab}
        tabs={[
          { id: 'all', label: 'Pour vous' },
          { id: 'saved', label: 'Enregistrés', count: saved ? saved.filter((l) => l.saved).length : undefined },
        ]}
      />

      {loops === null ? (
        <div className="grid place-items-center py-20">
          <KiffLoader size={32} />
        </div>
      ) : loops.length === 0 ? (
        tab === 'saved' ? (
          <Empty title="Aucun loop enregistré" text="Touchez « Garder » sur un loop pour le retrouver ici." />
        ) : (
          <Empty title="Aucun loop" text="Publiez votre première vidéo courte !" />
        )
      ) : (
        // Hauteur d’un loop = écran moins en-tête, titre de page et barre mobile.
        <div
          ref={scroller}
          data-lenis-prevent
          className="no-scrollbar h-[var(--loop-h)] snap-y snap-mandatory overflow-y-auto overscroll-contain rounded-[1.75rem] [--loop-h:calc(100svh-15rem)] lg:[--loop-h:calc(100svh-12rem)]"
        >
          {loops.map((loop) => (
            <LoopItem
              key={loop.id}
              loop={loop}
              now={now}
              muted={muted}
              onToggleMute={() => setMuted((m) => !m)}
              onEdit={() => setForm({ loop })}
              onDelete={() => setToDelete(loop.id)}
              onComments={() => setCommentsFor(loop.id)}
            />
          ))}
        </div>
      )}

      <Modal open={form !== null} onClose={() => setForm(null)} title={form?.loop ? 'Modifier le loop' : 'Créer un loop'}>
        <LoopForm
          loop={form?.loop}
          onDone={() => {
            // Nouveau loop : on revient en haut pour le voir tout de suite.
            if (!form?.loop) scroller.current?.scrollTo({ top: 0, behavior: 'smooth' })
            setForm(null)
          }}
        />
      </Modal>
      <Modal open={Boolean(commentsLoop)} onClose={() => setCommentsFor(null)} title={commentsLoop ? `Messages · ${formatCount(commentsLoop.comments ?? 0)}` : 'Messages'}>
        {commentsLoop && <LoopComments key={commentsLoop.id} loop={commentsLoop} />}
      </Modal>
      <ConfirmDialog
        open={toDelete !== null}
        onClose={() => setToDelete(null)}
        title="Supprimer ce loop ?"
        description="La vidéo sera définitivement supprimée."
        onConfirm={() => {
          deleteLoop(toDelete)
          toast('Loop supprimé')
        }}
      />
    </>
  )
}
