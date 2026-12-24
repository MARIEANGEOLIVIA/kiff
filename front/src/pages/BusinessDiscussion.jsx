import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { Empty } from '../components/app/PageHeader'
import KiffLoader from '../components/ui/KiffLoader'
import Avatar from '../components/ui/Avatar'
import BusinessChat from '../components/business/BusinessChat'
import { categoryOf, loadBusiness } from '../lib/businesses'
import { apiGet } from '../lib/api'
import { DEFAULT_AVATAR } from '../lib/store'

/**
 * /decouvrir/:id/discussion : le membre écrit à la page.
 * /decouvrir/:id/discussion/:customerId : le gérant répond à ce client au nom de la page.
 */
export default function BusinessDiscussion() {
  const { id, customerId } = useParams()
  return <Discussion key={`${id}:${customerId ?? ''}`} id={id} customerId={customerId} />
}

function Discussion({ id, customerId }) {
  const [business, setBusiness] = useState(null)
  const [customer, setCustomer] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    Promise.all([loadBusiness(id), customerId ? apiGet(`/users/${customerId}`) : null])
      .then(([b, c]) => {
        if (!alive) return
        if (b.isOwner && !customerId) throw new Error('Vous gérez cette page : ouvrez une discussion depuis l’onglet Clients.')
        setBusiness(b)
        setCustomer(c ? { ...c, photo: c.photo || DEFAULT_AVATAR } : null)
      })
      .catch((e) => alive && setError(e.message))
    return () => {
      alive = false
    }
  }, [id, customerId])

  if (error)
    return (
      <Empty title="Discussion indisponible" text={error}>
        <Link to={`/decouvrir/${id}`} className="mt-4 inline-block text-sm font-semibold text-primary">Voir la page</Link>
      </Empty>
    )
  if (!business)
    return (
      <div className="grid place-items-center py-20">
        <KiffLoader />
      </div>
    )

  const Icon = categoryOf(business.category).icon
  return (
    <div>
      <div className="mb-4 flex items-center gap-3">
        <Link to={customerId ? `/decouvrir/${id}` : '/decouvrir?vue=messages'} aria-label="Retour" className="grid h-10 w-10 place-items-center rounded-full text-muted hover:bg-surface hover:text-fg">
          <ArrowLeft size={20} />
        </Link>
        {customer ? (
          <>
            <Avatar person={customer} size="h-10 w-10" />
            <div className="min-w-0">
              <p className="truncate font-semibold text-fg">{customer.name}</p>
              <p className="truncate text-xs text-muted">Client de {business.name}</p>
            </div>
          </>
        ) : (
          <Link to={`/decouvrir/${id}`} className="flex min-w-0 items-center gap-3">
            {business.photo ? (
              <img src={business.photo} alt="" className="h-10 w-10 rounded-xl object-cover" />
            ) : (
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-grad-from to-grad-to text-white">
                <Icon size={18} />
              </span>
            )}
            <span className="min-w-0">
              <span className="block truncate font-semibold text-fg">{business.name}</span>
              <span className="block truncate text-xs text-muted">{categoryOf(business.category).label}</span>
            </span>
          </Link>
        )}
      </div>
      <BusinessChat business={business} customerId={customerId ?? null} />
    </div>
  )
}
