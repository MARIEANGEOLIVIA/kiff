import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { motion } from 'motion/react'
import { Heart, LocateFixed, MapPin, Navigation, Plus, Search, Sparkles, Store } from 'lucide-react'
import PageHeader, { Empty, Tabs } from '../components/app/PageHeader'
import KiffLoader from '../components/ui/KiffLoader'
import BusinessMap from '../components/business/BusinessMap'
import BusinessForm from '../components/business/BusinessForm'
import {
  CATEGORIES, categoryOf, discover, distanceKm, followBusiness, following, formatDistance, getPosition, loadInbox, myBusinesses,
} from '../lib/businesses'
import { updateProfile, useDemo } from '../lib/store'
import { timeAgo } from '../lib/format'
import { toast } from '../lib/toast'

/*
 * Découvrir : les entreprises et services qui vont vers le membre selon ses envies et centres d’intérêt,
 * la carte des pages suivies (avec le trait et la distance jusqu’à l’une d’elles), les discussions avec les pages
 * et les pages que le membre gère.
 */

const TABS = [
  { id: 'pour-vous', label: 'Pour vous' },
  { id: 'carte', label: 'Carte' },
  { id: 'messages', label: 'Messages' },
  { id: 'mes-pages', label: 'Mes pages' },
]

function Logo({ business, size = 'h-14 w-14' }) {
  const Icon = categoryOf(business.category).icon
  return business.photo ? (
    <img src={business.photo} alt="" className={`${size} shrink-0 rounded-2xl object-cover`} />
  ) : (
    <span className={`${size} grid shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-grad-from to-grad-to text-white`}>
      <Icon size={22} />
    </span>
  )
}

