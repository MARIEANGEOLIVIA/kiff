import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AnimatePresence } from 'motion/react'
import { ImagePlus } from 'lucide-react'
import Avatar from '../components/ui/Avatar'
import Composer from '../components/feed/Composer'
import PostCard from '../components/feed/PostCard'
import Stories from '../components/feed/Stories'
import LiveStrip from '../components/live/LiveStrip'
import { Empty, Tabs } from '../components/app/PageHeader'
import { ME_KEY, person, useDemo } from '../lib/store'
import { useNow } from '../lib/toast'

/*
 * Fil d'actualité : publications, commentaires, réactions et stories viennent de l'API (lib/store.js).
 * ?vue=mes-publications | enregistres filtre le fil.
 */

const VIEWS = { fil: 'feed', 'mes-publications': 'mine', enregistres: 'saved' }

const EMPTY = {
  feed: ['Le fil est vide', 'Publiez quelque chose pour lancer la conversation.'],
  mine: ['Aucune publication', 'Vos publications apparaîtront ici. Partagez votre premier moment !'],
  saved: ['Rien d’enregistré', 'Touchez l’icône signet d’une publication pour la retrouver ici.'],
}

export default function Home() {
  const [params, setParams] = useSearchParams()
  const tab = VIEWS[params.get('vue')] ?? 'feed'
  const now = useNow()
  const me = person(ME_KEY)
  const posts = useDemo((s) => s.posts)
  const [composer, setComposer] = useState(null) // null | { pick: boolean }
  // Publication ouverte depuis une notification (/home?post=…) : mise en avant et amenée à l'écran.
  const focusId = params.get('post')
  const focusComments = params.get('commentaires') === '1'

  const myPosts = posts.filter((p) => p.author === ME_KEY)
  const savedPosts = posts.filter((p) => p.saved)
  const visible = tab === 'mine' ? myPosts : tab === 'saved' ? savedPosts : posts

  const changeTab = (id) => {
    const key = Object.keys(VIEWS).find((k) => VIEWS[k] === id)
    setParams(key === 'fil' ? {} : { vue: key })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  useEffect(() => {
    document.title = 'Fil · Kiff'
  }, [])

  useEffect(() => {
    if (!focusId) return undefined
    // Laisse le temps à la carte d'apparaître (animation d'entrée) avant de défiler.
    const t = setTimeout(() => document.getElementById(`post-${focusId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 250)
    return () => clearTimeout(t)
  }, [focusId, posts.length])

  return (
    <div className="space-y-5">
      <Tabs
        label="Filtrer le fil"
        value={tab}
        onChange={changeTab}
        tabs={[
          { id: 'feed', label: 'Fil' },
          { id: 'mine', label: 'Mes publications', count: myPosts.length },
          { id: 'saved', label: 'Enregistrés', count: savedPosts.length },
        ]}
      />

      {tab === 'feed' && <LiveStrip />}

      {tab === 'feed' && <Stories now={now} />}

      {tab !== 'saved' && (
        <div className="flex items-center gap-3 rounded-[1.5rem] border border-line bg-surface p-4">
          <Avatar person={me} size="h-11 w-11" />
          <button
            type="button"
            onClick={() => setComposer({ pick: false })}
            className="flex-1 rounded-xl bg-surface-strong px-4 py-3 text-left text-sm text-muted transition hover:text-fg"
          >
            Quoi de neuf, {me.first} ?
          </button>
          <button
            type="button"
            onClick={() => setComposer({ pick: true })}
            aria-label="Publier une photo"
            className="grid h-11 w-11 place-items-center rounded-xl text-primary transition hover:bg-surface-strong"
          >
            <ImagePlus size={20} />
          </button>
          <button
            type="button"
            onClick={() => setComposer({ pick: false })}
            className="hidden rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary sm:block"
          >
            Publier
          </button>
        </div>
      )}

      <AnimatePresence mode="popLayout" initial={false}>
        {visible.map((post, i) => (
          <PostCard
            key={post.id}
            post={post}
            now={now}
            index={i}
            highlight={post.id === focusId}
            openComments={post.id === focusId && focusComments}
          />
        ))}
      </AnimatePresence>

      {visible.length === 0 && (
        <Empty title={EMPTY[tab][0]} text={EMPTY[tab][1]}>
          {tab !== 'saved' && (
            <button type="button" onClick={() => setComposer({ pick: false })} className="mt-5 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary">
              Créer une publication
            </button>
          )}
        </Empty>
      )}

      <Composer open={composer !== null} onClose={() => setComposer(null)} pickOnOpen={composer?.pick ?? false} />
    </div>
  )
}
