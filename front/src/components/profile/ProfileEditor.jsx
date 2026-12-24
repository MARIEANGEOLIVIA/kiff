import { useState } from 'react'
import { Briefcase, Heart, Languages, Lock, MapPin, Plus, Sparkles, User, X } from 'lucide-react'
import Modal from '../ui/Modal'
import { HANDLE_RE, handleTaken, updateProfile } from '../../lib/store'
import { toast } from '../../lib/toast'
import { GENDERS, INTERESTS, LANGUAGES, RELATIONSHIPS, VISIBILITY } from '../../lib/profileOptions'

const BIO_MAX = 160
const MIN_AGE = 13

const field = 'w-full rounded-xl border bg-surface px-4 py-2.5 text-sm text-fg outline-none ring-primary/40 placeholder:text-muted/70 focus:ring-2'

function Section({ icon: Icon, title, children }) {
  return (
    <fieldset className="space-y-4 rounded-2xl border border-line p-4">
      <legend className="flex items-center gap-2 px-1 text-sm font-semibold text-fg">
        <Icon size={16} className="text-primary" /> {title}
      </legend>
      {children}
    </fieldset>
  )
}

function Input({ label, error, hint, children }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-fg">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-xs text-red-500">{error}</span> : hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  )
}

/** Sélecteur « qui peut voir » pour une info sensible. */
function Visibility({ value, onChange, label }) {
  return (
    <label className="mt-1.5 flex items-center gap-2 text-xs text-muted">
      <span className="sr-only">Qui peut voir : {label}</span>
      <Lock size={12} aria-hidden="true" /> Visible par
      <select value={value} onChange={(e) => onChange(e.target.value)} className="rounded-lg border border-line bg-surface px-2 py-1 text-xs text-fg outline-none">
        {VISIBILITY.map((v) => (
          <option key={v.id} value={v.id}>{v.label}</option>
        ))}
      </select>
    </label>
  )
}

