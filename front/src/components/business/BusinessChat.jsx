import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Check, ListChecks, Minus, Plus, Send, X } from 'lucide-react'
import Modal from '../ui/Modal'
import KiffLoader from '../ui/KiffLoader'
import { field } from './BusinessForm'
import { onRealtime } from '../../lib/realtime'
import { answerOrder, formatPrice, loadThread, markRead, sendMenu, sendOrder, sendText, toBusinessMessage } from '../../lib/businesses'
import { toast } from '../../lib/toast'

/*
 * Discussion entre un membre et une page. Le gérant répond au nom de la page et peut envoyer un menu :
 * le client coche un ou plusieurs choix (avec quantités), voit le total, et l’envoie comme demande de commande.
 */

const timeFmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

const STATUS = {
  pending: { label: 'En attente de réponse', className: 'bg-amber-500/15 text-amber-600 dark:text-amber-400' },
  accepted: { label: 'Commande acceptée', className: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' },
  declined: { label: 'Commande refusée', className: 'bg-red-500/15 text-red-600 dark:text-red-400' },
}

/** Menu reçu : à cocher comme un sondage, avec le prix de chaque choix et le total. */
function MenuCard({ message, interactive, ordered, onOrder }) {
  const { menu } = message
  const [picked, setPicked] = useState({}) // offerId -> quantité
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const total = menu.items.reduce((sum, i) => sum + (picked[i.offerId] ?? 0) * i.price, 0)
  const count = Object.keys(picked).length

  const toggle = (id) =>
    setPicked((p) => {
      if (p[id]) {
        const rest = { ...p }
        delete rest[id]
        return rest
      }
      return menu.multiple ? { ...p, [id]: 1 } : { [id]: p[Object.keys(p)[0]] ?? 1 }
    })
  const qty = (id, d) => setPicked((p) => ({ ...p, [id]: Math.min(99, Math.max(1, (p[id] ?? 1) + d)) }))

  const submit = async () => {
    setBusy(true)
    try {
      await onOrder(message.id, Object.entries(picked).map(([offerId, quantity]) => ({ offerId, quantity })), note.trim())
      setPicked({})
      setNote('')
      toast('Commande envoyée')
    } catch (e) {
      toast(e.message)
    } finally {
      setBusy(false)
    }
  }

  // Regroupé par rubrique, dans l’ordre du menu.
  const sections = []
  for (const item of menu.items) {
    let s = sections.find((x) => x.name === item.section)
    if (!s) sections.push((s = { name: item.section, items: [] }))
    s.items.push(item)
  }

  return (
    <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-line bg-surface text-fg">
      <div className="border-b border-line bg-primary/10 px-4 py-3">
        <p className="flex items-center gap-2 font-semibold">
          <ListChecks size={16} className="text-primary" /> {menu.title}
        </p>
        <p className="text-xs text-muted">{menu.multiple ? 'Cochez un ou plusieurs choix' : 'Un seul choix'}</p>
      </div>
      <div className="divide-y divide-line">
        {sections.map((s) => (
          <div key={s.name || '_'} className="px-2 py-1">
            {s.name && <p className="px-2 pt-2 text-[11px] font-semibold uppercase tracking-wide text-muted">{s.name}</p>}
            {s.items.map((item) => {
              const on = Boolean(picked[item.offerId])
              return (
                <div key={item.offerId} className={`flex items-center gap-3 rounded-xl px-2 py-2 ${on ? 'bg-primary/5' : ''}`}>
                  <label className={`flex min-w-0 flex-1 items-center gap-3 ${interactive ? 'cursor-pointer' : ''}`}>
                    {interactive && (
                      <input
                        type={menu.multiple ? 'checkbox' : 'radio'}
                        name={`menu-${message.id}`}
                        checked={on}
                        onChange={() => toggle(item.offerId)}
                        className="h-4 w-4 shrink-0 accent-[var(--primary)]"
                      />
                    )}
                    {item.photo && <img src={item.photo} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" />}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{item.name}</span>
                      {item.description && <span className="block truncate text-xs text-muted">{item.description}</span>}
                    </span>
                  </label>
                  {on && (
                    <span className="flex items-center gap-1">
                      <button type="button" onClick={() => qty(item.offerId, -1)} aria-label="Un de moins" className="grid h-6 w-6 place-items-center rounded-full bg-surface-strong">
                        <Minus size={12} />
                      </button>
                      <span className="w-5 text-center text-sm font-semibold">{picked[item.offerId]}</span>
                      <button type="button" onClick={() => qty(item.offerId, 1)} aria-label="Un de plus" className="grid h-6 w-6 place-items-center rounded-full bg-surface-strong">
                        <Plus size={12} />
                      </button>
                    </span>
                  )}
                  <span className="shrink-0 text-sm font-semibold text-primary">{formatPrice(item.price, menu.currency)}</span>
                </div>
              )
            })}
          </div>
        ))}
      </div>
      {interactive && (
        <div className="space-y-2 border-t border-line p-3">
          {ordered && <p className="text-xs text-muted">Vous avez déjà commandé depuis ce menu : une nouvelle commande s’ajoutera.</p>}
          {count > 0 && <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="Une précision ? (cuisson, heure…)" className={`${field} py-2`} />}
          <button
            type="button"
            disabled={!count || busy}
            onClick={submit}
            className="flex h-10 w-full items-center justify-between rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-40"
          >
            <span className="flex items-center gap-2">{busy ? <KiffLoader size={14} /> : <Send size={14} />} Envoyer ma commande</span>
            <span>{formatPrice(total, menu.currency)}</span>
          </button>
        </div>
      )}
    </div>
  )
}

/** Demande de commande : ce qui a été coché, le total, et la réponse de la page. */
function OrderCard({ message, canAnswer, onAnswer }) {
  const { order } = message
  const status = STATUS[message.status] ?? STATUS.pending
  const [busy, setBusy] = useState(false)
  const answer = async (s) => {
    setBusy(true)
    try {
      await onAnswer(message.id, s)
    } catch (e) {
      toast(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-line bg-surface text-fg">
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
        <p className="font-semibold">Commande</p>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${status.className}`}>{status.label}</span>
      </div>
      <ul className="space-y-1.5 px-4 py-3 text-sm">
        {order.items.map((i) => (
          <li key={i.offerId} className="flex justify-between gap-3">
            <span className="min-w-0 truncate">
              <strong>{i.quantity} ×</strong> {i.name}
            </span>
            <span className="shrink-0 text-muted">{formatPrice(i.price * i.quantity, order.currency)}</span>
          </li>
        ))}
      </ul>
      {order.note && <p className="mx-4 mb-3 rounded-xl bg-surface-strong px-3 py-2 text-xs text-fg">« {order.note} »</p>}
      <div className="flex justify-between border-t border-line px-4 py-3 font-bold">
        <span>Total</span>
        <span className="text-primary">{formatPrice(order.total, order.currency)}</span>
      </div>
      {canAnswer && message.status === 'pending' && (
        <div className="grid grid-cols-2 gap-2 px-3 pb-3">
          <button type="button" disabled={busy} onClick={() => answer('declined')} className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-line text-sm font-semibold hover:border-red-400">
            <X size={15} /> Refuser
          </button>
          <button type="button" disabled={busy} onClick={() => answer('accepted')} className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-primary text-sm font-semibold text-on-primary">
            <Check size={15} /> Accepter
          </button>
        </div>
      )}
    </div>
  )
}

/** Le gérant choisit les prestations à envoyer en menu. */
function MenuComposer({ open, onClose, offers, onSend }) {
  const available = offers.filter((o) => o.available)
  const [title, setTitle] = useState('Notre menu')
  const [multiple, setMultiple] = useState(true)
  const [ids, setIds] = useState(() => available.map((o) => o.id))
  const [busy, setBusy] = useState(false)
  const toggle = (id) => setIds((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))
  const send = async () => {
    setBusy(true)
    try {
      // Dans l’ordre de la page, pas dans l’ordre des clics.
      await onSend({ title: title.trim() || 'Notre menu', multiple, offerIds: available.filter((o) => ids.includes(o.id)).map((o) => o.id) })
      onClose()
    } catch (e) {
      toast(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal open={open} onClose={onClose} title="Envoyer un menu" description="Le client coche ses choix et voit le total. Vous recevez sa commande ici.">
      {available.length ? (
        <div className="space-y-4">
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} aria-label="Titre du menu" className={field} />
          <div className="flex gap-2" role="radiogroup" aria-label="Nombre de choix">
            {[
              [true, 'Plusieurs choix'],
              [false, 'Un seul choix'],
            ].map(([v, l]) => (
              <button
                key={l}
                type="button"
                role="radio"
                aria-checked={multiple === v}
                onClick={() => setMultiple(v)}
                className={`flex-1 rounded-full px-3 py-2 text-sm font-medium ${multiple === v ? 'bg-primary text-on-primary' : 'border border-line text-fg'}`}
              >
                {l}
              </button>
            ))}
          </div>
          <ul className="max-h-72 space-y-1 overflow-y-auto">
            {available.map((o) => (
              <li key={o.id}>
                <label className="flex cursor-pointer items-center gap-3 rounded-xl px-2 py-2 hover:bg-surface">
                  <input type="checkbox" checked={ids.includes(o.id)} onChange={() => toggle(o.id)} className="h-4 w-4 accent-[var(--primary)]" />
                  <span className="min-w-0 flex-1 truncate text-sm">
                    {o.name} {o.section && <span className="text-xs text-muted">· {o.section}</span>}
                  </span>
                  <span className="text-sm font-semibold text-primary">{formatPrice(o.price, o.currency)}</span>
                </label>
              </li>
            ))}
          </ul>
          <button type="button" disabled={!ids.length || busy} onClick={send} className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-on-primary disabled:opacity-40">
            {busy ? <KiffLoader size={16} /> : <Send size={16} />} Envoyer ({ids.length})
          </button>
        </div>
      ) : (
        <p className="text-sm text-muted">Ajoutez d’abord des prestations disponibles sur votre page.</p>
      )}
    </Modal>
  )
}

/** Fil de discussion. customerId : la page parle à ce client (vue du gérant) ; absent, le membre parle à la page. */
export default function BusinessChat(props) {
  // Un autre fil : composant neuf (état vide), plutôt que de le vider dans un effet.
  return <Thread key={`${props.business.id}:${props.customerId ?? ''}`} {...props} />
}

function Thread({ business, customerId = null }) {
  const asBusiness = Boolean(customerId)
  const [items, setItems] = useState(null)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [composer, setComposer] = useState(false)
  const end = useRef(null)
  const offers = useMemo(() => (business.offers ?? []).map((o) => ({ ...o, currency: business.currency })), [business])

  useEffect(() => {
    let alive = true
    loadThread(business.id, customerId)
      .then((list) => {
        if (!alive) return
        setItems(list)
        markRead(business.id, customerId).catch(() => {})
      })
      .catch((e) => {
        toast(e.message)
        if (alive) setItems([])
      })
    const mine = (m) => m.businessId === business.id && (!asBusiness || m.customerId === customerId)
    const offNew = onRealtime('business_message', (raw) => {
      if (!mine(raw)) return
      const m = toBusinessMessage(raw)
      setItems((list) => (list && !list.some((x) => x.id === m.id) ? [...list, m] : list))
      if (m.fromBusiness !== asBusiness) markRead(business.id, customerId).catch(() => {})
    })
    const offUpdate = onRealtime('business_message_update', (raw) => {
      if (!mine(raw)) return
      const m = toBusinessMessage(raw)
      setItems((list) => list?.map((x) => (x.id === m.id ? m : x)))
    })
    return () => {
      alive = false
      offNew()
      offUpdate()
    }
  }, [business.id, customerId, asBusiness])

  useLayoutEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [items?.length])

  const add = (m) => setItems((list) => (list?.some((x) => x.id === m.id) ? list : [...(list ?? []), m]))
  const submit = async (e) => {
    e.preventDefault()
    if (!text.trim()) return
    setSending(true)
    try {
      add(await sendText(business.id, text.trim(), customerId ?? undefined))
      setText('')
    } catch (err) {
      toast(err.message)
    } finally {
      setSending(false)
    }
  }
  const ordered = new Set((items ?? []).filter((m) => m.kind === 'order').map((m) => m.order.menuId))

  return (
    <div className="flex h-[calc(100svh-15rem)] min-h-96 flex-col overflow-hidden rounded-[1.5rem] border border-line bg-surface/40">
      <div className="flex-1 space-y-3 overflow-y-auto p-4" data-lenis-prevent>
        {items === null ? (
          <div className="grid h-full place-items-center">
            <KiffLoader />
          </div>
        ) : items.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted">
            {asBusiness ? 'Aucun message pour le moment.' : `Écrivez à ${business.name} : une question, une réservation…`}
          </p>
        ) : (
          items.map((m) => {
            const mine = m.fromBusiness === asBusiness
            return (
              <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                {m.kind === 'menu' ? (
                  <MenuCard message={m} interactive={!asBusiness} ordered={ordered.has(m.id)} onOrder={async (menuId, list, note) => add(await sendOrder(business.id, menuId, list, note))} />
                ) : m.kind === 'order' ? (
                  <OrderCard
                    message={m}
                    canAnswer={asBusiness}
                    onAnswer={async (id, status) => {
                      const updated = await answerOrder(business.id, id, status)
                      setItems((list) => list.map((x) => (x.id === id ? updated : x)))
                    }}
                  />
                ) : (
                  <p className={`max-w-[80%] whitespace-pre-wrap break-words rounded-2xl px-4 py-2 text-sm ${mine ? 'rounded-br-md bg-primary text-on-primary' : 'rounded-bl-md bg-surface-strong text-fg'}`}>
                    {m.text}
                  </p>
                )}
                <span className="mt-1 px-1 text-[11px] text-muted">{timeFmt.format(m.createdAt)}</span>
              </div>
            )
          })
        )}
        <div ref={end} />
      </div>
      <form onSubmit={submit} className="flex items-center gap-2 border-t border-line bg-bg p-3">
        {asBusiness && (
          <button type="button" onClick={() => setComposer(true)} aria-label="Envoyer un menu" title="Envoyer un menu" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary/15 text-primary">
            <ListChecks size={18} />
          </button>
        )}
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} placeholder={asBusiness ? `Répondre au nom de ${business.name}…` : 'Votre message…'} className={`${field} h-11 rounded-full`} />
        <button type="submit" disabled={!text.trim() || sending} aria-label="Envoyer" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary text-on-primary disabled:opacity-40">
          <Send size={18} />
        </button>
      </form>
      {asBusiness && composer && (
        <MenuComposer open={composer} onClose={() => setComposer(false)} offers={offers} onSend={async (menu) => add(await sendMenu(business.id, customerId, menu))} />
      )}
    </div>
  )
}
