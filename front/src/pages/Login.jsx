import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { motion } from 'motion/react'
import { AtSign, CheckCircle2, Eye, EyeOff, Lock, Sparkles } from 'lucide-react'
import KiffLoader from '../components/ui/KiffLoader'
import AuthLayout from '../components/auth/AuthLayout'
import { ErrorAlert, Field } from '../components/auth/FormField'
import { GoogleButton } from '../components/auth/SocialButtons'
import { borderFor, inputClass } from '../lib/formStyles'
import { loginWithGoogle, loginWithPassword, resendVerification } from '../lib/auth'
import { DEMO_ACCOUNT, DEMO_ENABLED } from '../lib/demo'

const USERNAME_RE = /^[a-zA-Z0-9._]{3,30}$/

const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, 'Entrez votre email ou votre nom d’utilisateur.')
    .refine((v) => (v.includes('@') ? z.email().safeParse(v).success : USERNAME_RE.test(v)), 'Email ou nom d’utilisateur invalide.'),
  password: z.string().min(1, 'Entrez votre mot de passe.'),
  rememberMe: z.boolean(),
})

const stagger = {
  hidden: {},
  show: { transition: { staggerChildren: 0.07, delayChildren: 0.1 } },
}
const item = {
  hidden: { opacity: 0, y: 18 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] } },
}

