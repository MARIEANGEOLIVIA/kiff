import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Clapperboard, Image as ImageIcon, Repeat2 } from 'lucide-react'
import ProfileLink from '../ui/ProfileLink'
import { DEFAULT_AVATAR } from '../../lib/store'

const LABEL = { post: 'Publication', loop: 'Loop', story: 'Story' }

/**
 * Publication, loop ou story partagé dans un message : aperçu (copie faite à l'envoi), au nom de son auteur.
 * Le loop ouvre la page Loops ; la publication et la story, le profil de l'auteur.
 */
export default function SharedCard({ shared }) {
  const [broken, setBroken] = useState(false)
  const { author } = shared
  const media = !broken && (shared.video || shared.image)
  const to = shared.kind === 'loop' ? '/loops' : null

  const preview = media ? (
    shared.video ? (
      <video src={shared.video} muted playsInline preload="metadata" onError={() => setBroken(true)} className="max-h-72 w-full bg-black object-cover" />
    ) : (
      <img src={shared.image} alt="" loading="lazy" onError={() => setBroken(true)} className="max-h-72 w-full object-cover" />
    )
  ) : (shared.video || shared.image) ? (
    <span className="flex items-center gap-1.5 px-3 py-6 text-xs text-muted">
      {shared.kind === 'story' ? 'Story expirée' : 'Contenu supprimé'}
    </span>
  ) : null

  return (
    <div className="w-64 max-w-full overflow-hidden rounded-xl border border-line bg-surface text-fg">
      <div className="flex items-center gap-2 px-3 py-2">
        <img src={author.photo || DEFAULT_AVATAR} alt="" className="h-7 w-7 rounded-full object-cover" />
        <div className="min-w-0 flex-1 leading-tight">
          <ProfileLink person={author} className="block truncate text-sm font-semibold hover:underline">{author.name}</ProfileLink>
          <span className="flex items-center gap-1 text-[11px] text-muted">
            {shared.kind === 'loop' ? <Clapperboard size={12} /> : shared.kind === 'story' ? <ImageIcon size={12} /> : <Repeat2 size={12} />}
            {LABEL[shared.kind]} partagé{shared.kind === 'post' || shared.kind === 'story' ? 'e' : ''}
          </span>
        </div>
      </div>
      {preview && (to ? <Link to={to} aria-label="Voir dans Loops" className="block">{preview}</Link> : preview)}
      {shared.text && <p className="line-clamp-3 whitespace-pre-wrap break-words px-3 py-2 text-sm">{shared.text}</p>}
    </div>
  )
}
