import { useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { AnimatePresence } from 'motion/react'
import {
  Briefcase, Cake, Check, Clapperboard, Flag, GraduationCap, Heart, Home as HomeIcon, Languages, Link2, Lock, MapPin, MessageCircle,
  MoreHorizontal, User, UserMinus, UserPlus, X,
} from 'lucide-react'
import { PageLoader } from '../components/ui/KiffLoader'
import { Empty, Tabs } from '../components/app/PageHeader'
import Avatar from '../components/ui/Avatar'
import Lightbox from '../components/ui/Lightbox'
import Menu from '../components/ui/Menu'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import PostCard from '../components/feed/PostCard'
import {
  acceptRequest, cancelRequest, declineRequest, loadMember, removeFriend, sendRequest, useDemo,
} from '../lib/store'
import { formatCount } from '../lib/format'
import { useReport } from '../lib/reportContext'
import { toast, useNow } from '../lib/toast'

const birthFmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })

function AboutRow({ icon: Icon, children }) {
  return (
    <li className="flex items-start gap-3 text-sm">
      <Icon size={18} className="mt-0.5 shrink-0 text-muted" aria-hidden="true" />
      <span className="min-w-0 flex-1 break-words text-fg">{children}</span>
    </li>
  )
}

const btn = 'flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition'

/** Profil public d'un autre membre : seules les informations qu'il autorise sont renvoyées par l'API. */
export default function MemberProfile() {
  const { handle } = useParams()
  // Nouvelle adresse = nouvel état (chargement, onglet) : la page est remontée.
  return <MemberProfileView key={handle} handle={handle} />
}