export default function Login() {
  const navigate = useNavigate()
  // Retour du lien de vérification envoyé par email : ?verified=1 (ok) ou 0 (lien invalide ou expiré).
  const [params] = useSearchParams()
  const verified = params.get('verified')
  // Retour de la page « nouveau mot de passe ».
  const reset = params.get('reset') === '1'
  const [showPassword, setShowPassword] = useState(false)
  const [serverError, setServerError] = useState('')
  const [socialLoading, setSocialLoading] = useState(false)
  // Compte pas encore activé (403) : email à qui renvoyer le lien de confirmation.
  const [unverified, setUnverified] = useState(null)
  const [resent, setResent] = useState(false)

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { identifier: '', password: '', rememberMe: true },
    mode: 'onTouched',
  })

  const run = async (fn) => {
    setServerError('')
    try {
      await fn()
      // Connecté : direction le fil d'actualité (un nouveau compte y voit sa liste « profil à compléter »).
      navigate('/home', { replace: true })
    } catch (err) {
      setServerError(err?.message || 'Une erreur est survenue.')
    }
  }

  const onSubmit = (values) =>
    run(async () => {
      setUnverified(null)
      try {
        return await loginWithPassword(values)
      } catch (err) {
        if (err?.status === 403 && values.identifier.includes('@')) {
          setUnverified(values.identifier.trim().toLowerCase())
          setResent(false)
        }
        throw err
      }
    })

  const onGoogle = async (credential) => {
    setSocialLoading(true)
    await run(() => loginWithGoogle(credential))
    setSocialLoading(false)
  }

  const busy = isSubmitting || socialLoading

  // Remplit le formulaire avec le compte démo puis le soumet (validation comprise).
  const fillDemo = () => {
    setValue('identifier', DEMO_ACCOUNT.email, { shouldValidate: true })
    setValue('password', DEMO_ACCOUNT.password, { shouldValidate: true })
    handleSubmit(onSubmit)()
  }

  return (
    <AuthLayout title="Se connecter" headline="Vos proches vous attendent sur Kiff." video="/videos/auth-friends.mp4" fit>
      <motion.div variants={stagger} initial="hidden" animate="show" className="mx-auto my-auto w-full max-w-[400px] py-4">
        <h1 className="sr-only">Se connecter</h1>
        <motion.p variants={item} className="text-muted">
          Connectez-vous pour retrouver vos proches.
        </motion.p>

        {verified === '1' && (
          <motion.p variants={item} role="status" className="mt-5 flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-400/10 p-3 text-sm text-fg">
            <CheckCircle2 size={18} className="shrink-0 text-emerald-500" aria-hidden="true" /> Adresse email confirmée : vous pouvez vous connecter.
          </motion.p>
        )}
        {reset && (
          <motion.p variants={item} role="status" className="mt-5 flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-400/10 p-3 text-sm text-fg">
            <CheckCircle2 size={18} className="shrink-0 text-emerald-500" aria-hidden="true" /> Mot de passe modifié : connectez-vous avec le nouveau.
          </motion.p>
        )}
        {verified === '0' && (
          <motion.p variants={item} role="alert" className="mt-5 rounded-xl border border-red-400/40 bg-red-400/10 p-3 text-sm text-fg">
            Ce lien de vérification est invalide ou a expiré. Connectez-vous avec votre email : si le compte n’est pas encore activé, vous pourrez recevoir un nouveau lien.
          </motion.p>
        )}

        {DEMO_ENABLED && (
          <motion.div variants={item} className="mt-5 flex items-center gap-3 rounded-xl border border-primary/25 bg-primary/10 p-3 text-sm">
            <Sparkles size={18} className="shrink-0 text-primary" aria-hidden="true" />
            <p className="flex-1 leading-snug text-fg">
              <span className="font-semibold">Compte démo</span>
              <span className="block text-xs text-muted">
                {DEMO_ACCOUNT.email} · {DEMO_ACCOUNT.password}
              </span>
            </p>
            <button
              type="button"
              onClick={fillDemo}
              disabled={busy}
              className="shrink-0 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-on-primary transition hover:bg-primary-strong disabled:opacity-70"
            >
              Essayer
            </button>
          </motion.div>
        )}

        <motion.div variants={item} className="mt-6 space-y-3">
          <GoogleButton onCredential={onGoogle} onError={setServerError} />
        </motion.div>

        <motion.div variants={item} className="my-5 flex items-center gap-4 text-xs uppercase tracking-wider text-muted">
          <span className="h-px flex-1 bg-line" />
          ou avec votre email
          <span className="h-px flex-1 bg-line" />
        </motion.div>

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          <motion.div variants={item}>
            <Field id="identifier" label="Email ou nom d’utilisateur" icon={AtSign} error={errors.identifier?.message}>
              <input
                id="identifier"
                type="text"
                autoComplete="username"
                placeholder="vous@exemple.com"
                aria-invalid={Boolean(errors.identifier)}
                aria-describedby={errors.identifier ? 'identifier-error' : undefined}
                className={`${inputClass} ${borderFor(errors.identifier)}`}
                {...register('identifier')}
              />
            </Field>
          </motion.div>

          <motion.div variants={item}>
            <Field
              id="password"
              label="Mot de passe"
              icon={Lock}
              error={errors.password?.message}
              action={
                <Link to="/forgot-password" className="text-sm font-medium text-primary hover:underline">
                  Mot de passe oublié ?
                </Link>
              }
            >
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Votre mot de passe"
                aria-invalid={Boolean(errors.password)}
                aria-describedby={errors.password ? 'password-error' : undefined}
                className={`${inputClass} pr-12 ${borderFor(errors.password)}`}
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
          </motion.div>

          <motion.label variants={item} className="flex cursor-pointer select-none items-center gap-2.5 text-sm text-fg">
            <input type="checkbox" className="h-4 w-4 rounded accent-[var(--primary)]" {...register('rememberMe')} />
            Se souvenir de moi
          </motion.label>

          <ErrorAlert message={serverError} />
          {unverified && (
            <button
              type="button"
              disabled={resent}
              onClick={() => resendVerification(unverified).then(() => setResent(true), () => setServerError('Envoi impossible. Réessayez.'))}
              className="text-sm font-semibold text-primary hover:underline disabled:opacity-60"
            >
              {resent ? 'Nouveau lien envoyé ✓' : 'Renvoyer l’email de confirmation'}
            </button>
          )}

          <motion.button
            variants={item}
            type="submit"
            disabled={busy}
            whileTap={{ scale: 0.98 }}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-on-primary shadow-lg shadow-glow transition hover:-translate-y-0.5 disabled:translate-y-0 disabled:opacity-70"
          >
            {isSubmitting && <KiffLoader size={18} />}
            {isSubmitting ? 'Connexion…' : 'Se connecter'}
          </motion.button>
        </form>

        <motion.p variants={item} className="mt-6 text-center text-sm text-muted">
          Pas encore de compte ?{' '}
          <Link to="/register" className="font-semibold text-primary hover:underline">
            Créer un compte
          </Link>
        </motion.p>
      </motion.div>
    </AuthLayout>
  )
}
