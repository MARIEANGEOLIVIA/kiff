import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowRight, AtSign, CalendarDays, Check, Eye, EyeOff, Lock, Mail, MailCheck, User, X } from 'lucide-react'
import KiffLoader from '../components/ui/KiffLoader'
import AuthLayout from '../components/auth/AuthLayout'
import { ErrorAlert, Field } from '../components/auth/FormField'
import { GoogleButton } from '../components/auth/SocialButtons'
import { borderFor, inputClass } from '../lib/formStyles'
import { loginWithGoogle, registerAccount, resendVerification } from '../lib/auth'
import { SCENES } from '../lib/people'

/** Âge minimum imposé par le cahier des charges (section 5.1). */
const MIN_AGE = 13
const NAME_RE = /^\p{L}[\p{L}' -]*$/u

function ageFrom(isoDate) {
  const d = new Date(`${isoDate}T00:00:00`)
  if (Number.isNaN(d.getTime())) return Number.NaN
  const now = new Date()
  let age = now.getFullYear() - d.getFullYear()
  const m = now.getMonth() - d.getMonth()
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age -= 1
  return age
}

const PASSWORD_RULES = [
  { id: 'length', label: '8 caractères minimum', test: (v) => v.length >= 8 },
  { id: 'upper', label: 'Une majuscule', test: (v) => /[A-Z]/.test(v) },
  { id: 'digit', label: 'Un chiffre', test: (v) => /\d/.test(v) },
  { id: 'special', label: 'Un caractère spécial', test: (v) => /[^A-Za-z0-9]/.test(v) },
]

const name = (label) =>
  z
    .string()
    .trim()
    .min(1, `Entrez votre ${label}.`)
    .max(50, '50 caractères maximum.')
    .regex(NAME_RE, `${label[0].toUpperCase()}${label.slice(1)} invalide : lettres, espaces, apostrophes et tirets uniquement.`)

const registerSchema = z
  .object({
    firstName: name('prénom'),
    lastName: name('nom'),
    username: z
      .string()
      .trim()
      .toLowerCase()
      .min(3, '3 caractères minimum.')
      .max(30, '30 caractères maximum.')
      .regex(/^[a-z0-9._]+$/, 'Lettres minuscules, chiffres, point et tiret bas uniquement.'),
    birthDate: z
      .string()
      .min(1, 'Entrez votre date de naissance.')
      .refine((v) => {
        const age = ageFrom(v)
        return !Number.isNaN(age) && age >= 0 && age <= 120
      }, 'Date de naissance invalide.')
      .refine((v) => ageFrom(v) >= MIN_AGE, `Vous devez avoir au moins ${MIN_AGE} ans pour vous inscrire.`),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .min(1, 'Entrez votre adresse email.')
      .refine((v) => z.email().safeParse(v).success, 'Adresse email invalide.'),
    password: z
      .string()
      .max(128, '128 caractères maximum.')
      .refine((v) => PASSWORD_RULES.every((r) => r.test(v)), 'Le mot de passe ne respecte pas toutes les règles ci-dessous.'),
    confirmPassword: z.string().min(1, 'Confirmez votre mot de passe.'),
    acceptTerms: z.literal(true, { error: 'Vous devez accepter les conditions pour créer un compte.' }),
  })
  .refine((d) => d.password === d.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Les mots de passe ne correspondent pas.',
  })

const STEPS = [
  { title: 'Qui êtes-vous ?', fields: ['firstName', 'lastName', 'username', 'birthDate'] },
  { title: 'Votre compte', fields: ['email', 'password', 'confirmPassword', 'acceptTerms'] },
]

const STRENGTH = [
  { label: 'Très faible', color: 'bg-red-500' },
  { label: 'Faible', color: 'bg-orange-500' },
  { label: 'Moyen', color: 'bg-amber-400' },
  { label: 'Bon', color: 'bg-primary' },
  { label: 'Excellent', color: 'bg-emerald-500' },
]

