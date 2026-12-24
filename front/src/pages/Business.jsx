import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Clock, EyeOff, Globe, LocateFixed, MapPin, MessageCircle, MoreHorizontal, Navigation, Pencil, Phone, Plus, Trash2 } from 'lucide-react'
import { Empty, Tabs } from '../components/app/PageHeader'
import KiffLoader from '../components/ui/KiffLoader'
import Avatar from '../components/ui/Avatar'
import ExpandableText from '../components/ui/ExpandableText'
import Menu from '../components/ui/Menu'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import BusinessMap from '../components/business/BusinessMap'
import BusinessForm from '../components/business/BusinessForm'
import OfferForm from '../components/business/OfferForm'
import {
  categoryOf, deleteBusiness, deleteOffer, distanceKm, followBusiness, formatDistance, formatPrice, getPosition, loadBusiness, loadConversations,
} from '../lib/businesses'
import { timeAgo } from '../lib/format'
import { toast } from '../lib/toast'

/** Page d’une entreprise ou d’un service : présentation, prestations avec prix, infos et carte ; outils du gérant. */

function Offers({ business, onEdit, onDelete }) {
  if (!business.offers.length)
    return <Empty title="Aucune prestation" text={business.isOwner ? 'Ajoutez vos plats, produits ou services avec leur prix.' : 'Cette page n’a pas encore publié ses prestations.'} />
  const sections = []
  for (const o of business.offers) {
    let s = sections.find((x) => x.name === o.section)
    if (!s) sections.push((s = { name: o.section, items: [] }))
    s.items.push(o)
  }
  return (
    <div className="space-y-5">
      {sections.map((s) => (
        <section key={s.name || '_'}>
          {s.name && <h3 className="mb-2 font-display text-lg font-bold text-fg">{s.name}</h3>}
          <ul className="divide-y divide-line overflow-hidden rounded-[1.5rem] border border-line bg-surface">
            {s.items.map((o) => (
              <li key={o.id} className={`flex items-center gap-3 px-4 py-3 ${o.available ? '' : 'opacity-60'}`}>
                {o.photo && <img src={o.photo} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />}
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 font-medium text-fg">
                    {o.name} {!o.available && <span className="flex items-center gap-1 text-xs text-muted"><EyeOff size={12} /> masquée</span>}
                  </p>
                  {o.description && <p className="text-sm text-muted">{o.description}</p>}
                </div>
                <span className="shrink-0 font-semibold text-primary">{formatPrice(o.price, business.currency)}</span>
                {business.isOwner && (
                  <Menu
                    label={`Options pour ${o.name}`}
                    icon={MoreHorizontal}
                    buttonClassName="h-8 w-8"
                    items={[
                      { label: 'Modifier', icon: Pencil, onSelect: () => onEdit(o) },
                      { label: 'Supprimer', icon: Trash2, danger: true, onSelect: () => onDelete(o) },
                    ]}
                  />
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

function Infos({ business }) {
  const [me, setMe] = useState(null)
  const locate = async () => {
    try {
      setMe(await getPosition())
    } catch (e) {
      toast(e.message)
    }
  }
  const placed = business.lat != null
  const point = placed ? [{ id: business.id, lat: business.lat, lng: business.lng, label: business.name, photo: business.photo }] : []
  const rows = [
    [MapPin, [business.address, business.city, business.country].filter(Boolean).join(', ')],
    [Clock, business.hours],
    [Phone, business.phone && <a href={`tel:${business.phone.replace(/\s/g, '')}`} className="text-primary hover:underline">{business.phone}</a>],
    [Globe, business.website && <a href={business.website} target="_blank" rel="noreferrer" className="text-primary hover:underline">{business.website.replace(/^https?:\/\//, '')}</a>],
  ].filter(([, v]) => v)
  return (
    <div className="space-y-4">
      {rows.length > 0 && (
        <ul className="space-y-3 rounded-[1.5rem] border border-line bg-surface p-4 text-sm">
          {rows.map(([Icon, v], i) => (
            <li key={i} className="flex gap-3 whitespace-pre-line text-fg">
              <Icon size={16} className="mt-0.5 shrink-0 text-muted" /> <span className="min-w-0 break-words">{v}</span>
            </li>
          ))}
        </ul>
      )}
      {placed ? (
        <>
          <BusinessMap points={point} me={me} selectedId={business.id} className="h-72" />
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={locate} className="flex h-10 items-center gap-1.5 rounded-xl border border-line px-3 text-sm font-medium text-fg">
              <LocateFixed size={15} /> {me ? `À ${formatDistance(distanceKm(me, business))} de vous` : 'Distance depuis ma position'}
            </button>
            <a
              href={`https://www.openstreetmap.org/directions?${me ? `from=${me.lat},${me.lng}&` : ''}to=${business.lat},${business.lng}`}
              target="_blank"
              rel="noreferrer"
              className="flex h-10 items-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary"
            >
              <Navigation size={15} /> Itinéraire
            </a>
          </div>
        </>
      ) : (
        <p className="text-sm text-muted">Cette page n’a pas indiqué sa position sur la carte.</p>
      )}
    </div>
  )
}

function Customers({ business }) {
  const [list, setList] = useState(null)
  useEffect(() => {
    loadConversations(business.id)
      .then(setList)
      .catch((e) => {
        toast(e.message)
        setList([])
      })
  }, [business.id])
  if (list === null)
    return (
      <div className="grid place-items-center py-10">
        <KiffLoader />
      </div>
    )
  if (!list.length) return <Empty title="Aucun message de client" text="Les membres qui écrivent à votre page apparaîtront ici." />
  const preview = (m) => (m.kind === 'menu' ? `📋 Menu : ${m.menu.title}` : m.kind === 'order' ? `🧾 Commande · ${formatPrice(m.order.total, m.order.currency)}` : m.text)
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-[1.5rem] border border-line bg-surface">
      {list.map((c) => (
        <li key={c.customer.id}>
          <Link to={`/decouvrir/${business.id}/discussion/${c.customer.id}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-surface-strong">
            <Avatar person={c.customer} size="h-11 w-11" />
            <span className="min-w-0 flex-1">
              <span className="flex justify-between gap-2">
                <span className="truncate font-semibold text-fg">{c.customer.name}</span>
                <span className="shrink-0 text-xs text-muted">{timeAgo(c.last.createdAt)}</span>
              </span>
              <span className={`block truncate text-sm ${c.unread ? 'font-semibold text-fg' : 'text-muted'}`}>{preview(c.last)}</span>
            </span>
            {c.unread > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-red-500 px-1.5 text-[11px] font-bold text-white">{c.unread}</span>}
          </Link>
        </li>
      ))}
    </ul>
  )
}

export default function Business() {
  const { id } = useParams()
  // Une autre page : composant neuf, sans les données de la précédente.
  return <BusinessPage key={id} id={id} />
}

function BusinessPage({ id }) {
  const navigate = useNavigate()
  const [business, setBusiness] = useState(null)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('offres')
  const [editing, setEditing] = useState(false)
  const [offer, setOffer] = useState(null) // {} : nouvelle, objet : modification
  const [removing, setRemoving] = useState(null) // 'page' ou une prestation
  const [busy, setBusy] = useState(false)

  const reload = () => loadBusiness(id).then(setBusiness)
  useEffect(() => {
    loadBusiness(id)
      .then(setBusiness)
      .catch((e) => setError(e.message))
  }, [id])

  if (error) return <Empty title="Page introuvable" text={error}><Link to="/decouvrir" className="mt-4 inline-block text-sm font-semibold text-primary">Retour à Découvrir</Link></Empty>
  if (!business)
    return (
      <div className="grid place-items-center py-20">
        <KiffLoader />
      </div>
    )

  const cat = categoryOf(business.category)
  const follow = async () => {
    setBusy(true)
    try {
      const b = await followBusiness(business.id, !business.following)
      setBusiness((s) => ({ ...s, following: b.following, followers: b.followers }))
    } catch (e) {
      toast(e.message)
    } finally {
      setBusy(false)
    }
  }
  const confirmRemove = async () => {
    try {
      if (removing === 'page') {
        await deleteBusiness(business.id)
        toast('Page supprimée')
        navigate('/decouvrir?vue=mes-pages', { replace: true })
      } else {
        await deleteOffer(business.id, removing.id)
        toast('Prestation supprimée')
        await reload()
      }
    } catch (e) {
      toast(e.message)
    }
    setRemoving(null)
  }
  const tabs = [
    { id: 'offres', label: 'Prestations', count: business.offers.length },
    { id: 'infos', label: 'Infos & carte' },
    ...(business.isOwner ? [{ id: 'clients', label: 'Clients' }] : []),
  ]

  return (
    <div>
      <Link to="/decouvrir" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
        <ArrowLeft size={16} /> Découvrir
      </Link>
      <div className="overflow-hidden rounded-[1.75rem] border border-line bg-surface">
        <div className="relative h-40 sm:h-52">
          {business.cover ? (
            <img src={business.cover} alt="" className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <span className="absolute inset-0 bg-gradient-to-br from-grad-from via-grad-via to-grad-to" />
          )}
        </div>
        <div className="-mt-10 px-5 pb-5">
          <div className="flex flex-wrap items-end gap-3">
            {business.photo ? (
              <img src={business.photo} alt="" className="relative h-20 w-20 rounded-3xl object-cover ring-4 ring-surface" />
            ) : (
              <span className="relative grid h-20 w-20 place-items-center rounded-3xl bg-gradient-to-br from-grad-from to-grad-to text-white ring-4 ring-surface">
                <cat.icon size={30} />
              </span>
            )}
            <div className="ml-auto flex flex-wrap gap-2">
              {business.isOwner ? (
                <>
                  <button type="button" onClick={() => setEditing(true)} className="flex h-10 items-center gap-1.5 rounded-xl border border-line px-4 text-sm font-semibold text-fg">
                    <Pencil size={15} /> Modifier
                  </button>
                  <button type="button" onClick={() => setOffer({})} className="flex h-10 items-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary">
                    <Plus size={15} /> Prestation
                  </button>
                  <Menu label="Plus d’options" icon={MoreHorizontal} buttonClassName="h-10 w-10" items={[{ label: 'Supprimer la page', icon: Trash2, danger: true, onSelect: () => setRemoving('page') }]} />
                </>
              ) : (
                <>
                  <button type="button" onClick={follow} disabled={busy} aria-pressed={business.following} className={`h-10 rounded-xl px-4 text-sm font-semibold ${business.following ? 'border border-line text-fg' : 'bg-primary text-on-primary'}`}>
                    {business.following ? 'Suivie' : 'Suivre'}
                  </button>
                  <Link to={`/decouvrir/${business.id}/discussion`} className="flex h-10 items-center gap-1.5 rounded-xl border border-line px-4 text-sm font-semibold text-fg">
                    <MessageCircle size={15} /> Écrire
                  </Link>
                </>
              )}
            </div>
          </div>
          <h1 className="mt-3 font-display text-2xl font-bold text-fg">{business.name}</h1>
          <p className="flex flex-wrap items-center gap-1.5 text-sm text-muted">
            <cat.icon size={14} /> {cat.label}
            {business.city && <> · {business.city}</>} · {business.followers} abonné{business.followers > 1 ? 's' : ''}
          </p>
          {business.description && <ExpandableText text={business.description} lines={4} className="mt-3 text-sm text-fg/90" />}
          {business.tags.length > 0 && (
            <p className="mt-3 flex flex-wrap gap-1.5">
              {business.tags.map((t) => (
                <span key={t} className="rounded-full bg-surface-strong px-2.5 py-1 text-xs text-fg">{t}</span>
              ))}
            </p>
          )}
          <p className="mt-3 flex items-center gap-2 text-xs text-muted">
            <Avatar person={business.owner} size="h-5 w-5" /> Gérée par{' '}
            <Link to={`/profil/${business.owner.handle}`} className="font-medium text-fg hover:underline">{business.owner.name}</Link>
          </p>
        </div>
      </div>

      <div className="mt-5">
        <Tabs tabs={tabs} value={tab} onChange={setTab} label="Sections de la page" />
        {tab === 'offres' && <Offers business={business} onEdit={setOffer} onDelete={setRemoving} />}
        {tab === 'infos' && <Infos business={business} />}
        {tab === 'clients' && <Customers business={business} />}
      </div>

      {editing && <BusinessForm open={editing} onClose={() => setEditing(false)} business={business} onSaved={setBusiness} />}
      {offer && (
        <OfferForm
          open={Boolean(offer)}
          onClose={() => setOffer(null)}
          business={business}
          offer={offer.id ? offer : null}
          sections={[...new Set(business.offers.map((o) => o.section).filter(Boolean))]}
          onSaved={() => reload().catch(() => {})}
        />
      )}
      <ConfirmDialog
        open={Boolean(removing)}
        onClose={() => setRemoving(null)}
        onConfirm={confirmRemove}
        title={removing === 'page' ? 'Supprimer la page ?' : 'Supprimer la prestation ?'}
        description={removing === 'page' ? 'La page, ses prestations, ses abonnés et ses discussions seront supprimés.' : 'Les menus déjà envoyés la gardent.'}
      />
    </div>
  )
}
