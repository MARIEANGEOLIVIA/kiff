import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Eye, EyeOff, Lock } from 'lucide-react'
import KiffLoader from '../components/ui/KiffLoader'
import AuthLayout from '../components/auth/AuthLayout'
import { ErrorAlert, Field } from '../components/auth/FormField'
import PasswordStrength from '../components/auth/PasswordStrength'
import { borderFor, inputClass } from '../lib/formStyles'
import { PASSWORD_RULES } from '../lib/passwordRules'
import { resetPassword } from '../lib/auth'

const schema = z
  .object({
    password: z
      .string()
      .max(128, '128 caractères maximum.')
      .refine((v) => PASSWORD_RULES.every((r) => r.test(v)), 'Le mot de passe ne respecte pas toutes les règles ci-dessous.'),
    confirmPassword: z.string().min(1, 'Confirmez votre mot de passe.'),
  })
  .refine((d) => d.password === d.confirmPassword, { path: ['confirmPassword'], message: 'Les mots de passe ne correspondent pas.' })

/** Lien reçu par email (?token=…) : choix du nouveau mot de passe, puis retour à la connexion. */
export default function ResetPassword() {
  const navigate = useNavigate()
  const token = useSearchParams()[0].get('token') ?? ''
  const [show, setShow] = useState(false)
  const [serverError, setServerError] = useState('')
  const [expired, setExpired] = useState(!token)
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema), defaultValues: { password: '', confirmPassword: '' }, mode: 'onTouched' })
  const password = useWatch({ control, name: 'password' }) ?? ''

  const onSubmit = async ({ password: value }) => {
    setServerError('')
    try {
      await resetPassword(token, value)
      navigate('/login?reset=1', { replace: true })
    } catch (err) {
      if (err?.status === 400 && /lien/i.test(err.message ?? '')) setExpired(true)
      else setServerError(err?.message || 'Une erreur est survenue. Réessayez.')
    }
  }

  return (
    <AuthLayout title="Nouveau mot de passe" headline="Un nouveau mot de passe, et c’est reparti." video="/videos/auth-friends.mp4" fit>
      <div className="mx-auto my-auto w-full max-w-[400px] py-4">
        {expired ? (
          <div className="text-center" role="alert">
            <h1 className="text-2xl font-bold text-fg">Lien expiré ou déjà utilisé</h1>
            <p className="mt-2 text-muted">Ce lien de réinitialisation n’est plus valable. Il dure 1 heure et ne sert qu’une fois.</p>
            <Link
              to="/forgot-password"
              className="mt-6 inline-flex h-12 items-center justify-center rounded-xl bg-primary px-6 font-semibold text-on-primary shadow-lg shadow-glow"
            >
              Recevoir un nouveau lien
            </Link>
          </div>
        ) : (
          <>
            <h1 className="text-2xl font-bold text-fg">Choisissez un nouveau mot de passe</h1>
            <p className="mt-2 text-muted">Vous serez déconnecté·e de tous vos appareils, puis vous vous reconnecterez avec ce mot de passe.</p>

            <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 space-y-4">
              <div>
                <Field id="password" label="Nouveau mot de passe" icon={Lock} error={errors.password?.message}>
                  <input
                    id="password"
                    type={show ? 'text' : 'password'}
                    autoComplete="new-password"
                    autoFocus
                    placeholder="Nouveau mot de passe"
                    aria-invalid={Boolean(errors.password)}
                    aria-describedby={errors.password ? 'password-error' : undefined}
                    className={`${inputClass} pr-12 ${borderFor(errors.password)}`}
                    {...register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShow((v) => !v)}
                    aria-label={show ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                    className="absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-lg text-muted transition hover:bg-surface-strong hover:text-fg"
                  >
                    {show ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </Field>
                <PasswordStrength value={password} />
              </div>

              <Field id="confirmPassword" label="Confirmer le mot de passe" icon={Lock} error={errors.confirmPassword?.message}>
                <input
                  id="confirmPassword"
                  type={show ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Retapez le mot de passe"
                  aria-invalid={Boolean(errors.confirmPassword)}
                  aria-describedby={errors.confirmPassword ? 'confirmPassword-error' : undefined}
                  className={`${inputClass} ${borderFor(errors.confirmPassword)}`}
                  {...register('confirmPassword')}
                />
              </Field>

              <ErrorAlert message={serverError} />

              <button
                type="submit"
                disabled={isSubmitting}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-on-primary shadow-lg shadow-glow transition hover:-translate-y-0.5 disabled:translate-y-0 disabled:opacity-70"
              >
                {isSubmitting && <KiffLoader size={18} />}
                {isSubmitting ? 'Enregistrement…' : 'Enregistrer le mot de passe'}
              </button>
            </form>
          </>
        )}
      </div>
    </AuthLayout>
  )
}
