import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import {
  Briefcase, Cake, Camera, CheckCircle2, Circle, GraduationCap, Heart, Home as HomeIcon, ImagePlus, Languages, Link2, MapPin, Pencil,
  Sparkles, User,
} from 'lucide-react'
import KiffLoader from '../components/ui/KiffLoader'
import { Empty, Tabs } from '../components/app/PageHeader'
import Avatar from '../components/ui/Avatar'
import Lightbox from '../components/ui/Lightbox'
import PostCard from '../components/feed/PostCard'
import ProfileEditor from '../components/profile/ProfileEditor'
import { ME_KEY, person, profileChecklist, updateProfile, useDemo } from '../lib/store'
import { VISIBILITY } from '../lib/profileOptions'
import { compressImage, ACCEPTED_IMAGES } from '../lib/images'
import { toast, useNow } from '../lib/toast'

const birthFmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
const visOf = (id) => VISIBILITY.find((v) => v.id === id) ?? VISIBILITY[0]

/** Bouton d'import d'image (photo de profil ou couverture). */
function useImagePicker(onPicked, maxSide) {
  const input = useRef(null)
  const [busy, setBusy] = useState(false)
  const element = (
    <input
      ref={input}
      type="file"
      accept={ACCEPTED_IMAGES}
      hidden
      onChange={async (e) => {
        const file = e.target.files?.[0]
        e.target.value = ''
        if (!file) return
        setBusy(true)
        try {
          await onPicked(await compressImage(file, maxSide))
        } catch (err) {
          toast(err.message, { tone: 'error' })
        } finally {
          setBusy(false)
        }
      }}
    />
  )
  return { open: () => input.current?.click(), busy, element }
}

function AboutRow({ icon: Icon, children, visibility }) {
  const vis = visibility ? visOf(visibility) : null
  return (
    <li className="flex items-start gap-3 text-sm">
      <Icon size={18} className="mt-0.5 shrink-0 text-muted" aria-hidden="true" />
      <span className="min-w-0 flex-1 break-words text-fg">{children}</span>
      {vis && (
        <span title={`Visible par : ${vis.label}`} className="shrink-0 text-muted">
          <vis.icon size={14} aria-label={`Visible par : ${vis.label}`} />
        </span>
      )}
    </li>
  )
}

