import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { CalendarDays, Check, Clock, ImagePlus, Link2, MapPin, MoreHorizontal, Pencil, Plus, Star, Trash2 } from 'lucide-react'
import KiffLoader from '../components/ui/KiffLoader'
import PageHeader, { Empty, Tabs } from '../components/app/PageHeader'
import Avatar from '../components/ui/Avatar'
import Menu from '../components/ui/Menu'
import Modal from '../components/ui/Modal'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import { ME_KEY, createEvent, deleteEvent, editEvent, person, rsvp, useDemo } from '../lib/store'
import { SCENES } from '../lib/people'
import { compressImage } from '../lib/images'
import { toast, useNow } from '../lib/toast'

const COVERS = [SCENES.concert, SCENES.friends, SCENES.crew, SCENES.savanna, SCENES.city, SCENES.sahara]
const fullDate = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
const dayNum = new Intl.DateTimeFormat('fr-FR', { day: 'numeric' })
const monthShort = new Intl.DateTimeFormat('fr-FR', { month: 'short' })

/** Timestamp ⇄ valeur d'un <input type="datetime-local"> (heure locale). */
const toInput = (ts) => {
  const d = new Date(ts)
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().slice(0, 16)
}

function EventForm({ event, now, onDone }) {
  const [title, setTitle] = useState(event?.title ?? '')
  const [startsAt, setStartsAt] = useState(() => toInput(event?.startsAt ?? now + 2 * 24 * 3600 * 1000))
  const [place, setPlace] = useState(event?.place ?? '')
  const [description, setDescription] = useState(event?.description ?? '')
  const [cover, setCover] = useState(event?.cover ?? COVERS[0])
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const input = useRef(null)

  const upload = async (f) => {
    if (!f) return
    setBusy(true)
    try {
      setCover(await compressImage(f, 1280))
    } catch (err) {
      setErrors((e) => ({ ...e, cover: err.message }))
    } finally {
      setBusy(false)
    }
  }

  const submit = async (e) => {
    e.preventDefault()
    const ts = new Date(startsAt).getTime()
    const next = {}
    if (title.trim().length < 3) next.title = 'Donnez un titre d’au moins 3 caractères.'
    if (!startsAt || Number.isNaN(ts)) next.startsAt = 'Choisissez une date et une heure.'
    else if (!event && ts < now) next.startsAt = 'La date doit être dans le futur.'
    if (!place.trim()) next.place = 'Indiquez le lieu.'
    setErrors(next)
    if (Object.keys(next).length) return
    const data = { title: title.trim(), startsAt: ts, place: place.trim(), description: description.trim(), cover }
    setBusy(true)
    try {
      if (event) {
        await editEvent(event.id, data)
        toast('Événement modifié')
      } else {
        await createEvent(data)
        toast('Événement créé 🎉')
      }
      onDone()
    } catch (err) {
      setErrors({ form: err.message })
    } finally {
      setBusy(false)
    }
  }

  const field = 'w-full rounded-xl border bg-surface px-4 py-2.5 text-sm text-fg outline-none ring-primary/40 placeholder:text-muted/70 focus:ring-2'
  const border = (k) => (errors[k] ? 'border-red-400' : 'border-line')
  const err = (k) => errors[k] && <p className="mt-1 text-xs text-red-500">{errors[k]}</p>

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div>
        <div className="relative h-32 overflow-hidden rounded-2xl">
          <img src={cover} alt="Couverture" className="absolute inset-0 h-full w-full object-cover" />
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="absolute bottom-2 right-2 flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-xs font-medium text-white backdrop-blur"
          >
            {busy ? <KiffLoader size={14} /> : <ImagePlus size={14} />} Importer
          </button>
        </div>
        <div className="mt-2 flex gap-2">
          {COVERS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCover(c)}
              aria-label="Choisir cette couverture"
              aria-pressed={cover === c}
              className={`h-10 flex-1 overflow-hidden rounded-lg ring-offset-2 ring-offset-bg ${cover === c ? 'ring-2 ring-primary' : ''}`}
            >
              <img src={c} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
        <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { upload(e.target.files?.[0]); e.target.value = '' }} />
        {err('cover')}
      </div>
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-fg">Titre</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder="Anniversaire, concert, sortie…" className={`${field} ${border('title')}`} />
        {err('title')}
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-fg">Date et heure</span>
          <input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className={`${field} ${border('startsAt')}`} />
          {err('startsAt')}
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-fg">Lieu</span>
          <input value={place} onChange={(e) => setPlace(e.target.value)} maxLength={100} placeholder="Ville, adresse…" className={`${field} ${border('place')}`} />
          {err('place')}
        </label>
      </div>
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-fg">Description</span>
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} rows={3} placeholder="Programme, infos pratiques…" className={`${field} border-line resize-none`} />
      </label>
      {errors.form && <p role="alert" className="text-sm text-red-500">{errors.form}</p>}
      <button type="submit" disabled={busy} className="h-11 w-full rounded-xl bg-primary font-semibold text-on-primary disabled:opacity-60">
        {event ? 'Enregistrer' : 'Créer l’événement'}
      </button>
    </form>
  )
}

