import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { motion } from 'motion/react'
import { ArrowLeft, Mail, MailCheck } from 'lucide-react'
import KiffLoader from '../components/ui/KiffLoader'
import AuthLayout from '../components/auth/AuthLayout'
import { ErrorAlert, Field } from '../components/auth/FormField'
import { borderFor, inputClass } from '../lib/formStyles'
import { requestPasswordReset } from '../lib/auth'

const schema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, 'Entrez votre adresse email.')
    .refine((v) => z.email().safeParse(v).success, 'Adresse email invalide.'),
})

/** « Mot de passe oublié » : l'adresse du compte reçoit un lien pour choisir un nouveau mot de passe. */
export default function ForgotPassword() {
  const [sentTo, setSentTo] = useState('')
  const [serverError, setServerError] = useState('')
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema), defaultValues: { email: '' }, mode: 'onTouched' })

  const onSubmit = async ({ email }) => {
    setServerError('')
    try {
      await requestPasswordReset(email)
      setSentTo(email)
    } catch (err) {
      setServerError(err?.status === 429 ? 'Trop de demandes. Patientez une minute puis réessayez.' : err?.message || 'Envoi impossible. Réessayez.')
    }
  }

  return (
    <AuthLayout title="Mot de passe oublié" headline="Un oubli, ça arrive. On vous aide à revenir." video="/videos/auth-friends.mp4" fit>
      <div className="mx-auto my-auto w-full max-w-[400px] py-4">
        <Link to="/login" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted transition hover:text-fg">
          <ArrowLeft size={16} /> Retour à la connexion
        </Link>

        {sentTo ? (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mt-8 text-center" role="status">
            <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-primary/15 text-primary">
              <MailCheck size={30} />
            </span>
            <h1 className="mt-5 text-2xl font-bold text-fg">Vérifiez vos emails</h1>
            <p className="mt-2 text-muted">
              Si un compte Kiff utilise <strong className="text-fg">{sentTo}</strong>, un lien pour choisir un nouveau mot de passe vient d’y être envoyé.
            </p>
            <p className="mt-3 text-sm text-muted">Le lien est valable 1 heure. Pensez à regarder dans les spams.</p>
            <button
              type="button"
              onClick={() => setSentTo('')}
              className="mt-6 text-sm font-semibold text-primary hover:underline"
            >
              Utiliser une autre adresse
            </button>
          </motion.div>
        ) : (
          <>
            <h1 className="mt-6 text-2xl font-bold text-fg">Mot de passe oublié ?</h1>
            <p className="mt-2 text-muted">Entrez l’adresse email de votre compte : nous vous enverrons un lien pour en choisir un nouveau.</p>

            <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 space-y-4">
              <Field id="email" label="Adresse email" icon={Mail} error={errors.email?.message}>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  autoFocus
                  placeholder="vous@exemple.com"
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? 'email-error' : undefined}
                  className={`${inputClass} ${borderFor(errors.email)}`}
                  {...register('email')}
                />
              </Field>

              <ErrorAlert message={serverError} />

              <button
                type="submit"
                disabled={isSubmitting}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-on-primary shadow-lg shadow-glow transition hover:-translate-y-0.5 disabled:translate-y-0 disabled:opacity-70"
              >
                {isSubmitting && <KiffLoader size={18} />}
                {isSubmitting ? 'Envoi…' : 'Envoyer le lien'}
              </button>
            </form>
          </>
        )}
      </div>
    </AuthLayout>
  )
}
