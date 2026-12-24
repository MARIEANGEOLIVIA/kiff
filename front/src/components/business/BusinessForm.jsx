import { useRef, useState } from 'react'
import { ImagePlus, LocateFixed, Trash2 } from 'lucide-react'
import Modal from '../ui/Modal'
import KiffLoader from '../ui/KiffLoader'
import BusinessMap from './BusinessMap'
import { TagPicker } from '../profile/ProfileEditor'
import { INTERESTS } from '../../lib/profileOptions'
import { compressImage } from '../../lib/images'
import { CATEGORIES, CURRENCIES, createBusiness, getPosition, updateBusiness } from '../../lib/businesses'
import { toast } from '../../lib/toast'

export const field = 'w-full rounded-xl border border-line bg-surface px-4 py-2.5 text-sm text-fg outline-none ring-primary/40 placeholder:text-muted/70 focus:ring-2'
const label = 'mb-1.5 block text-sm font-medium text-fg'

/** Création ou modification d’une page entreprise / service. */
export default function BusinessForm({ open, onClose, business, onSaved }) {
  const [f, setF] = useState(() => ({
    name: business?.name ?? '',
    category: business?.category ?? 'restaurant',
    description: business?.description ?? '',
    photo: business?.photo ?? null,
    cover: business?.cover ?? null,
    address: business?.address ?? '',
    city: business?.city ?? '',
    country: business?.country ?? '',
    lat: business?.lat ?? null,
    lng: business?.lng ?? null,
    phone: business?.phone ?? '',
    website: business?.website ?? '',
    hours: business?.hours ?? '',
    tags: business?.tags ?? [],
    currency: business?.currency ?? 'XOF',
  }))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [locating, setLocating] = useState(false)
  const photoInput = useRef(null)
  const coverInput = useRef(null)
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v?.target ? v.target.value : v }))

  const pickImage = async (k, file, side) => {
    if (!file) return
    try {
      set(k)(await compressImage(file, side))
    } catch (e) {
      setError(e.message)
    }
  }

  const locate = async () => {
    setLocating(true)
    try {
      const p = await getPosition()
      setF((s) => ({ ...s, lat: p.lat, lng: p.lng }))
    } catch (e) {
      toast(e.message)
    } finally {
      setLocating(false)
    }
  }

  const submit = async (e) => {
    e.preventDefault()
    if (f.name.trim().length < 2) return setError('Donnez un nom d’au moins 2 caractères.')
    setError('')
    setBusy(true)
    try {
      const data = { ...f, name: f.name.trim(), website: f.website.trim() }
      const saved = business ? await updateBusiness(business.id, data) : await createBusiness(data)
      toast(business ? 'Page modifiée' : 'Page créée 🎉')
      onSaved?.(saved)
      onClose()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const point = f.lat != null ? [{ id: 'here', lat: f.lat, lng: f.lng, label: f.name || 'Ma page', photo: f.photo }] : []

  return (
    <Modal open={open} onClose={onClose} size="lg" title={business ? 'Modifier la page' : 'Créer une page entreprise'} description="Restaurant, glacier, site touristique, service… Les membres qui aiment ce que vous proposez vous trouveront dans Découvrir.">
      <form onSubmit={submit} noValidate className="space-y-4">
        <div className="relative h-32 overflow-hidden rounded-2xl bg-gradient-to-br from-grad-from via-grad-via to-grad-to">
          {f.cover && <img src={f.cover} alt="Couverture" className="absolute inset-0 h-full w-full object-cover" />}
          <button type="button" onClick={() => coverInput.current?.click()} className="absolute bottom-2 right-2 flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-xs font-medium text-white backdrop-blur">
            <ImagePlus size={14} /> Couverture
          </button>
          <button
            type="button"
            onClick={() => photoInput.current?.click()}
            aria-label="Choisir le logo"
            className="absolute bottom-2 left-2 grid h-16 w-16 place-items-center overflow-hidden rounded-full border-4 border-bg bg-surface text-muted"
          >
            {f.photo ? <img src={f.photo} alt="Logo" className="h-full w-full object-cover" /> : <ImagePlus size={20} />}
          </button>
        </div>
        <input ref={photoInput} type="file" accept="image/*" hidden onChange={(e) => { pickImage('photo', e.target.files?.[0], 512); e.target.value = '' }} />
        <input ref={coverInput} type="file" accept="image/*" hidden onChange={(e) => { pickImage('cover', e.target.files?.[0], 1600); e.target.value = '' }} />

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className={label}>Nom</span>
            <input value={f.name} onChange={set('name')} maxLength={80} placeholder="Chez Fatou, Givre glacier…" className={field} />
          </label>
          <label className="block">
            <span className={label}>Catégorie</span>
            <select value={f.category} onChange={set('category')} className={field}>
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
          </label>
        </div>
        <label className="block">
          <span className={label}>Présentation</span>
          <textarea value={f.description} onChange={set('description')} maxLength={1000} rows={3} placeholder="Ce que vous proposez, votre ambiance…" className={`${field} resize-none`} />
        </label>
        <div>
          <span className={label}>Pour qui ? Centres d’intérêt de vos clients</span>
          <TagPicker value={f.tags} onChange={set('tags')} suggestions={INTERESTS} max={15} placeholder="Autre centre d’intérêt…" />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block sm:col-span-3">
            <span className={label}>Adresse</span>
            <input value={f.address} onChange={set('address')} maxLength={160} placeholder="Rue, quartier…" className={field} />
          </label>
          <label className="block">
            <span className={label}>Ville</span>
            <input value={f.city} onChange={set('city')} maxLength={60} className={field} />
          </label>
          <label className="block">
            <span className={label}>Pays</span>
            <input value={f.country} onChange={set('country')} maxLength={60} className={field} />
          </label>
          <label className="block">
            <span className={label}>Devise des prix</span>
            <select value={f.currency} onChange={set('currency')} className={field}>
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </label>
        </div>

        <div>
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-fg">Position sur la carte</span>
            <span className="text-xs text-muted">Touchez la carte pour placer l’épingle.</span>
            <span className="ml-auto flex gap-2">
              <button type="button" onClick={locate} className="flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-xs font-medium text-fg hover:border-primary">
                {locating ? <KiffLoader size={13} /> : <LocateFixed size={13} />} Ma position
              </button>
              {f.lat != null && (
                <button type="button" onClick={() => setF((s) => ({ ...s, lat: null, lng: null }))} className="flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-xs font-medium text-fg hover:border-red-400">
                  <Trash2 size={13} /> Retirer
                </button>
              )}
            </span>
          </div>
          <BusinessMap points={point} selectedId={point.length ? 'here' : null} onPick={(p) => setF((s) => ({ ...s, lat: p.lat, lng: p.lng }))} className="h-56" />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className={label}>Téléphone</span>
            <input value={f.phone} onChange={set('phone')} maxLength={30} inputMode="tel" placeholder="+225 07 00 00 00" className={field} />
          </label>
          <label className="block">
            <span className={label}>Site web</span>
            <input value={f.website} onChange={set('website')} maxLength={160} inputMode="url" placeholder="https://…" className={field} />
          </label>
        </div>
        <label className="block">
          <span className={label}>Horaires</span>
          <textarea value={f.hours} onChange={set('hours')} maxLength={300} rows={2} placeholder="Lun–Sam 11 h–23 h, dimanche fermé" className={`${field} resize-none`} />
        </label>

        {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
        <button type="submit" disabled={busy} className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-on-primary disabled:opacity-60">
          {busy && <KiffLoader size={16} />} {business ? 'Enregistrer' : 'Créer la page'}
        </button>
      </form>
    </Modal>
  )
}
