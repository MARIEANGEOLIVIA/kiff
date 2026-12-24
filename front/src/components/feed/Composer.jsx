import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence } from 'motion/react'
import { ImagePlus, Music, SlidersHorizontal, UserPlus, X } from 'lucide-react'
import { TagChips, TagPicker } from './PostTags'
import { MusicChip, MusicPicker } from './PostMusic'
import { stopMusic, toMusicBody } from '../../lib/music'
import MediaEditor from '../ui/MediaEditor'
import KiffLoader from '../ui/KiffLoader'
import Modal from '../ui/Modal'
import Avatar from '../ui/Avatar'
import { MAX_PHOTOS, MAX_POST_LENGTH, ME_KEY, createPost, editPost, person } from '../../lib/store'
import { ACCEPTED_IMAGES, compressImage } from '../../lib/images'
import { toast } from '../../lib/toast'

/** Formulaire de publication (création ou modification). Monté à chaque ouverture : état neuf. */
function ComposerForm({ post, pickOnOpen, onDone }) {
  const me = person(ME_KEY)
  const [text, setText] = useState(post?.text ?? '')
  // { src, file } : file = fichier d'origine (meilleure qualité pour retoucher), absent pour une photo déjà publiée.
  const [photos, setPhotos] = useState(() => (post?.photos ?? []).map((src) => ({ src, file: null })))
  const [editing, setEditing] = useState(null) // { index, file } : photo ouverte dans l'éditeur
  const [opening, setOpening] = useState(null) // index de la photo en cours de chargement pour l'éditeur
  const cancelEdit = useCallback(() => setEditing(null), [])
  const [tags, setTags] = useState(post?.tags ?? []) // amis identifiés
  const [tagging, setTagging] = useState(false)
  const [music, setMusic] = useState(post?.music ?? null) // { source, title, artist, url, cover }
  const [choosingMusic, setChoosingMusic] = useState(false)
  // Formulaire fermé : l'écoute en cours s'arrête.
  useEffect(() => stopMusic, [])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const fileInput = useRef(null)
  const picked = useRef(false)

  const addFiles = async (files) => {
    setError('')
    const room = MAX_PHOTOS - photos.length
    const list = [...files].slice(0, room)
    if (files.length > room) setError(`${MAX_PHOTOS} photos maximum par publication.`)
    setBusy(true)
    try {
      const urls = await Promise.all(list.map((f) => compressImage(f)))
      setPhotos((p) => [...p, ...urls.map((src, i) => ({ src, file: list[i] }))])
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  /** Ouvre l'éditeur sur une photo : son fichier d'origine, ou l'image publiée téléchargée. */
  const edit = async (index) => {
    const photo = photos[index]
    if (photo.file) return setEditing({ index, file: photo.file })
    setOpening(index)
    try {
      const blob = await (await fetch(photo.src)).blob()
      setEditing({ index, file: new File([blob], 'photo', { type: blob.type || 'image/jpeg' }) })
    } catch {
      setError('Impossible d’ouvrir cette photo pour la modifier.')
    } finally {
      setOpening(null)
    }
  }

  const edited = (src) => {
    const { index, file } = editing
    // Le fichier d'origine est gardé : retoucher à nouveau repart de l'original, pas d'une copie déjà compressée.
    setPhotos((p) => p.map((x, i) => (i === index ? { src, file } : x)))
    setEditing(null)
  }

  const empty = !text.trim() && photos.length === 0 && !music
  const tooLong = text.length > MAX_POST_LENGTH

  const submit = async (e) => {
    e.preventDefault()
    if (empty || tooLong || busy) return
    setBusy(true)
    try {
      if (post) {
        await editPost(post.id, { text, photos: photos.map((p) => p.src), tags, music: toMusicBody(music) })
        toast('Publication modifiée')
      } else {
        await createPost({ text, photos: photos.map((p) => p.src), tags, music: toMusicBody(music) })
        toast('Publication partagée 🎉')
      }
      onDone()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="flex gap-3">
        <Avatar person={me} size="h-11 w-11" />
        <label className="flex-1">
          <span className="sr-only">Texte de la publication</span>
          <textarea
            autoFocus={!pickOnOpen}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={`Quoi de neuf, ${me.first} ?`}
            rows={4}
            className="w-full resize-none rounded-xl bg-surface px-4 py-3 text-[15px] text-fg outline-none ring-primary/40 placeholder:text-muted/70 focus:ring-2"
          />
        </label>
      </div>

      {photos.length > 0 && (
        <ul className="grid grid-cols-2 gap-2">
          {photos.map(({ src }, i) => (
            <li key={`${i}-${src.slice(-24)}`} className="relative aspect-[4/3] overflow-hidden rounded-xl">
              <img src={src} alt={`Photo ${i + 1}`} className="absolute inset-0 h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => edit(i)}
                disabled={opening !== null}
                aria-label={`Modifier la photo ${i + 1}`}
                className="absolute bottom-1.5 left-1.5 flex h-8 items-center gap-1.5 rounded-full bg-black/60 px-3 text-xs font-medium text-white backdrop-blur transition hover:bg-black/80"
              >
                {opening === i ? <KiffLoader size={14} /> : <SlidersHorizontal size={14} />} Modifier
              </button>
              <button
                type="button"
                onClick={() => setPhotos((p) => p.filter((_, j) => j !== i))}
                aria-label={`Retirer la photo ${i + 1}`}
                className="absolute right-1.5 top-1.5 grid h-8 w-8 place-items-center rounded-full bg-black/60 text-white backdrop-blur transition hover:bg-black/80"
              >
                <X size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <input
        ref={(el) => {
          fileInput.current = el
          // Ouverture via le bouton « Photo » : on propose directement le choix des fichiers.
          if (el && pickOnOpen && !picked.current) {
            picked.current = true
            requestAnimationFrame(() => el.click())
          }
        }}
        type="file"
        accept={ACCEPTED_IMAGES}
        multiple
        hidden
        onChange={(e) => {
          addFiles(e.target.files)
          e.target.value = ''
        }}
      />

      {music && !choosingMusic && <MusicChip music={music} onChange={() => setChoosingMusic(true)} onRemove={() => setMusic(null)} />}
      {choosingMusic && <MusicPicker onClose={() => setChoosingMusic(false)} onPick={setMusic} />}

      <TagChips value={tags} onChange={setTags} />
      {tagging && <TagPicker value={tags} onChange={setTags} onClose={() => setTagging(false)} />}

      <AnimatePresence>
        {editing && <MediaEditor file={editing.file} title={`Modifier la photo ${editing.index + 1}`} onDone={edited} onCancel={cancelEdit} />}
      </AnimatePresence>

      {error && <p role="alert" className="text-sm text-red-500">{error}</p>}

      <div className="flex items-center gap-3 border-t border-line pt-4">
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          aria-label="Ajouter une photo"
          disabled={busy || photos.length >= MAX_PHOTOS}
          className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-primary transition hover:bg-surface disabled:opacity-50"
        >
          {busy ? <KiffLoader size={18} /> : <ImagePlus size={18} />}
          <span className="hidden sm:inline">Photo</span>
        </button>
        <button
          type="button"
          onClick={() => setTagging((v) => !v)}
          aria-label="Identifier des amis"
          aria-pressed={tagging}
          className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-primary transition hover:bg-surface ${tagging ? 'bg-surface' : ''}`}
        >
          <UserPlus size={18} />
          <span className="hidden sm:inline">Identifier</span>
        </button>
        <button
          type="button"
          onClick={() => setChoosingMusic((v) => !v)}
          aria-label="Ajouter une musique"
          aria-pressed={choosingMusic}
          className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-primary transition hover:bg-surface ${choosingMusic ? 'bg-surface' : ''}`}
        >
          <Music size={18} />
          <span className="hidden sm:inline">Musique</span>
        </button>
        <span className={`ml-auto text-xs ${tooLong ? 'text-red-500' : 'text-muted'}`}>
          {text.length}/{MAX_POST_LENGTH}
        </span>
        <button
          type="submit"
          disabled={empty || tooLong || busy}
          className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary transition hover:-translate-y-0.5 disabled:translate-y-0 disabled:opacity-50"
        >
          {post ? 'Enregistrer' : 'Publier'}
        </button>
      </div>
    </form>
  )
}

export default function Composer({ open, onClose, post = null, pickOnOpen = false }) {
  return (
    <Modal open={open} onClose={onClose} title={post ? 'Modifier la publication' : 'Créer une publication'}>
      <ComposerForm post={post} pickOnOpen={pickOnOpen} onDone={onClose} />
    </Modal>
  )
}