function MemberProfileView({ handle }) {
  const now = useNow()
  const { reportContent } = useReport()
  const member = useDemo((s) => s.member)
  const myHandle = useDemo((s) => s.profile.handle)
  const friends = useDemo((s) => s.friends)
  const requests = useDemo((s) => s.requests)
  const sent = useDemo((s) => s.sentRequests)
  const [status, setStatus] = useState('loading') // loading | ready | missing
  const [tab, setTab] = useState('posts')
  const [viewer, setViewer] = useState(null)
  const [confirmRemove, setConfirmRemove] = useState(false)

  const clean = (handle ?? '').replace(/^@/, '').toLowerCase()

  useEffect(() => {
    let alive = true
    loadMember(clean)
      .then(() => alive && setStatus('ready'))
      .catch(() => alive && setStatus('missing'))
    return () => {
      alive = false
    }
  }, [clean])

  const p = member?.profile
  useEffect(() => {
    if (p) document.title = `${p.name} · Kiff`
  }, [p])

  if (myHandle && clean === myHandle) return <Navigate to="/profil" replace />
  if (status === 'missing') {
    return (
      <Empty title="Profil introuvable" text="Ce membre n’existe pas, ou son profil ne vous est pas accessible.">
        <Link to="/amis" className="mt-5 inline-block rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary">Retrouver des amis</Link>
      </Empty>
    )
  }
  if (status === 'loading' || !p || p.handle !== clean) return <PageLoader />

  const key = p.id
  // Lien d'amitié : l'état local (après une action) prime sur celui du chargement.
  const relation = friends.includes(key)
    ? 'friend'
    : sent.includes(key)
      ? 'request-sent'
      : requests.some((r) => r.from === key)
        ? 'request-received'
        : p.relation === 'friend' || p.relation === 'request-sent' || p.relation === 'request-received'
          ? 'none'
          : p.relation
  const isFriend = relation === 'friend'
  // Les champs réservés aux amis changent avec l'amitié : on recharge le profil.
  const refresh = () => loadMember(clean).catch(() => {})

  const photos = member.posts.flatMap((post) => post.photos)
  const showPhotos = (srcs, start = 0) => setViewer({ items: srcs.map((src, i) => ({ key: `${i}-${src}`, src, author: key })), start })

  const about = [
    (p.jobTitle || p.work) && (
      <AboutRow key="work" icon={Briefcase}>
        {p.jobTitle}
        {p.jobTitle && p.work && ' chez '}
        {p.work && <strong>{p.work}</strong>}
      </AboutRow>
    ),
    p.school && (
      <AboutRow key="school" icon={GraduationCap}>
        A étudié à <strong>{p.school}</strong>
      </AboutRow>
    ),
    (p.city || p.country) && (
      <AboutRow key="city" icon={MapPin}>
        Habite à <strong>{[p.city, p.country].filter(Boolean).join(', ')}</strong>
      </AboutRow>
    ),
    p.hometown && (
      <AboutRow key="hometown" icon={HomeIcon}>
        Originaire de <strong>{p.hometown}</strong>
      </AboutRow>
    ),
    p.birthDate && (
      <AboutRow key="birth" icon={Cake}>
        Né·e le {birthFmt.format(new Date(`${p.birthDate}T12:00:00`))}
      </AboutRow>
    ),
    p.gender && (
      <AboutRow key="gender" icon={User}>
        {p.gender}
      </AboutRow>
    ),
    p.relationship && (
      <AboutRow key="rel" icon={Heart}>
        {p.relationship}
      </AboutRow>
    ),
    p.languages?.length > 0 && (
      <AboutRow key="lang" icon={Languages}>
        Parle {p.languages.join(', ')}
      </AboutRow>
    ),
    p.website && (
      <AboutRow key="web" icon={Link2}>
        <a href={p.website} target="_blank" rel="noopener noreferrer nofollow" className="font-medium text-primary hover:underline">
          {p.website.replace(/^https?:\/\//, '').replace(/\/$/, '')}
        </a>
      </AboutRow>
    ),
  ].filter(Boolean)
  // Des champs absents de la réponse = masqués par les réglages de confidentialité du membre.
  const hasHidden = ['hometown', 'birthDate', 'gender', 'relationship'].some((f) => p[f] === undefined)

  const actions = {
    friend: (
      <Link to={`/messages/${key}`} className={`${btn} bg-primary text-on-primary hover:-translate-y-0.5`}>
        <MessageCircle size={16} /> Message
      </Link>
    ),
    'request-sent': (
      <button type="button" onClick={() => { cancelRequest(key); toast('Demande annulée') }} className={`${btn} bg-surface-strong text-fg`}>
        <X size={16} /> Annuler la demande
      </button>
    ),
    'request-received': (
      <>
        <button
          type="button"
          onClick={async () => { await acceptRequest(key); toast(`Vous êtes maintenant ami·e avec ${p.first}`); refresh() }}
          className={`${btn} bg-primary text-on-primary`}
        >
          <Check size={16} /> Accepter
        </button>
        <button type="button" onClick={() => { declineRequest(key); toast('Demande refusée') }} className={`${btn} bg-surface-strong text-fg`}>
          Refuser
        </button>
      </>
    ),
    none: (
      <button type="button" onClick={() => { sendRequest(key); toast('Demande envoyée') }} className={`${btn} bg-primary text-on-primary hover:-translate-y-0.5`}>
        <UserPlus size={16} /> Ajouter
      </button>
    ),
  }[relation]

  const menuItems = [
    isFriend && { label: 'Retirer de mes amis', icon: UserMinus, danger: true, onSelect: () => setConfirmRemove(true) },
    { label: `Signaler @${p.handle}`, icon: Flag, danger: true, onSelect: () => reportContent({ type: 'USER', id: p.handle, handle: p.handle, label: `le compte @${p.handle}` }) },
  ].filter(Boolean)

  return (
    <div className="space-y-5">
      <AnimatePresence>
        {viewer && <Lightbox items={viewer.items} start={viewer.start} onClose={() => setViewer(null)} />}
      </AnimatePresence>

      <section className="overflow-hidden rounded-[1.5rem] border border-line bg-surface">
        <div className="relative h-40 sm:h-52">
          {p.cover ? (
            <button type="button" onClick={() => showPhotos([p.cover])} aria-label="Voir la photo de couverture" className="absolute inset-0 cursor-zoom-in">
              <img src={p.cover} alt="" className="h-full w-full object-cover" />
            </button>
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-grad-from via-grad-via to-grad-to" />
          )}
        </div>
        <div className="px-5 pb-5">
          <div className="-mt-14 flex flex-wrap items-end gap-3">
            {p.photo ? (
              <button type="button" onClick={() => showPhotos([p.photo])} aria-label="Voir la photo de profil" className="block cursor-zoom-in rounded-full">
                <Avatar person={{ ...p, photo: p.photo }} size="h-28 w-28" className="rounded-full ring-4 ring-bg" />
              </button>
            ) : (
              <Avatar person={{ ...p, photo: '/images/avatar-default.svg' }} size="h-28 w-28" className="rounded-full ring-4 ring-bg" />
            )}
            <div className="ml-auto flex flex-wrap items-center gap-2">
              {actions}
              {isFriend && <span className="flex items-center gap-1.5 px-2 text-sm font-medium text-muted"><Check size={15} /> Ami·e</span>}
              <Menu label={`Options du profil de ${p.first}`} icon={MoreHorizontal} items={menuItems} />
            </div>
          </div>
          <h1 className="mt-3 font-display text-2xl font-bold text-fg">
            {p.name} {p.pronouns && <span className="text-base font-normal text-muted">({p.pronouns})</span>}
          </h1>
          <p className="text-sm text-muted">@{p.handle}</p>
          {p.bio && <p className="mt-3 whitespace-pre-line text-[15px] text-fg">{p.bio}</p>}
          <div className="mt-4 flex gap-6 text-sm">
            <button type="button" onClick={() => setTab('posts')} className="hover:underline"><strong className="text-fg">{member.posts.length}</strong> <span className="text-muted">publications</span></button>
            <button type="button" onClick={() => setTab('loops')} className="hover:underline"><strong className="text-fg">{member.loops.length}</strong> <span className="text-muted">loops</span></button>
            <button type="button" onClick={() => setTab('photos')} className="hover:underline"><strong className="text-fg">{photos.length}</strong> <span className="text-muted">photos</span></button>
          </div>
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,280px)_minmax(0,1fr)]">
        <aside className="h-fit space-y-4 rounded-[1.5rem] border border-line bg-surface p-5">
          <h2 className="font-semibold text-fg">À propos</h2>
          {about.length ? <ul className="space-y-3">{about}</ul> : <p className="text-sm text-muted">Aucune information partagée.</p>}
          {hasHidden && (
            <p className="flex items-start gap-2 text-xs text-muted">
              <Lock size={13} className="mt-0.5 shrink-0" />
              {isFriend ? `Certaines informations sont privées.` : `${p.first} réserve certaines informations à ses amis.`}
            </p>
          )}
          {p.interests?.length > 0 && (
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Centres d’intérêt</h3>
              <ul className="flex flex-wrap gap-1.5">
                {p.interests.map((t) => (
                  <li key={t} className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">{t}</li>
                ))}
              </ul>
            </div>
          )}
        </aside>

        <div className="min-w-0">
          <Tabs
            label="Contenu du profil"
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'posts', label: 'Publications', count: member.posts.length },
              { id: 'loops', label: 'Loops', count: member.loops.length },
              { id: 'photos', label: 'Photos', count: photos.length },
            ]}
          />
          {tab === 'posts' &&
            (member.posts.length ? (
              <div className="space-y-5">
                <AnimatePresence mode="popLayout">
                  {member.posts.map((post, i) => <PostCard key={post.id} post={post} now={now} index={i} />)}
                </AnimatePresence>
              </div>
            ) : (
              <Empty title="Aucune publication" text={`${p.first} n’a encore rien publié.`} />
            ))}
          {tab === 'loops' &&
            (member.loops.length ? (
              <ul className="grid grid-cols-3 gap-1.5">
                {member.loops.map((l) => (
                  <li key={l.id} className="relative aspect-[9/16] overflow-hidden rounded-xl bg-black">
                    <Link to={`/loops?loop=${l.id}`} aria-label={`Voir le loop : ${l.caption || 'sans légende'}`} className="absolute inset-0">
                      {l.kind === 'video' ? (
                        <video src={l.src} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                      ) : (
                        <img src={l.src} alt="" loading="lazy" className="h-full w-full object-cover" />
                      )}
                      <span className="absolute bottom-1.5 left-2 flex items-center gap-1 text-xs font-semibold text-white drop-shadow">
                        <Clapperboard size={12} /> {formatCount(l.views)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty title="Aucun loop" text={`${p.first} n’a pas encore publié de loop.`} />
            ))}
          {tab === 'photos' &&
            (photos.length ? (
              <ul className="grid grid-cols-3 gap-1.5">
                {photos.map((src, i) => (
                  <li key={`${i}-${src.slice(-20)}`} className="relative aspect-square overflow-hidden rounded-xl">
                    <button type="button" onClick={() => showPhotos(photos, i)} aria-label={`Voir la photo ${i + 1} en grand`} className="absolute inset-0 cursor-zoom-in">
                      <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty title="Aucune photo" text={`${p.first} n’a pas encore partagé de photo.`} />
            ))}
        </div>
      </div>

      <ConfirmDialog
        open={confirmRemove}
        onClose={() => setConfirmRemove(false)}
        title={`Retirer ${p.first} de vos amis ?`}
        description="Vous ne verrez plus les informations réservées à ses amis."
        onConfirm={async () => {
          await removeFriend(key)
          toast('Ami retiré')
          refresh()
        }}
      />
    </div>
  )
}
