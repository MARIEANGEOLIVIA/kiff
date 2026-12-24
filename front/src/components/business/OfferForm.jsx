import { useRef, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import Modal from '../ui/Modal'
import KiffLoader from '../ui/KiffLoader'
import { field } from './BusinessForm'
import { compressImage } from '../../lib/images'
import { fromMinor, saveOffer, toMinor } from '../../lib/businesses'
import { toast } from '../../lib/toast'

const label = 'mb-1.5 block text-sm font-medium text-fg'

/** Ajout ou modification d’une prestation (plat, glace, visite…) avec son prix. */
export default function OfferForm({ open, onClose, business, offer, sections = [], onSaved }) {
  const [f, setF] = useState(() => ({
    name: offer?.name ?? '',
    description: offer?.description ?? '',
    section: offer?.section ?? '',
    price: offer ? String(fromMinor(offer.price, business.currency)) : '',
    photo: offer?.photo ?? null,
    available: offer?.available ?? true,
  }))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const input = useRef(null)
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

  const submit = async (e) => {
    e.preventDefault()
    const price = Number(String(f.price).replace(',', '.'))
    if (!f.name.trim()) return setError('Nommez la prestation.')
    if (f.price === '' || !Number.isFinite(price) || price < 0) return setError('Indiquez un prix (0 si gratuit).')
    setError('')
    setBusy(true)
    try {
      const saved = await saveOffer(business.id, offer?.id, {
        name: f.name.trim(),
        description: f.description.trim(),
        section: f.section.trim(),
        price: toMinor(price, business.currency),
        photo: f.photo,
        available: f.available,
      })
      toast(offer ? 'Prestation modifiée' : 'Prestation ajoutée')
      onSaved?.(saved)
      onClose()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={offer ? 'Modifier la prestation' : 'Nouvelle prestation'} description="Elle apparaît sur votre page et peut être envoyée dans un menu.">
      <form onSubmit={submit} noValidate className="space-y-4">
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => input.current?.click()}
            aria-label="Choisir une photo"
            className="relative grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-xl border border-dashed border-line bg-surface text-muted"
          >
            {f.photo ? <img src={f.photo} alt="" className="h-full w-full object-cover" /> : <ImagePlus size={20} />}
          </button>
          {f.photo && (
            <button type="button" onClick={() => setF((s) => ({ ...s, photo: null }))} className="self-start text-xs text-muted hover:text-red-500">
              <X size={14} className="inline" /> Retirer la photo
            </button>
          )}
          <input
            ref={input}
            type="file"
            accept="image/*"
            hidden
            onChange={async (e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              try {
                const photo = await compressImage(file, 800)
                setF((s) => ({ ...s, photo }))
              } catch (err) {
                setError(err.message)
              }
            }}
          />
        </div>
        <label className="block">
          <span className={label}>Nom</span>
          <input value={f.name} onChange={set('name')} maxLength={80} placeholder="Attiéké poisson, Glace coco…" className={field} />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className={label}>Prix ({business.currency})</span>
            <input value={f.price} onChange={set('price')} inputMode="decimal" placeholder="2500" className={field} />
          </label>
          <label className="block">
            <span className={label}>Rubrique</span>
            <input value={f.section} onChange={set('section')} maxLength={40} list="offer-sections" placeholder="Plats, Boissons, Visites…" className={field} />
            <datalist id="offer-sections">
              {sections.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </label>
        </div>
        <label className="block">
          <span className={label}>Description</span>
          <textarea value={f.description} onChange={set('description')} maxLength={300} rows={2} className={`${field} resize-none`} />
        </label>
        <label className="flex items-center gap-2 text-sm text-fg">
          <input type="checkbox" checked={f.available} onChange={set('available')} className="h-4 w-4 accent-[var(--color-primary)]" />
          Disponible (visible par les clients)
        </label>
        {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
        <button type="submit" disabled={busy} className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-on-primary disabled:opacity-60">
          {busy && <KiffLoader size={16} />} {offer ? 'Enregistrer' : 'Ajouter'}
        </button>
      </form>
    </Modal>
  )
}