export default function Profile() {
  const now = useNow()
  const profile = useDemo((s) => s.profile)
  const posts = useDemo((s) => s.posts)
  const album = useDemo((s) => s.album)
  const friends = useDemo((s) => s.friends)
  const me = person(ME_KEY)
  const [editing, setEditing] = useState(false)
  // Photo affichée en grand (couverture, photo de profil ou onglet Photos).
  const [viewer, setViewer] = useState(null)
  const showPhotos = (srcs, start = 0) => setViewer({ items: srcs.map((src, i) => ({ key: `${i}-${src}`, src, author: ME_KEY })), start })
  const [tab, setTab] = useState('posts')

  const save = async (patch, msg) => {
    try {
      await updateProfile(patch)
      toast(msg)
    } catch (err) {
      toast(err.message, { tone: 'error' })
    }
  }
  const avatarPicker = useImagePicker((src) => save({ photo: src }, 'Photo de profil mise à jour'), 512)
  const coverPicker = useImagePicker((src) => save({ cover: src }, 'Couverture mise à jour'), 1600)

  useEffect(() => {
    document.title = `${me.name} · Kiff`
  }, [me.name])

  const checklist = profileChecklist(profile)
  const done = checklist.filter((c) => c.done).length
  const percent = Math.round((done / checklist.length) * 100)
  const myPosts = posts.filter((p) => p.author === ME_KEY)
  const photos = [...album.map((a) => a.src), ...myPosts.flatMap((p) => p.photos)]

  const fixItem = (id) => {
    if (id === 'photo') return avatarPicker.open()
    if (id === 'cover') return coverPicker.open()
    setEditing(true)
  }

  const about = [
    (profile.jobTitle || profile.work) && (
      <AboutRow key="work" icon={Briefcase}>
        {profile.jobTitle}
        {profile.jobTitle && profile.work && ' chez '}
        {profile.work && <strong>{profile.work}</strong>}
      </AboutRow>
    ),
    profile.school && (
      <AboutRow key="school" icon={GraduationCap}>
        A étudié à <strong>{profile.school}</strong>
      </AboutRow>
    ),
    (profile.city || profile.country) && (
      <AboutRow key="city" icon={MapPin}>
        Habite à <strong>{[profile.city, profile.country].filter(Boolean).join(', ')}</strong>
      </AboutRow>
    ),
    profile.hometown && (
      <AboutRow key="hometown" icon={HomeIcon} visibility={profile.visibility.hometown}>
        Originaire de <strong>{profile.hometown}</strong>
      </AboutRow>
    ),
    profile.birthDate && (
      <AboutRow key="birth" icon={Cake} visibility={profile.visibility.birthDate}>
        Né·e le {birthFmt.format(new Date(`${profile.birthDate}T12:00:00`))}
      </AboutRow>
    ),
    (profile.gender || profile.pronouns) && (
      <AboutRow key="gender" icon={User} visibility={profile.visibility.gender}>
        {[profile.gender, profile.pronouns && `(${profile.pronouns})`].filter(Boolean).join(' ')}
      </AboutRow>
    ),
    profile.relationship && (
      <AboutRow key="rel" icon={Heart} visibility={profile.visibility.relationship}>
        {profile.relationship}
      </AboutRow>
    ),
    profile.languages.length > 0 && (
      <AboutRow key="lang" icon={Languages}>
        Parle {profile.languages.join(', ')}
      </AboutRow>
    ),
    profile.website && (
      <AboutRow key="web" icon={Link2}>
        <a href={profile.website} target="_blank" rel="noopener noreferrer nofollow" className="font-medium text-primary hover:underline">
          {profile.website.replace(/^https?:\/\//, '').replace(/\/$/, '')}
        </a>
      </AboutRow>
    ),
  ].filter(Boolean)

  return (
    <div className="space-y-5">
      {avatarPicker.element}
      {coverPicker.element}
      <AnimatePresence>
        {viewer && <Lightbox items={viewer.items} start={viewer.start} onClose={() => setViewer(null)} />}
      </AnimatePresence>

      {/* En-tête du profil */}
      <section className="overflow-hidden rounded-[1.5rem] border border-line bg-surface">
        <div className="group relative h-40 sm:h-52">
          {profile.cover ? (
            <button type="button" onClick={() => showPhotos([profile.cover])} aria-label="Voir la photo de couverture" className="absolute inset-0 cursor-zoom-in">
              <img src={profile.cover} alt="" className="h-full w-full object-cover" />
            </button>
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-grad-from via-grad-via to-grad-to" />
          )}
          <button
            type="button"
            onClick={coverPicker.open}
            className="absolute bottom-3 right-3 flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1.5 text-xs font-medium text-white backdrop-blur transition hover:bg-black/75"
          >
            {coverPicker.busy ? <KiffLoader size={14} /> : <ImagePlus size={14} />} Changer la couverture
          </button>
        </div>
        <div className="px-5 pb-5">
          <div className="-mt-14 flex flex-wrap items-end gap-3">
            <div className="relative">
              {profile.photo ? (
                <button type="button" onClick={() => showPhotos([profile.photo])} aria-label="Voir la photo de profil" className="block cursor-zoom-in rounded-full">
                  <Avatar person={me} size="h-28 w-28" className="rounded-full ring-4 ring-bg" />
                </button>
              ) : (
                <Avatar person={me} size="h-28 w-28" className="rounded-full ring-4 ring-bg" />
              )}
              <button
                type="button"
                onClick={avatarPicker.open}
                aria-label="Changer la photo de profil"
                className="absolute bottom-1 right-1 grid h-9 w-9 place-items-center rounded-full border-2 border-bg bg-primary text-on-primary transition hover:scale-105"
              >
                {avatarPicker.busy ? <KiffLoader size={16} /> : <Camera size={16} />}
              </button>
            </div>
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="ml-auto flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary transition hover:-translate-y-0.5"
            >
              <Pencil size={16} /> Modifier le profil
            </button>
          </div>
          <h1 className="mt-3 font-display text-2xl font-bold text-fg">
            {me.name} {profile.pronouns && <span className="text-base font-normal text-muted">({profile.pronouns})</span>}
          </h1>
          <p className="text-sm text-muted">@{profile.handle}</p>
          {profile.bio ? (
            <p className="mt-3 whitespace-pre-line text-[15px] text-fg">{profile.bio}</p>
          ) : (
            <button type="button" onClick={() => setEditing(true)} className="mt-3 text-sm font-medium text-primary hover:underline">
              + Ajouter une bio
            </button>
          )}
          <div className="mt-4 flex gap-6 text-sm">
            <Link to="/amis" className="hover:underline"><strong className="text-fg">{friends.length}</strong> <span className="text-muted">amis</span></Link>
            <button type="button" onClick={() => setTab('posts')} className="hover:underline"><strong className="text-fg">{myPosts.length}</strong> <span className="text-muted">publications</span></button>
            <button type="button" onClick={() => setTab('photos')} className="hover:underline"><strong className="text-fg">{photos.length}</strong> <span className="text-muted">photos</span></button>
          </div>
        </div>
      </section>

      {/* Complétion du profil */}
      <AnimatePresence>
        {percent < 100 && (
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, height: 0 }}
            className="rounded-[1.5rem] border border-primary/30 bg-primary/10 p-5"
          >
            <div className="flex items-center gap-3">
              <Sparkles size={20} className="text-primary" />
              <h2 className="flex-1 font-semibold text-fg">Complétez votre profil</h2>
              <span className="text-sm font-bold text-primary">{percent} %</span>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface-strong" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="Profil complété">
              <motion.div className="h-full rounded-full bg-primary" initial={false} animate={{ width: `${percent}%` }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} />
            </div>
            <ul className="mt-4 grid gap-2 sm:grid-cols-2">
              {checklist.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    disabled={c.done}
                    onClick={() => fixItem(c.id)}
                    className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm transition ${
                      c.done ? 'text-muted line-through' : 'bg-bg font-medium text-fg hover:ring-2 hover:ring-primary/40'
                    }`}
                  >
                    {c.done ? <CheckCircle2 size={17} className="text-primary" /> : <Circle size={17} className="text-muted" />}
                    {c.label}
                  </button>
                </li>
              ))}
            </ul>
          </motion.section>
        )}
      </AnimatePresence>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,280px)_minmax(0,1fr)]">
        {/* À propos */}
        <aside className="h-fit space-y-4 rounded-[1.5rem] border border-line bg-surface p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-fg">À propos</h2>
            <button type="button" onClick={() => setEditing(true)} aria-label="Modifier les informations" className="grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-surface-strong hover:text-fg">
              <Pencil size={15} />
            </button>
          </div>
          {about.length ? <ul className="space-y-3">{about}</ul> : <p className="text-sm text-muted">Aucune information pour l’instant.</p>}
          {profile.interests.length > 0 && (
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Centres d’intérêt</h3>
              <ul className="flex flex-wrap gap-1.5">
                {profile.interests.map((t) => (
                  <li key={t} className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">{t}</li>
                ))}
              </ul>
            </div>
          )}
        </aside>

        {/* Contenu */}
        <div className="min-w-0">
          <Tabs
            label="Contenu du profil"
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'posts', label: 'Publications', count: myPosts.length },
              { id: 'photos', label: 'Photos', count: photos.length },
              { id: 'friends', label: 'Amis', count: friends.length },
            ]}
          />
          {tab === 'posts' &&
            (myPosts.length ? (
              <div className="space-y-5">
                <AnimatePresence mode="popLayout">
                  {myPosts.map((p, i) => <PostCard key={p.id} post={p} now={now} index={i} />)}
                </AnimatePresence>
              </div>
            ) : (
              <Empty title="Aucune publication" text="Partagez votre premier moment depuis le fil.">
                <Link to="/home" className="mt-5 inline-block rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary">Aller au fil</Link>
              </Empty>
            ))}
          {tab === 'photos' &&
            (photos.length ? (
              <ul className="grid grid-cols-3 gap-1.5">
                {photos.slice(0, 12).map((src, i) => (
                  <li key={`${i}-${src.slice(-20)}`} className="relative aspect-square overflow-hidden rounded-xl">
                    <button type="button" onClick={() => showPhotos(photos.slice(0, 12), i)} aria-label={`Voir la photo ${i + 1} en grand`} className="absolute inset-0 cursor-zoom-in">
                      <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" />
                    </button>
                  </li>
                ))}
                <li className="col-span-3 mt-2 text-center">
                  <Link to="/photos" className="text-sm font-medium text-primary hover:underline">Voir toutes les photos</Link>
                </li>
              </ul>
            ) : (
              <Empty title="Aucune photo" text="Ajoutez des photos depuis la page Photos." />
            ))}
          {tab === 'friends' &&
            (friends.length ? (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {friends.map((k) => {
                  const p = person(k)
                  return (
                    <li key={k} className="flex flex-col items-center rounded-2xl border border-line bg-surface p-4 text-center">
                      <Avatar person={p} size="h-16 w-16" />
                      <p className="mt-2 w-full truncate text-sm font-semibold text-fg">{p.name}</p>
                      <p className="w-full truncate text-xs text-muted">{p.city}</p>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <Empty title="Pas encore d’amis" text="Retrouvez vos proches depuis la page Amis." />
            ))}
        </div>
      </div>

      <ProfileEditor open={editing} onClose={() => setEditing(false)} profile={profile} />
    </div>
  )
}