export function BusinessCard({ business, onChange }) {
  const cat = categoryOf(business.category)
  const [busy, setBusy] = useState(false)
  const reasons = [...(business.wished ? [`Votre envie : ${cat.wish}`] : []), ...(business.matches ?? []).map((t) => `Vous aimez ${t}`)]
  const toggle = async () => {
    setBusy(true)
    try {
      onChange?.(await followBusiness(business.id, !business.following))
    } catch (e) {
      toast(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <motion.li layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="overflow-hidden rounded-[1.5rem] border border-line bg-surface">
      <Link to={`/decouvrir/${business.id}`} className="relative block h-24">
        {business.cover ? (
          <img src={business.cover} alt="" className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <span className="absolute inset-0 bg-gradient-to-br from-grad-from via-grad-via to-grad-to opacity-80" />
        )}
        {business.distanceKm != null && (
          <span className="absolute right-3 top-3 flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur">
            <MapPin size={12} /> {formatDistance(business.distanceKm)}
          </span>
        )}
      </Link>
      <div className="-mt-7 px-4 pb-4">
        <div className="flex items-end gap-3">
          <Link to={`/decouvrir/${business.id}`} className="rounded-2xl ring-4 ring-surface">
            <Logo business={business} />
          </Link>
          <button
            type="button"
            onClick={toggle}
            disabled={busy || business.isOwner}
            aria-pressed={business.following}
            className={`ml-auto rounded-full px-4 py-1.5 text-xs font-semibold transition disabled:opacity-60 ${business.following ? 'border border-line text-fg' : 'bg-primary text-on-primary'}`}
          >
            {business.isOwner ? 'Votre page' : business.following ? 'Suivie' : 'Suivre'}
          </button>
        </div>
        <Link to={`/decouvrir/${business.id}`} className="mt-2 block">
          <p className="font-semibold text-fg hover:underline">{business.name}</p>
          <p className="flex items-center gap-1.5 text-xs text-muted">
            <cat.icon size={12} /> {cat.label}
            {business.city && <> · {business.city}</>} · {business.followers} abonné{business.followers > 1 ? 's' : ''}
          </p>
        </Link>
        {business.description && <p className="mt-2 line-clamp-2 text-sm text-fg/90">{business.description}</p>}
        {reasons.length > 0 && (
          <p className="mt-3 flex flex-wrap gap-1.5">
            {reasons.slice(0, 3).map((r) => (
              <span key={r} className="flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary">
                <Sparkles size={11} /> {r}
              </span>
            ))}
          </p>
        )}
      </div>
    </motion.li>
  )
}

function ForYou({ position, locate, locating }) {
  const profile = useDemo((s) => s.profile)
  const wishes = profile.wishes ?? []
  const wishKey = wishes.join()
  const [category, setCategory] = useState('')
  const [q, setQ] = useState('')
  const [query, setQuery] = useState('')
  const [list, setList] = useState(null)

  useEffect(() => {
    const t = setTimeout(() => setQuery(q.trim()), 300)
    return () => clearTimeout(t)
  }, [q])

  useEffect(() => {
    let alive = true
    discover({ category, q: query, position })
      .then((l) => alive && setList(l))
      .catch((e) => {
        toast(e.message)
        if (alive) setList([])
      })
    return () => {
      alive = false
    }
    // Les envies changent le classement : la liste est relue.
  }, [category, query, position, wishKey])

  const toggleWish = async (id) => {
    const next = wishes.includes(id) ? wishes.filter((w) => w !== id) : [...wishes, id]
    try {
      await updateProfile({ wishes: next })
    } catch (e) {
      toast(e.message)
    }
  }
  const replace = (b) => setList((l) => l.map((x) => (x.id === b.id ? { ...x, ...b } : x)))

  return (
    <div className="space-y-5">
      <section className="rounded-[1.5rem] border border-line bg-surface p-4">
        <h2 className="flex items-center gap-2 font-semibold">
          <Heart size={16} className="text-primary" /> Mes envies
        </h2>
        <p className="mt-0.5 text-xs text-muted">
          Choisissez ce qui vous fait envie : les pages qui y répondent passent en premier, avec vos{' '}
          <Link to="/profil" className="text-primary hover:underline">centres d’intérêt</Link>.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {CATEGORIES.filter((c) => c.id !== 'autre').map((c) => {
            const on = wishes.includes(c.id)
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => toggleWish(c.id)}
                aria-pressed={on}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${on ? 'bg-primary text-on-primary' : 'border border-line text-fg hover:border-primary'}`}
              >
                <c.icon size={13} /> {c.wish}
              </button>
            )
          })}
        </div>
      </section>

      <div className="flex flex-wrap gap-2">
        <label className="flex min-w-48 flex-1 items-center gap-2 rounded-xl border border-line bg-surface px-3 text-sm">
          <Search size={16} className="text-muted" aria-hidden="true" />
          <span className="sr-only">Rechercher une page</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={60} placeholder="Rechercher un lieu, un service…" className="h-10 w-full bg-transparent text-fg outline-none placeholder:text-muted/70" />
        </label>
        <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Catégorie" className="h-10 rounded-xl border border-line bg-surface px-3 text-sm text-fg">
          <option value="">Toutes les catégories</option>
          {CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>{c.label}</option>
          ))}
        </select>
        <button type="button" onClick={locate} className={`flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-medium ${position ? 'bg-primary/15 text-primary' : 'border border-line text-fg'}`}>
          {locating ? <KiffLoader size={14} /> : <LocateFixed size={15} />} {position ? 'Distances activées' : 'Près de moi'}
        </button>
      </div>

      {list === null ? (
        <div className="grid place-items-center py-16">
          <KiffLoader />
        </div>
      ) : list.length ? (
        <ul className="grid gap-4 sm:grid-cols-2">
          {list.map((b) => (
            <BusinessCard key={b.id} business={b} onChange={replace} />
          ))}
        </ul>
      ) : (
        <Empty title="Aucune page pour le moment" text="Les entreprises et services qui rejoignent Kiff apparaîtront ici." />
      )}
    </div>
  )
}

function FollowedMap({ position, locate, locating }) {
  const [list, setList] = useState(null)
  const [selected, setSelected] = useState(null)
  useEffect(() => {
    following()
      .then(setList)
      .catch((e) => {
        toast(e.message)
        setList([])
      })
  }, [])

  const placed = useMemo(() => {
    const l = (list ?? []).filter((b) => b.lat != null)
    return position ? l.map((b) => ({ ...b, km: distanceKm(position, b) })).sort((a, b) => a.km - b.km) : l
  }, [list, position])
  const points = useMemo(() => placed.map((b) => ({ id: b.id, lat: b.lat, lng: b.lng, label: b.name, photo: b.photo })), [placed])
  const current = placed.find((b) => b.id === selected)

  if (list === null)
    return (
      <div className="grid place-items-center py-16">
        <KiffLoader />
      </div>
    )
  if (!list.length) return <Empty title="Vous ne suivez aucune page" text="Suivez des pages dans « Pour vous » : elles apparaîtront sur la carte." />

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="flex-1 text-sm text-muted">
          {placed.length} page{placed.length > 1 ? 's' : ''} suivie{placed.length > 1 ? 's' : ''} sur la carte.{' '}
          {position ? 'Touchez une page pour tracer le trait jusqu’à elle.' : 'Activez votre position pour voir les distances.'}
        </p>
        <button type="button" onClick={locate} className={`flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-medium ${position ? 'bg-primary/15 text-primary' : 'bg-primary text-on-primary'}`}>
          {locating ? <KiffLoader size={14} /> : <LocateFixed size={15} />} {position ? 'Position à jour' : 'Ma position'}
        </button>
      </div>
      <BusinessMap points={points} me={position} selectedId={selected} onSelect={setSelected} className="h-[26rem]" />
      {current && (
        <div className="flex flex-wrap items-center gap-3 rounded-[1.5rem] border border-primary/30 bg-primary/10 p-4">
          <Logo business={current} size="h-12 w-12" />
          <div className="min-w-0 flex-1">
            <Link to={`/decouvrir/${current.id}`} className="font-semibold text-fg hover:underline">{current.name}</Link>
            <p className="text-sm text-muted">
              {current.km != null ? <>À <strong className="text-primary">{formatDistance(current.km)}</strong> à vol d’oiseau</> : current.address || current.city}
            </p>
          </div>
          <a
            href={`https://www.openstreetmap.org/directions?${position ? `from=${position.lat},${position.lng}&` : ''}to=${current.lat},${current.lng}`}
            target="_blank"
            rel="noreferrer"
            className="flex h-10 items-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary"
          >
            <Navigation size={15} /> Itinéraire
          </a>
        </div>
      )}
      <ul className="divide-y divide-line overflow-hidden rounded-[1.5rem] border border-line bg-surface">
        {placed.map((b) => (
          <li key={b.id}>
            <button type="button" onClick={() => setSelected(b.id)} className={`flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-surface-strong ${selected === b.id ? 'bg-primary/5' : ''}`}>
              <Logo business={b} size="h-10 w-10" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-fg">{b.name}</span>
                <span className="block truncate text-xs text-muted">{categoryOf(b.category).label}{b.city && ` · ${b.city}`}</span>
              </span>
              {b.km != null && <span className="text-sm font-semibold text-primary">{formatDistance(b.km)}</span>}
            </button>
          </li>
        ))}
        {list.length > placed.length && <li className="px-4 py-3 text-xs text-muted">{list.length - placed.length} page(s) suivie(s) sans position sur la carte.</li>}
      </ul>
    </div>
  )
}

function Inbox() {
  const [list, setList] = useState(null)
  useEffect(() => {
    loadInbox()
      .then(setList)
      .catch((e) => {
        toast(e.message)
        setList([])
      })
  }, [])
  if (list === null)
    return (
      <div className="grid place-items-center py-16">
        <KiffLoader />
      </div>
    )
  if (!list.length) return <Empty title="Aucune discussion" text="Ouvrez une page et écrivez-lui : question, réservation, commande…" />
  const preview = (m) => (m.kind === 'menu' ? `📋 Menu : ${m.menu.title}` : m.kind === 'order' ? '🧾 Commande' : m.text)
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-[1.5rem] border border-line bg-surface">
      {list.map((c) => (
        <li key={c.business.id}>
          <Link to={`/decouvrir/${c.business.id}/discussion`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-surface-strong">
            <Logo business={c.business} size="h-12 w-12" />
            <span className="min-w-0 flex-1">
              <span className="flex justify-between gap-2">
                <span className="truncate font-semibold text-fg">{c.business.name}</span>
                <span className="shrink-0 text-xs text-muted">{timeAgo(c.last.createdAt)}</span>
              </span>
              <span className={`block truncate text-sm ${c.unread ? 'font-semibold text-fg' : 'text-muted'}`}>
                {c.last.fromBusiness ? '' : 'Vous : '}{preview(c.last)}
              </span>
            </span>
            {c.unread > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-red-500 px-1.5 text-[11px] font-bold text-white">{c.unread}</span>}
          </Link>
        </li>
      ))}
    </ul>
  )
}

function MyPages() {
  const navigate = useNavigate()
  const [list, setList] = useState(null)
  const [creating, setCreating] = useState(false)
  useEffect(() => {
    myBusinesses()
      .then(setList)
      .catch((e) => {
        toast(e.message)
        setList([])
      })
  }, [])
  return (
    <div className="space-y-4">
      <button type="button" onClick={() => setCreating(true)} className="flex w-full items-center gap-3 rounded-[1.5rem] border border-dashed border-primary/50 bg-primary/5 p-4 text-left transition hover:bg-primary/10">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-primary text-on-primary">
          <Plus size={22} />
        </span>
        <span>
          <strong className="block text-fg">Créer une page entreprise ou service</strong>
          <span className="text-sm text-muted">Restaurant, glacier, site touristique… Présentez vos prestations et recevez des commandes.</span>
        </span>
      </button>
      {list === null ? (
        <div className="grid place-items-center py-10">
          <KiffLoader />
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {list.map((b) => (
            <BusinessCard key={b.id} business={b} />
          ))}
        </ul>
      )}
      {creating && <BusinessForm open={creating} onClose={() => setCreating(false)} onSaved={(b) => navigate(`/decouvrir/${b.id}`)} />}
    </div>
  )
}

export default function Discover() {
  const [params, setParams] = useSearchParams()
  const tab = TABS.some((t) => t.id === params.get('vue')) ? params.get('vue') : 'pour-vous'
  const [position, setPosition] = useState(null)
  const [locating, setLocating] = useState(false)
  const locate = async () => {
    setLocating(true)
    try {
      setPosition(await getPosition())
    } catch (e) {
      toast(e.message)
    } finally {
      setLocating(false)
    }
  }

  return (
    <div>
      <PageHeader
        title="Découvrir"
        subtitle="Restaurants, glaciers, sites touristiques, services… choisis pour vous."
        action={<Store className="text-primary" size={28} aria-hidden="true" />}
      />
      <Tabs tabs={TABS} value={tab} onChange={(id) => setParams(id === 'pour-vous' ? {} : { vue: id }, { replace: true })} label="Sections de Découvrir" />
      {tab === 'pour-vous' && <ForYou position={position} locate={locate} locating={locating} />}
      {tab === 'carte' && <FollowedMap position={position} locate={locate} locating={locating} />}
      {tab === 'messages' && <Inbox />}
      {tab === 'mes-pages' && <MyPages />}
    </div>
  )
}