/** Choix multiples sous forme de pastilles + saisie libre. */
export function TagPicker({ value, onChange, suggestions, max, placeholder }) {
  const [custom, setCustom] = useState('')
  const toggle = (t) => onChange(value.includes(t) ? value.filter((v) => v !== t) : value.length >= max ? value : [...value, t])
  const add = () => {
    const t = custom.trim()
    if (t && !value.some((v) => v.toLowerCase() === t.toLowerCase()) && value.length < max) onChange([...value, t.slice(0, 30)])
    setCustom('')
  }
  const all = [...value.filter((v) => !suggestions.includes(v)), ...suggestions]

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {all.map((t) => {
          const on = value.includes(t)
          return (
            <button
              key={t}
              type="button"
              onClick={() => toggle(t)}
              aria-pressed={on}
              disabled={!on && value.length >= max}
              className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium transition disabled:opacity-40 ${
                on ? 'bg-primary text-on-primary' : 'border border-line text-fg hover:border-primary'
              }`}
            >
              {t} {on && <X size={12} aria-hidden="true" />}
            </button>
          )
        })}
      </div>
      <div className="mt-3 flex gap-2">
        <input
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              add()
            }
          }}
          placeholder={placeholder}
          maxLength={30}
          className={`${field} border-line`}
        />
        <button type="button" onClick={add} aria-label="Ajouter" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-surface-strong text-fg hover:bg-primary/15">
          <Plus size={18} />
        </button>
      </div>
      <p className="mt-1 text-xs text-muted">{value.length}/{max} sélectionné{value.length > 1 ? 's' : ''}</p>
    </div>
  )
}

function age(birthDate) {
  const b = new Date(birthDate)
  const now = new Date()
  let a = now.getFullYear() - b.getFullYear()
  if (now.getMonth() < b.getMonth() || (now.getMonth() === b.getMonth() && now.getDate() < b.getDate())) a -= 1
  return a
}

function EditorForm({ profile, onDone }) {
  const [f, setF] = useState(profile)
  const [errors, setErrors] = useState({})
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e?.target ? e.target.value : e }))
  const setVis = (k) => (v) => setF((p) => ({ ...p, visibility: { ...p.visibility, [k]: v } }))
  const border = (k) => (errors[k] ? 'border-red-400' : 'border-line')

  const submit = async (e) => {
    e.preventDefault()
    const handle = f.handle.trim().toLowerCase()
    const next = {}
    if (!f.firstName.trim()) next.firstName = 'Entrez votre prénom.'
    if (!f.lastName.trim()) next.lastName = 'Entrez votre nom.'
    if (!HANDLE_RE.test(handle)) next.handle = '3 à 30 caractères : lettres minuscules, chiffres, points ou tirets bas.'
    else if (handleTaken(handle)) next.handle = 'Ce nom d’utilisateur est déjà pris.'
    if (f.bio.length > BIO_MAX) next.bio = `${BIO_MAX} caractères maximum.`
    if (f.birthDate) {
      if (new Date(f.birthDate) > new Date()) next.birthDate = 'La date ne peut pas être dans le futur.'
      else if (age(f.birthDate) < MIN_AGE) next.birthDate = `Vous devez avoir au moins ${MIN_AGE} ans.`
    }
    let website = f.website.trim()
    if (website) {
      if (!/^https?:\/\//i.test(website)) website = `https://${website}`
      try {
        const u = new URL(website)
        if (!u.hostname.includes('.')) throw new Error()
      } catch {
        next.website = 'Adresse web invalide (ex. monsite.com).'
      }
    }
    setErrors(next)
    if (Object.keys(next).length) {
      document.getElementById(`pf-${Object.keys(next)[0]}`)?.focus()
      return
    }
    try {
      await updateProfile({
        ...f,
        firstName: f.firstName.trim(),
        lastName: f.lastName.trim(),
        handle,
        bio: f.bio.trim(),
        city: f.city.trim(),
        country: f.country.trim(),
        hometown: f.hometown.trim(),
        pronouns: f.pronouns.trim(),
        jobTitle: f.jobTitle.trim(),
        work: f.work.trim(),
        school: f.school.trim(),
        website,
      })
      toast('Profil mis à jour')
      onDone()
    } catch (err) {
      setErrors({ form: err.message })
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <Section icon={User} title="Identité">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Prénom" error={errors.firstName}>
            <input id="pf-firstName" value={f.firstName} onChange={set('firstName')} maxLength={40} autoComplete="given-name" className={`${field} ${border('firstName')}`} />
          </Input>
          <Input label="Nom" error={errors.lastName}>
            <input id="pf-lastName" value={f.lastName} onChange={set('lastName')} maxLength={40} autoComplete="family-name" className={`${field} ${border('lastName')}`} />
          </Input>
        </div>
        <Input label="Nom d’utilisateur" error={errors.handle} hint={`kiff.app/u/${f.handle || 'votre-nom'}`}>
          <div className="relative">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm text-muted">@</span>
            <input id="pf-handle" value={f.handle} onChange={set('handle')} maxLength={30} autoCapitalize="none" className={`${field} pl-8 ${border('handle')}`} />
          </div>
        </Input>
        <Input label="Bio" error={errors.bio}>
          <textarea id="pf-bio" value={f.bio} onChange={set('bio')} rows={3} maxLength={BIO_MAX} placeholder="Quelques mots sur vous…" className={`${field} resize-none ${border('bio')}`} />
          <span className="mt-1 block text-right text-xs text-muted">{f.bio.length}/{BIO_MAX}</span>
        </Input>
      </Section>

      <Section icon={MapPin} title="Où vous vivez">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Ville">
            <input value={f.city} onChange={set('city')} maxLength={60} autoComplete="address-level2" className={`${field} border-line`} />
          </Input>
          <Input label="Pays">
            <input value={f.country} onChange={set('country')} maxLength={60} autoComplete="country-name" className={`${field} border-line`} />
          </Input>
        </div>
        <div>
          <Input label="Ville d’origine">
            <input value={f.hometown} onChange={set('hometown')} maxLength={60} placeholder="Ex. Mombasa, Kenya" className={`${field} border-line`} />
          </Input>
          <Visibility label="ville d’origine" value={f.visibility.hometown} onChange={setVis('hometown')} />
        </div>
      </Section>

      <Section icon={Heart} title="Informations personnelles">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Input label="Date de naissance" error={errors.birthDate}>
              <input id="pf-birthDate" type="date" value={f.birthDate} onChange={set('birthDate')} className={`${field} ${border('birthDate')}`} />
            </Input>
            <Visibility label="date de naissance" value={f.visibility.birthDate} onChange={setVis('birthDate')} />
          </div>
          <div>
            <Input label="Genre">
              <select value={f.gender} onChange={set('gender')} className={`${field} border-line`}>
                <option value="">Non renseigné</option>
                {GENDERS.map((g) => <option key={g}>{g}</option>)}
              </select>
            </Input>
            <Visibility label="genre" value={f.visibility.gender} onChange={setVis('gender')} />
          </div>
          <Input label="Pronoms" hint="Ex. elle, il, iel">
            <input value={f.pronouns} onChange={set('pronouns')} maxLength={30} className={`${field} border-line`} />
          </Input>
          <div>
            <Input label="Situation amoureuse">
              <select value={f.relationship} onChange={set('relationship')} className={`${field} border-line`}>
                <option value="">Non renseignée</option>
                {RELATIONSHIPS.map((r) => <option key={r}>{r}</option>)}
              </select>
            </Input>
            <Visibility label="situation amoureuse" value={f.visibility.relationship} onChange={setVis('relationship')} />
          </div>
        </div>
      </Section>

      <Section icon={Briefcase} title="Travail et études">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Poste">
            <input value={f.jobTitle} onChange={set('jobTitle')} maxLength={60} placeholder="Ex. Photographe" className={`${field} border-line`} />
          </Input>
          <Input label="Entreprise">
            <input value={f.work} onChange={set('work')} maxLength={60} placeholder="Ex. Studio Mwangi" className={`${field} border-line`} />
          </Input>
        </div>
        <Input label="École ou université">
          <input value={f.school} onChange={set('school')} maxLength={80} placeholder="Ex. Université de Nairobi" className={`${field} border-line`} />
        </Input>
        <Input label="Site web ou portfolio" error={errors.website}>
          <input id="pf-website" type="url" inputMode="url" value={f.website} onChange={set('website')} maxLength={120} placeholder="monsite.com" className={`${field} ${border('website')}`} />
        </Input>
      </Section>

      <Section icon={Languages} title="Langues parlées">
        <TagPicker value={f.languages} onChange={set('languages')} suggestions={LANGUAGES} max={8} placeholder="Autre langue…" />
      </Section>

      <Section icon={Sparkles} title="Centres d’intérêt">
        <TagPicker value={f.interests} onChange={set('interests')} suggestions={INTERESTS} max={10} placeholder="Autre centre d’intérêt…" />
      </Section>

      {errors.form && <p role="alert" className="text-sm text-red-500">{errors.form}</p>}
      <div className="sticky -bottom-6 -mx-6 flex gap-3 border-t border-line bg-bg px-6 py-4">
        <button type="button" onClick={onDone} className="h-11 flex-1 rounded-xl border border-line font-semibold text-fg hover:bg-surface">
          Annuler
        </button>
        <button type="submit" className="h-11 flex-1 rounded-xl bg-primary font-semibold text-on-primary">
          Enregistrer
        </button>
      </div>
    </form>
  )
}

export default function ProfileEditor({ open, onClose, profile }) {
  return (
    <Modal open={open} onClose={onClose} title="Modifier le profil" description="Ces informations aident vos proches à vous retrouver." size="lg">
      <EditorForm profile={profile} onDone={onClose} />
    </Modal>
  )
}
