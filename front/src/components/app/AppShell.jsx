import { Suspense, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { motion } from 'motion/react'
import {
  CalendarDays, Clapperboard, Compass, Flag, Home as HomeIcon, LogOut, MapPin, MessageCircle, MoreHorizontal, RefreshCw, Search,
  Settings, SquarePen, UserCircle, UserPlus, Users,
} from 'lucide-react'
import { PageLoader } from '../ui/KiffLoader'
import CallProvider from '../calls/CallProvider'
import LiveProvider from '../live/LiveProvider'
import { refreshUnread, resetMessages, useMessages } from '../../lib/messages'
import { resetGroups } from '../../lib/groups'
import { refreshBusinessUnread, useBusinessUnread, watchBusinessUnread } from '../../lib/businesses'
import { startRealtime, stopRealtime } from '../../lib/realtime'
import { startNotifications, stopNotifications } from '../../lib/notifications'
import { logout as apiLogout } from '../../lib/auth'
import { getAccessToken, refreshSession } from '../../lib/session'
import { Logo } from '../landing/Header'
import Avatar from '../ui/Avatar'
import Menu from '../ui/Menu'
import NotificationsMenu from './NotificationsMenu'
import ThemeToggle from '../ui/ThemeToggle'
import Toaster from '../ui/Toaster'
import { useReport } from '../../lib/reportContext'
import { ME_KEY, cancelRequest, loadAll, person, profileChecklist, sendRequest, suggestionsFrom, useDemo } from '../../lib/store'
import { toast } from '../../lib/toast'

/*
 * Cadre commun des pages connectées : en-tête, navigation (gauche / barre mobile),
 * colonne de droite (suggestions d'amis, prochain événement).
 * Données servies par l’API (lib/store.js). Sans session valide, retour à la page de connexion.
 */

const NAV = [
  { to: '/home', label: 'Fil', icon: HomeIcon },
  { to: '/amis', label: 'Amis', icon: Users },
  { to: '/messages', label: 'Messages', icon: MessageCircle },
  { to: '/loops', label: 'Loops', icon: Clapperboard },
  { to: '/decouvrir', label: 'Découvrir', icon: Compass },
]

const dayFmt = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

function ProfileCard() {
  const me = person(ME_KEY)
  const profile = useDemo((s) => s.profile)
  const friends = useDemo((s) => s.friends.length)
  const posts = useDemo((s) => s.posts)
  const albumCount = useDemo((s) => s.album.length)
  const mine = posts.filter((p) => p.author === ME_KEY)
  const photoCount = albumCount + mine.reduce((n, p) => n + p.photos.length, 0)
  const checklist = profileChecklist(profile)
  const percent = Math.round((checklist.filter((c) => c.done).length / checklist.length) * 100)

  return (
    <div className="overflow-hidden rounded-[1.5rem] border border-line bg-surface text-center">
      <Link to="/profil" aria-label="Voir mon profil" className="relative block h-16">
        {profile.cover ? (
          <img src={profile.cover} alt="" className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <span className="absolute inset-0 bg-gradient-to-br from-grad-from via-grad-via to-grad-to" />
        )}
      </Link>
      <div className="relative -mt-8 px-4 pb-4">
        <Link to="/profil" className="group inline-block">
          <Avatar person={me} size="h-16 w-16" className="rounded-full ring-4 ring-bg" />
          <p className="mt-1 font-semibold group-hover:underline">{me.name}</p>
        </Link>
        <p className="text-xs text-muted">@{me.handle}</p>
        {percent < 100 && (
          <Link to="/profil" className="mt-3 block rounded-xl bg-primary/10 px-3 py-2 text-left text-xs transition hover:bg-primary/15">
            <span className="flex justify-between font-medium text-fg">
              Profil complété <span className="text-primary">{percent} %</span>
            </span>
            <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-surface-strong">
              <span className="block h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
            </span>
          </Link>
        )}
        <div className="mt-3 grid grid-cols-3 text-xs">
          {[
            [friends, 'Amis', '/amis'],
            [mine.length, 'Posts', '/home?vue=mes-publications'],
            [photoCount, 'Photos', '/photos'],
          ].map(([n, l, to]) => (
            <Link key={l} to={to} className="rounded-lg py-1 transition hover:bg-surface-strong">
              <p className="font-bold text-fg">{n}</p>
              <p className="text-muted">{l}</p>
            </Link>
          ))}
        </div>
      </div>
    </div>
  )
}

function FriendSuggestion({ personKey }) {
  const { reportContent } = useReport()
  const sent = useDemo((s) => s.sentRequests.includes(personKey))
  const p = person(personKey)
  return (
    <li className="flex items-center gap-3">
      <Avatar person={p} size="h-10 w-10" />
      <div className="min-w-0 flex-1 leading-tight">
        <p className="truncate text-sm font-semibold text-fg">{p.name}</p>
        <p className="truncate text-xs text-muted">{p.city}, {p.country}</p>
      </div>
      <motion.button
        type="button"
        whileTap={{ scale: 0.92 }}
        onClick={() => {
          if (sent) {
            cancelRequest(personKey)
            toast('Demande annulée')
          } else {
            sendRequest(personKey)
            toast(`Demande envoyée à ${p.first}`)
          }
        }}
        aria-pressed={sent}
        aria-label={sent ? `Annuler la demande à ${p.first}` : `Ajouter ${p.first} en ami`}
        className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold transition ${sent ? 'border border-line text-fg' : 'bg-primary text-on-primary'}`}
      >
        {sent ? 'Envoyée' : <><UserPlus size={13} /> Ajouter</>}
      </motion.button>
      <Menu
        label={`Options pour ${p.first}`}
        icon={MoreHorizontal}
        buttonClassName="h-8 w-8"
        items={[
          {
            label: `Signaler @${p.handle}`,
            icon: Flag,
            danger: true,
            onSelect: () => reportContent({ type: 'USER', id: p.handle, handle: p.handle, label: `le compte @${p.handle}` }),
          },
        ]}
      />
    </li>
  )
}

function RightColumn() {
  const friends = useDemo((s) => s.friends)
  const requests = useDemo((s) => s.requests)
  const sent = useDemo((s) => s.sentRequests)
  const events = useDemo((s) => s.events)
  const [now] = useState(() => Date.now())
  const suggestions = suggestionsFrom({ friends, requests, sentRequests: sent }).slice(0, 4)
  const next = events.filter((e) => e.startsAt > now).sort((a, b) => a.startsAt - b.startsAt)[0]

  return (
    <div className="sticky top-20 space-y-4">
      {requests.length > 0 && (
        <Link to="/amis" className="flex items-center gap-3 rounded-[1.5rem] border border-primary/30 bg-primary/10 p-4 text-sm transition hover:bg-primary/15">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-primary text-on-primary">
            <UserPlus size={18} />
          </span>
          <span className="flex-1">
            <strong className="block text-fg">{requests.length} demande{requests.length > 1 ? 's' : ''} d’ami</strong>
            <span className="text-muted">Voir les demandes</span>
          </span>
        </Link>
      )}
      {suggestions.length > 0 && (
        <section className="rounded-[1.5rem] border border-line bg-surface p-4">
          <h2 className="mb-4 font-semibold">Vous les connaissez peut-être</h2>
          <ul className="space-y-3.5">
            {suggestions.map((k) => (
              <FriendSuggestion key={k} personKey={k} />
            ))}
          </ul>
        </section>
      )}
      {next && (
        <Link to="/evenements" className="relative block overflow-hidden rounded-[1.5rem] text-white">
          <img src={next.cover} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 to-black/10" />
          <div className="relative p-4 pt-24">
            <p className="text-xs uppercase tracking-wide opacity-80">Prochain événement</p>
            <p className="font-semibold">{next.title}</p>
            <p className="mt-1 flex items-center gap-1.5 text-xs opacity-90">
              <CalendarDays size={13} /> {dayFmt.format(next.startsAt)}
            </p>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs opacity-90">
              <MapPin size={13} /> {next.place} · {next.going} participant{next.going > 1 ? 's' : ''}
            </p>
          </div>
        </Link>
      )}
    </div>
  )
}

const navClass = ({ isActive }) =>
  `flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
    isActive ? 'bg-primary text-on-primary' : 'text-muted hover:bg-surface-strong hover:text-fg'
  }`

export default function AppShell() {
  const { reportProblem } = useReport()
  const navigate = useNavigate()
  // Abonnement au profil : nom et photo se mettent à jour partout dès qu’ils changent.
  useDemo((s) => s.profile)
  const me = person(ME_KEY)
  const requestCount = useDemo((s) => s.requests.length)
  const unreadMessages = useMessages((s) => s.unread)
  const unreadBusiness = useBusinessUnread()
  const badge = (to) => (to === '/amis' ? requestCount : to === '/messages' ? unreadMessages : to === '/decouvrir' ? unreadBusiness : 0)
  const status = useDemo((s) => s.status)

  // Rechargement de la page : l'access token (en mémoire) est perdu, le cookie httpOnly en redonne un.
  useEffect(() => {
    let alive = true
    // Messages des pages entreprises (Découvrir) : pastille de non-lus tenue à jour en direct.
    const unwatchBusiness = watchBusinessUnread()
    ;(async () => {
      if (!getAccessToken() && !(await refreshSession())) {
        if (alive) navigate('/login', { replace: true })
        return
      }
      if (status === 'idle') await loadAll().catch(() => {})
      if (!alive) return
      // Messages et appels en direct tant que l'utilisateur est dans l'application.
      startRealtime()
      startNotifications()
      refreshUnread().catch(() => {})
      refreshBusinessUnread().catch(() => {})
    })()
    return () => {
      alive = false
      unwatchBusiness()
      stopRealtime()
      stopNotifications()
    }
    // Une seule fois au montage du cadre connecté.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Quitte l'app : fn (déconnexion, déconnexion partout, suppression du compte) puis arrêt du direct et retour à l'accueil.
  // Si fn échoue, on reste connecté.
  const leave = async (fn = apiLogout) => {
    await fn()
    stopRealtime()
    stopNotifications()
    resetMessages()
    resetGroups()
    navigate('/', { replace: true })
  }
  const logout = () => leave()

  if (status !== 'ready') {
    return (
      <div className="grid min-h-svh place-items-center bg-bg text-fg">
        {status === 'error' ? (
          <div className="space-y-4 text-center">
            <p className="text-muted">Impossible de charger vos données.</p>
            <button type="button" onClick={() => loadAll().catch(() => {})} className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 font-semibold text-on-primary">
              <RefreshCw size={16} /> Réessayer
            </button>
          </div>
        ) : (
          <PageLoader />
        )}
      </div>
    )
  }

  return (
    <CallProvider>
    <LiveProvider>
    <div className="min-h-svh bg-bg pb-24 text-fg lg:pb-10">
      <header className="app-bar sticky top-0 z-30 border-b pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-2.5">
          <Link to="/home" aria-label="Kiff, fil d’actualité">
            <Logo />
          </Link>
          <label className="ml-2 hidden flex-1 items-center gap-2 rounded-xl bg-surface px-3 py-2 text-sm text-muted md:flex">
            <Search size={16} aria-hidden="true" />
            <span className="sr-only">Rechercher</span>
            <input type="search" placeholder="Rechercher des personnes, des hashtags…" className="w-full bg-transparent text-fg outline-none placeholder:text-muted/70" />
          </label>
          <div className="ml-auto flex items-center gap-1">
            <ThemeToggle />
            <NotificationsMenu />
            {/* Paramètres ici ; « Signaler un problème » reste dans le menu du profil. */}
            <NavLink
              to="/parametres"
              aria-label="Paramètres"
              title="Paramètres"
              className={({ isActive }) => `grid h-10 w-10 place-items-center rounded-full transition hover:bg-surface ${isActive ? 'text-primary' : 'text-fg'}`}
            >
              <Settings size={20} />
            </NavLink>
            <Menu
              label="Menu du profil"
              trigger={<Avatar person={me} size="h-8 w-8" />}
              buttonClassName="h-10 w-10"
              items={[
                { label: 'Mon profil', icon: UserCircle, onSelect: () => navigate('/profil') },
                { label: 'Mes publications', icon: SquarePen, onSelect: () => navigate('/home?vue=mes-publications') },
                { label: 'Paramètres', icon: Settings, onSelect: () => navigate('/parametres') },
                { label: 'Signaler un problème', icon: Flag, onSelect: reportProblem },
                { label: 'Se déconnecter', icon: LogOut, danger: true, onSelect: logout },
              ]}
            />
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl gap-6 px-4 pt-6 lg:grid-cols-[260px_minmax(0,1fr)_300px]">
        <aside className="hidden lg:block">
          <div className="sticky top-20 space-y-4">
            <ProfileCard />
            <nav aria-label="Navigation de l’application" className="space-y-1 rounded-[1.5rem] border border-line bg-surface p-2">
              {NAV.map(({ to, label, icon: Icon }) => (
                <NavLink key={to} to={to} className={navClass}>
                  <Icon size={18} /> {label}
                  {badge(to) > 0 && (
                    <span className="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-red-500 px-1.5 text-[11px] font-bold text-white">{badge(to)}</span>
                  )}
                </NavLink>
              ))}
            </nav>
            <button
              type="button"
              onClick={reportProblem}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-muted transition hover:bg-surface hover:text-fg"
            >
              <Flag size={18} /> Signaler un problème
            </button>
          </div>
        </aside>

        <main className="min-w-0">
          <Suspense fallback={<PageLoader />}>
            <Outlet context={{ leave }} />
          </Suspense>
        </main>

        <aside className="hidden lg:block">
          <RightColumn />
        </aside>
      </div>

      <nav aria-label="Navigation mobile" className="app-bar fixed inset-x-0 bottom-0 z-30 flex justify-around border-t px-1 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:hidden">
        {NAV.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `relative flex min-w-0 flex-1 flex-col items-center gap-0.5 py-0.5 text-[11px] transition-colors ${isActive ? 'font-bold text-primary' : 'font-medium text-muted/80 hover:text-fg'}`
            }
          >
            {({ isActive }) => (
              <>
                {/* Onglet actif : pastille colorée derrière l'icône (elle glisse d'un onglet à l'autre). */}
                <span className="relative grid h-8 w-14 place-items-center">
                  {isActive && (
                    <motion.span
                      layoutId="mobile-nav-pill"
                      transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                      className="absolute inset-0 rounded-full bg-primary/15"
                    />
                  )}
                  <Icon size={22} strokeWidth={isActive ? 2.6 : 1.9} className="relative" />
                  {badge(to) > 0 && <span className="absolute right-2.5 top-0.5 h-2 w-2 rounded-full bg-red-500 ring-2 ring-bg" />}
                </span>
                <span className="max-w-full truncate">{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <Toaster />
    </div>
    </LiveProvider>
    </CallProvider>
  )
}