function EventCard({ event, now, onEdit, onDelete }) {
  const organizer = person(event.author)
  const mine = event.author === ME_KEY
  const past = event.startsAt < now
  const [open, setOpen] = useState(false)

  const answer = (a) => {
    const undo = event.myRsvp === a
    rsvp(event.id, a)
    toast(undo ? 'Réponse retirée' : a === 'going' ? 'Vous participez 🎉' : 'Ajouté à vos intérêts')
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/evenements/${event.id}`)
      toast('Lien copié')
    } catch {
      toast('Impossible de copier le lien.', { tone: 'error' })
    }
  }

  return (
    <motion.li layout initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }} className="overflow-hidden rounded-[1.5rem] border border-line bg-surface">
      <div className="relative h-40">
        <img src={event.cover} alt="" className={`absolute inset-0 h-full w-full object-cover ${past ? 'grayscale-[60%]' : ''}`} />
        <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
        <div className="absolute left-3 top-3 grid w-14 place-items-center rounded-xl bg-bg py-1.5 text-center leading-none shadow-lg">
          <span className="text-[11px] font-semibold uppercase text-red-500">{monthShort.format(event.startsAt).replace('.', '')}</span>
          <span className="mt-0.5 font-display text-xl font-bold text-fg">{dayNum.format(event.startsAt)}</span>
        </div>
        {past && <span className="absolute right-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-medium text-white">Terminé</span>}
      </div>
      <div className="p-4">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="font-semibold text-fg">{event.title}</h3>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
              <Clock size={14} className="shrink-0" /> <span className="first-letter:uppercase">{fullDate.format(event.startsAt)}</span>
            </p>
            <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted">
              <MapPin size={14} className="shrink-0" /> {event.place}
            </p>
          </div>
          <Menu
            label={`Options de l’événement ${event.title}`}
            icon={MoreHorizontal}
            items={[
              ...(mine ? [{ label: 'Modifier', icon: Pencil, onSelect: onEdit }] : []),
              { label: 'Copier le lien', icon: Link2, onSelect: copy },
              ...(mine ? [{ label: 'Supprimer', icon: Trash2, danger: true, onSelect: onDelete }] : []),
            ]}
          />
        </div>

        {event.description && (
          <button type="button" onClick={() => setOpen((v) => !v)} className={`mt-2 block text-left text-sm text-fg ${open ? '' : 'line-clamp-2'}`}>
            {event.description}
          </button>
        )}

        <div className="mt-3 flex items-center gap-2 text-xs text-muted">
          <Avatar person={organizer} size="h-6 w-6" />
          <span className="flex-1">
            Organisé par <strong className="text-fg">{mine ? 'vous' : organizer.first}</strong>
          </span>
          <span>
            {event.going} participant{event.going > 1 ? 's' : ''} · {event.interested} intéressé{event.interested > 1 ? 's' : ''}
          </span>
        </div>

        {!past && (
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={() => answer('going')}
              aria-pressed={event.myRsvp === 'going'}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold transition ${
                event.myRsvp === 'going' ? 'bg-primary text-on-primary' : 'bg-surface-strong text-fg hover:bg-primary/15'
              }`}
            >
              <Check size={16} /> {event.myRsvp === 'going' ? 'Je participe' : 'Participer'}
            </button>
            <button
              type="button"
              onClick={() => answer('interested')}
              aria-pressed={event.myRsvp === 'interested'}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold transition ${
                event.myRsvp === 'interested' ? 'bg-primary text-on-primary' : 'bg-surface-strong text-fg hover:bg-primary/15'
              }`}
            >
              <Star size={16} className={event.myRsvp === 'interested' ? 'fill-current' : ''} /> Intéressé·e
            </button>
          </div>
        )}
      </div>
    </motion.li>
  )
}

export default function Events() {
  const events = useDemo((s) => s.events)
  const now = useNow()
  const [tab, setTab] = useState('upcoming')
  const [form, setForm] = useState(null) // null | { event?: object }
  const [toDelete, setToDelete] = useState(null)

  useEffect(() => {
    document.title = 'Événements · Kiff'
  }, [])

  const upcoming = events.filter((e) => e.startsAt >= now).sort((a, b) => a.startsAt - b.startsAt)
  const mine = events.filter((e) => e.author === ME_KEY || e.myRsvp).sort((a, b) => a.startsAt - b.startsAt)
  const past = events.filter((e) => e.startsAt < now).sort((a, b) => b.startsAt - a.startsAt)
  const list = tab === 'upcoming' ? upcoming : tab === 'mine' ? mine : past

  return (
    <>
      <PageHeader
        title="Événements"
        subtitle="Sorties, concerts, anniversaires : retrouvez-vous pour de vrai."
        action={
          <button type="button" onClick={() => setForm({})} className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary">
            <Plus size={18} /> Créer un événement
          </button>
        }
      />
      <Tabs
        label="Filtrer les événements"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'upcoming', label: 'À venir', count: upcoming.length },
          { id: 'mine', label: 'Mes événements', count: mine.length },
          { id: 'past', label: 'Passés', count: past.length },
        ]}
      />

      {list.length === 0 ? (
        <Empty
          title={tab === 'mine' ? 'Aucun événement pour vous' : tab === 'past' ? 'Aucun événement passé' : 'Rien de prévu'}
          text={tab === 'mine' ? 'Créez un événement ou répondez à une invitation.' : 'Lancez la prochaine sortie entre amis !'}
        >
          <button type="button" onClick={() => setForm({})} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary">
            <CalendarDays size={16} /> Créer un événement
          </button>
        </Empty>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          <AnimatePresence mode="popLayout">
            {list.map((ev) => (
              <EventCard key={ev.id} event={ev} now={now} onEdit={() => setForm({ event: ev })} onDelete={() => setToDelete(ev.id)} />
            ))}
          </AnimatePresence>
        </ul>
      )}

      <Modal open={form !== null} onClose={() => setForm(null)} title={form?.event ? 'Modifier l’événement' : 'Créer un événement'}>
        <EventForm event={form?.event} now={now} onDone={() => setForm(null)} />
      </Modal>
      <ConfirmDialog
        open={toDelete !== null}
        onClose={() => setToDelete(null)}
        title="Supprimer cet événement ?"
        description="Les participants ne le verront plus."
        onConfirm={() => {
          deleteEvent(toDelete)
          toast('Événement supprimé')
        }}
      />
    </>
  )
}