function PasswordStrength({ value }) {
  const passed = PASSWORD_RULES.filter((r) => r.test(value)).length
  const score = value ? Math.min(4, passed + (value.length >= 12 && passed === 4 ? 1 : 0) - (passed === 4 ? 1 : 0)) : -1
  const level = score >= 0 ? STRENGTH[score] : null

  return (
    <div className="mt-2.5" aria-live="polite">
      <div className="flex gap-1.5">
        {STRENGTH.slice(0, 4).map((_, i) => (
          <span key={i} className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
            <motion.span
              className={`block h-full ${level?.color ?? ''}`}
              initial={false}
              animate={{ width: score >= i ? '100%' : '0%' }}
              transition={{ duration: 0.3 }}
            />
          </span>
        ))}
      </div>
      {level && <p className="mt-1.5 text-xs text-muted">Sécurité : <span className="font-semibold text-fg">{level.label}</span></p>}
      <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1">
        {PASSWORD_RULES.map((r) => {
          const ok = r.test(value)
          return (
            <li key={r.id} className={`flex items-center gap-1.5 text-xs transition-colors ${ok ? 'text-emerald-500' : 'text-muted'}`}>
              {ok ? <Check size={13} aria-hidden="true" /> : <X size={13} aria-hidden="true" />}
              {r.label}
              <span className="sr-only">{ok ? ' : respecté' : ' : manquant'}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function VerifyEmail({ email }) {
  const [resend, setResend] = useState('idle') // idle | sending | sent | error
  const onResend = async () => {
    setResend('sending')
    try {
      await resendVerification(email)
      setResend('sent')
    } catch {
      setResend('error')
    }
  }
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      className="mx-auto my-auto w-full max-w-[420px] py-10 text-center"
    >
      <motion.span
        initial={{ scale: 0, rotate: -20 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 200, damping: 14, delay: 0.1 }}
        className="mx-auto grid h-20 w-20 place-items-center rounded-3xl bg-primary text-on-primary shadow-xl shadow-glow"
      >
        <MailCheck size={36} />
      </motion.span>
      <h1 className="mt-8 font-display text-3xl font-bold">Vérifiez votre boîte mail</h1>
      <p className="mt-3 text-muted">
        Nous avons envoyé un lien de confirmation à <strong className="text-fg">{email}</strong>. Il est valable 24 heures.
      </p>
      <p className="mt-2 text-sm text-muted">Rien reçu ? Pensez à regarder dans vos courriers indésirables.</p>
      <button type="button" onClick={onResend} disabled={resend === 'sending' || resend === 'sent'} className="mt-3 text-sm font-semibold text-primary hover:underline disabled:opacity-60" aria-live="polite">
        {resend === 'sent' ? 'Email renvoyé ✓' : resend === 'error' ? 'Échec, réessayer' : resend === 'sending' ? 'Envoi…' : 'Renvoyer l’email'}
      </button>
      <Link
        to="/login"
        className="mt-8 inline-flex h-12 items-center justify-center rounded-xl bg-primary px-6 font-semibold text-on-primary shadow-lg shadow-glow transition hover:-translate-y-0.5"
      >
        Aller à la connexion
      </Link>
    </motion.div>
  )
}

export default function Register() {
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const [showPassword, setShowPassword] = useState(false)
  const [serverError, setServerError] = useState('')
  const [registeredEmail, setRegisteredEmail] = useState('')

  const {
    register,
    handleSubmit,
    trigger,
    control,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      username: '',
      birthDate: '',
      email: '',
      password: '',
      confirmPassword: '',
      acceptTerms: false,
    },
    mode: 'onTouched',
  })

  const password = useWatch({ control, name: 'password' }) ?? ''
  const today = new Date().toISOString().slice(0, 10)

  const next = async () => {
    if (await trigger(STEPS[0].fields, { shouldFocus: true })) setStep(1)
  }

  const onSubmit = async (values) => {
    setServerError('')
    try {
      await registerAccount({ ...values, confirmPassword: undefined })
      setRegisteredEmail(values.email)
    } catch (err) {
      setServerError(err?.message || 'Une erreur est survenue.')
    }
  }

  const social = async (fn) => {
    setServerError('')
    try {
      await fn()
      navigate('/home', { replace: true })
    } catch (err) {
      setServerError(err?.message || 'Une erreur est survenue.')
    }
  }

  const a11y = (field) => ({
    'aria-invalid': Boolean(errors[field]),
    'aria-describedby': errors[field] ? `${field}-error` : undefined,
  })

  return (
    <AuthLayout title="Créer un compte" headline="Rejoignez la communauté Kiff." photo={SCENES.crew} video="/videos/register-crew.mp4">
      {registeredEmail ? (
        <VerifyEmail email={registeredEmail} />
      ) : (
        <div className="mx-auto my-auto w-full max-w-[420px] py-10">
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
            <h1 className="font-display text-3xl font-bold leading-tight tracking-tight sm:text-[2.2rem]">Créer un compte</h1>
            <p className="mt-2 text-muted">Gratuit, en moins d’une minute.</p>
          </motion.div>

          {/* Progression */}
          <div className="mt-6">
            <div className="flex items-center justify-between text-xs font-medium text-muted">
              <span>
                Étape {step + 1} sur {STEPS.length} · <span className="text-fg">{STEPS[step].title}</span>
              </span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={1} aria-valuemax={2} aria-valuenow={step + 1}>
              <motion.div className="h-full rounded-full bg-primary" animate={{ width: `${((step + 1) / STEPS.length) * 100}%` }} />
            </div>
          </div>

          {step === 0 && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <div className="mt-7 space-y-3">
                <GoogleButton signup onCredential={(c) => social(() => loginWithGoogle(c))} onError={setServerError} />
              </div>
              <div className="my-6 flex items-center gap-4 text-xs uppercase tracking-wider text-muted">
                <span className="h-px flex-1 bg-line" />
                ou avec votre email
                <span className="h-px flex-1 bg-line" />
              </div>
            </motion.div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} noValidate className={step === 1 ? 'mt-7' : ''}>
            <AnimatePresence mode="wait" initial={false}>
              {step === 0 ? (
                <motion.div
                  key="step-0"
                  initial={{ opacity: 0, x: -30 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -30 }}
                  transition={{ duration: 0.25 }}
                  className="space-y-5"
                >
                  <div className="grid gap-5 sm:grid-cols-2">
                    <Field id="firstName" label="Prénom" icon={User} error={errors.firstName?.message}>
                      <input id="firstName" autoComplete="given-name" placeholder="Aminata" className={`${inputClass} ${borderFor(errors.firstName)}`} {...a11y('firstName')} {...register('firstName')} />
                    </Field>
                    <Field id="lastName" label="Nom" icon={User} error={errors.lastName?.message}>
                      <input id="lastName" autoComplete="family-name" placeholder="Diallo" className={`${inputClass} ${borderFor(errors.lastName)}`} {...a11y('lastName')} {...register('lastName')} />
                    </Field>
                  </div>
                  <Field id="username" label="Nom d’utilisateur" icon={AtSign} error={errors.username?.message} hint="Visible par tous : kiff.app/u/votre-nom">
                    <input
                      id="username"
                      autoComplete="username"
                      autoCapitalize="none"
                      spellCheck={false}
                      placeholder="aminata.d"
                      className={`${inputClass} ${borderFor(errors.username)}`}
                      {...a11y('username')}
                      {...register('username')}
                    />
                  </Field>
                  <Field id="birthDate" label="Date de naissance" icon={CalendarDays} error={errors.birthDate?.message} hint={`Vous devez avoir au moins ${MIN_AGE} ans. Elle n’est pas affichée publiquement.`}>
                    <input id="birthDate" type="date" min="1900-01-01" max={today} autoComplete="bday" className={`${inputClass} ${borderFor(errors.birthDate)}`} {...a11y('birthDate')} {...register('birthDate')} />
                  </Field>
                  <button
                    type="button"
                    onClick={next}
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-on-primary shadow-lg shadow-glow transition hover:-translate-y-0.5"
                  >
                    Continuer <ArrowRight size={18} />
                  </button>
                </motion.div>
              ) : (
                <motion.div
                  key="step-1"
                  initial={{ opacity: 0, x: 30 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 30 }}
                  transition={{ duration: 0.25 }}
                  className="space-y-5"
                >
                  <Field id="email" label="Adresse email" icon={Mail} error={errors.email?.message}>
                    <input id="email" type="email" autoComplete="email" placeholder="vous@exemple.com" className={`${inputClass} ${borderFor(errors.email)}`} {...a11y('email')} {...register('email')} />
                  </Field>
                  <div>
                    <Field id="password" label="Mot de passe" icon={Lock} error={errors.password?.message}>
                      <input
                        id="password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        placeholder="Créez un mot de passe"
                        className={`${inputClass} pr-12 ${borderFor(errors.password)}`}
                        {...a11y('password')}
                        {...register('password')}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                        className="absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-lg text-muted transition hover:bg-surface-strong hover:text-fg"
                      >
                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </Field>
                    <PasswordStrength value={password} />
                  </div>
                  <Field id="confirmPassword" label="Confirmer le mot de passe" icon={Lock} error={errors.confirmPassword?.message}>
                    <input
                      id="confirmPassword"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      placeholder="Retapez le mot de passe"
                      className={`${inputClass} ${borderFor(errors.confirmPassword)}`}
                      {...a11y('confirmPassword')}
                      {...register('confirmPassword')}
                    />
                  </Field>
                  <div>
                    <label className="flex cursor-pointer items-start gap-2.5 text-sm text-fg">
                      <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[var(--primary)]" {...a11y('acceptTerms')} {...register('acceptTerms')} />
                      <span>
                        J’accepte les{' '}
                        <Link to="/terms" className="font-medium text-primary underline">Conditions d’utilisation</Link> et la{' '}
                        <Link to="/privacy" className="font-medium text-primary underline">Politique de confidentialité</Link>.
                      </span>
                    </label>
                    {errors.acceptTerms && (
                      <p id="acceptTerms-error" role="alert" className="mt-1.5 text-sm text-red-500">
                        {errors.acceptTerms.message}
                      </p>
                    )}
                  </div>

                  <ErrorAlert message={serverError} />

                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => setStep(0)}
                      className="flex h-12 items-center justify-center gap-1.5 rounded-xl border border-line px-4 font-medium text-fg transition hover:bg-surface"
                    >
                      <ArrowLeft size={18} /> Retour
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-on-primary shadow-lg shadow-glow transition hover:-translate-y-0.5 disabled:translate-y-0 disabled:opacity-70"
                    >
                      {isSubmitting && <KiffLoader size={18} />}
                      {isSubmitting ? 'Création…' : 'Créer mon compte'}
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            {step === 0 && <div className="mt-4"><ErrorAlert message={serverError} /></div>}
          </form>

          <p className="mt-8 text-center text-sm text-muted">
            Déjà un compte ?{' '}
            <Link to="/login" className="font-semibold text-primary hover:underline">
              Se connecter
            </Link>
          </p>
        </div>
      )}
    </AuthLayout>
  )
}
