import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion, useReducedMotion } from 'motion/react'
import { ArrowLeft, Heart, MessageCircle, UserPlus } from 'lucide-react'
import { Logo } from '../landing/Header'
import Avatar, { AvatarStack } from '../ui/Avatar'
import ThemeToggle from '../ui/ThemeToggle'
import { CROWD, PEOPLE, SCENES } from '../../lib/people'

/**
 * Panneau visuel (desktop) : vidéo (ou photo en repli), notifications flottantes, avatars.
 * La photo sert d'image d'attente de la vidéo : elle doit être celle dont la vidéo est tirée.
 */
function VisualPanel({ headline, photo, video }) {
  const { kwame, amara, aminata } = PEOPLE
  const reduceMotion = useReducedMotion()
  const [videoFailed, setVideoFailed] = useState(false)
  const showVideo = Boolean(video) && !reduceMotion && !videoFailed

  return (
    <aside className="sticky top-3 m-3 hidden h-[calc(100svh-1.5rem)] self-start overflow-hidden rounded-[2rem] lg:block" aria-hidden="true">
      {showVideo ? (
        <video
          src={video}
          poster={photo}
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          onError={() => setVideoFailed(true)}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <motion.img
          src={photo}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
          initial={{ scale: 1.15 }}
          animate={{ scale: [1.15, 1.05, 1.15] }}
          transition={{ duration: 24, repeat: Infinity, ease: 'easeInOut' }}
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-luna-400 via-luna-400/30 to-luna-300/10" />

      {[
        { person: kwame, Icon: Heart, text: 'Kwame a aimé votre photo', cls: 'left-10 top-16', delay: 0.4 },
        { person: amara, Icon: MessageCircle, text: '« On se voit ce soir ? »', cls: 'right-10 top-40', delay: 0.8 },
        { person: aminata, Icon: UserPlus, text: 'Aminata vous suit', cls: 'left-16 top-72', delay: 1.2 },
      ].map(({ person, Icon, text, cls, delay }) => (
        <motion.div
          key={text}
          initial={{ opacity: 0, y: 20, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ delay, type: 'spring', stiffness: 140, damping: 16 }}
          className={`absolute ${cls}`}
        >
          <div
            className="flex items-center gap-3 rounded-2xl border border-white/20 bg-white/15 py-2 pl-2 pr-4 text-sm text-white shadow-2xl backdrop-blur-md"
            style={{ animation: `float-y ${6 + delay * 2}s ease-in-out ${delay}s infinite` }}
          >
            <span className="relative">
              <Avatar person={person} size="h-10 w-10" />
              <span className="absolute -bottom-1 -right-1 grid h-5 w-5 place-items-center rounded-full bg-white text-luna-400">
                <Icon size={11} />
              </span>
            </span>
            {text}
          </div>
        </motion.div>
      ))}

      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3, duration: 0.8 }}
        className="absolute inset-x-10 bottom-10 text-white"
      >
        <p className="font-display text-4xl font-bold leading-tight xl:text-5xl">{headline}</p>
        <div className="mt-6 flex items-center gap-3 text-sm text-luna-50">
          <AvatarStack people={CROWD.slice(0, 6)} size="h-9 w-9" className="[&>img]:border-luna-400" />
          120 000+ membres, de Dakar à Nairobi
        </div>
      </motion.div>
    </aside>
  )
}

/** Mise en page commune connexion / inscription : formulaire à gauche, visuel à droite. */
/** `fit` : la page tient dans la hauteur de l'écran, sans défilement. */
/** `video` : vidéo courte en boucle du panneau visuel (générée à partir de `photo`). */
export default function AuthLayout({ title, headline, photo = SCENES.friends, video, fit = false, children }) {
  useEffect(() => {
    document.title = `${title} · Kiff`
    window.scrollTo(0, 0)
  }, [title])

  return (
    <div className={`grid bg-bg text-fg lg:grid-cols-2 ${fit ? 'h-svh overflow-hidden' : 'min-h-svh'}`}>
      <main className={`flex flex-col px-6 pt-6 sm:px-10 ${fit ? 'h-svh pb-24 lg:pb-6' : 'pb-28'}`}>
        <div className="flex items-center justify-between">
          <Link to="/" aria-label="Kiff, retour à l’accueil">
            <Logo />
          </Link>
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <Link to="/" className="flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm text-muted transition hover:bg-surface hover:text-fg">
              <ArrowLeft size={16} /> Accueil
            </Link>
          </div>
        </div>

        {children}

        <p className="mx-auto max-w-[420px] shrink-0 text-center text-xs text-muted">
          En continuant, vous acceptez nos{' '}
          <Link to="/terms" className="underline hover:text-fg">Conditions d’utilisation</Link> et notre{' '}
          <Link to="/privacy" className="underline hover:text-fg">Politique de confidentialité</Link>.
        </p>
      </main>

      <VisualPanel headline={headline} photo={photo} video={video} />
    </div>
  )
}
