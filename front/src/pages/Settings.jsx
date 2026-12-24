import { useEffect, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import {
  ChevronRight, Eye, EyeOff, Flag, Image, KeyRound, LogOut, Monitor, Moon, Repeat2, Shield, Sun, Trash2, UserCircle, UserX,
} from 'lucide-react'
import PageHeader from '../components/app/PageHeader'
import Avatar from '../components/ui/Avatar'
import Modal from '../components/ui/Modal'
import KiffLoader from '../components/ui/KiffLoader'
import PasswordStrength from '../components/auth/PasswordStrength'
import { apiGet } from '../lib/api'
import { changePassword, deleteAccount, logoutEverywhere } from '../lib/auth'
import { PASSWORD_RULES } from '../lib/passwordRules'
import { loadBlocked, unblockUser } from '../lib/reports'
import { useReport } from '../lib/reportContext'
import { DEFAULT_AVATAR, ME_KEY, person, updateProfile, useDemo } from '../lib/store'
import { useTheme } from '../lib/theme'
import { toast } from '../lib/toast'

/** Bloc de réglages : titre puis lignes séparées. */
function Section({ title, children }) {
  return (
    <section className="mb-6">
      <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-muted">{title}</h2>
      <div className="divide-y divide-line overflow-hidden rounded-[1.25rem] border border-line bg-surface">{children}</div>
    </section>
  )
}

/** Ligne de réglage : lien, bouton, ou contenu libre à droite (`right`). */
function Row({ icon: Icon, label, hint, to, onClick, danger = false, right }) {
  const body = (
    <>
      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${danger ? 'bg-red-500/10 text-red-600' : 'bg-primary/10 text-primary'}`}>
        <Icon size={18} />
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block font-medium ${danger ? 'text-red-600' : 'text-fg'}`}>{label}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
      {right ?? ((to || onClick) && <ChevronRight size={18} className="shrink-0 text-muted" />)}
    </>
  )
  const cls = 'flex w-full items-center gap-3 px-4 py-3 text-left transition'
  if (to) return <Link to={to} className={`${cls} hover:bg-surface-strong`}>{body}</Link>
  if (onClick) return <button type="button" onClick={onClick} className={`${cls} hover:bg-surface-strong`}>{body}</button>
  return <div className={cls}>{body}</div>
}

/** Interrupteur : autoriser les autres membres à partager et republier mes publications, loops et stories. */
function RepostSwitch() {
  const allowed = useDemo((s) => Boolean(s.profile.allowReposts))
  const [busy, setBusy] = useState(false)
  const toggle = async () => {
    setBusy(true)
    try {
      await updateProfile({ allowReposts: !allowed })
      toast(allowed ? 'Partage et republication désactivés' : 'Partage et republication activés')
    } catch (err) {
      toast(err.message, { tone: 'error' })
    } finally {
      setBusy(false)
    }
  }
  return (
    <button
      type="button"
      role="switch"
      aria-checked={allowed}
      aria-label="Autoriser le partage et la republication"
      disabled={busy}
      onClick={toggle}
      className={`relative h-7 w-12 shrink-0 rounded-full transition disabled:opacity-60 ${allowed ? 'bg-primary' : 'bg-surface-strong'}`}
    >
      <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${allowed ? 'left-6' : 'left-1'}`} />
    </button>
  )
}

/** Choix du thème : clair ou sombre. */
function ThemeChoice() {
  const { theme, toggleTheme } = useTheme()
  const options = [
    { id: 'light', label: 'Clair', icon: Sun },
    { id: 'dark', label: 'Sombre', icon: Moon },
  ]
  return (
    <div role="radiogroup" aria-label="Thème" className="flex rounded-full bg-surface-strong p-1">
      {options.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={theme === id}
          onClick={() => theme !== id && toggleTheme()}
          className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition ${theme === id ? 'bg-bg text-fg shadow' : 'text-muted hover:text-fg'}`}
        >
          <Icon size={15} /> {label}
        </button>
      ))}
    </div>
  )
}

/** Fenêtre « Changer le mot de passe » (« Définir » pour un compte Google sans mot de passe). */
function PasswordDialog({ open, onClose, hasPassword, onDone }) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const valid = PASSWORD_RULES.every((r) => r.test(next)) && next === confirm && (!hasPassword || current)
  const close = () => {
    setCurrent('')
    setNext('')
    setConfirm('')
    setError('')
    onClose()
  }
  const submit = async (e) => {
    e.preventDefault()
    if (!valid) return
    setBusy(true)
    setError('')
    try {
      await changePassword({ currentPassword: hasPassword ? current : undefined, newPassword: next })
      toast('Mot de passe modifié. Vos autres appareils ont été déconnectés.')
      onDone()
      close()
    } catch (err) {
      setError(err.message || 'Une erreur est survenue.')
    } finally {
      setBusy(false)
    }
  }
  const input = 'h-11 w-full rounded-xl border border-line bg-bg px-3 text-fg outline-none focus:border-primary'

  return (
    <Modal open={open} onClose={close} title={hasPassword ? 'Changer le mot de passe' : 'Définir un mot de passe'} description="Vos autres appareils seront déconnectés.">
      <form onSubmit={submit} className="space-y-3">
        {hasPassword && (
          <label className="block text-sm">
            <span className="mb-1 block text-muted">Mot de passe actuel</span>
            <input type={show ? 'text' : 'password'} autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} className={input} />
          </label>
        )}
        <label className="block text-sm">
          <span className="mb-1 flex items-center justify-between text-muted">
            Nouveau mot de passe
            <button type="button" onClick={() => setShow((v) => !v)} className="flex items-center gap-1 text-xs font-semibold text-primary">
              {show ? <EyeOff size={14} /> : <Eye size={14} />} {show ? 'Masquer' : 'Afficher'}
            </button>
          </span>
          <input type={show ? 'text' : 'password'} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} className={input} />
        </label>
        <PasswordStrength value={next} />
        <label className="block text-sm">
          <span className="mb-1 block text-muted">Confirmer le nouveau mot de passe</span>
          <input type={show ? 'text' : 'password'} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={input} />
          {confirm && next !== confirm && <span className="mt-1 block text-xs text-red-600">Les mots de passe ne correspondent pas.</span>}
        </label>
        {error && <p role="alert" className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-600">{error}</p>}
        <button type="submit" disabled={!valid || busy} className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-on-primary disabled:opacity-50">
          {busy && <KiffLoader size={16} />} Enregistrer
        </button>
      </form>
    </Modal>
  )
}

/** Fenêtre des comptes bloqués : liste et « Débloquer ». */
function BlockedDialog({ open, onClose, blocked, setBlocked }) {
  const unblock = async (p) => {
    try {
      await unblockUser(p.id)
      setBlocked((list) => list.filter((x) => x.id !== p.id))
      toast(`${p.first ?? p.name} débloqué·e`)
    } catch (err) {
      toast(err.message, { tone: 'error' })
    }
  }
  return (
    <Modal open={open} onClose={onClose} title="Comptes bloqués" description="Ces personnes ne peuvent ni voir votre profil ni vous écrire.">
      {blocked.length ? (
        <ul className="space-y-1">
          {blocked.map((p) => (
            <li key={p.id} className="flex items-center gap-3 rounded-xl px-1 py-1.5">
              <Avatar person={{ ...p, photo: p.photo || DEFAULT_AVATAR }} size="h-10 w-10" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium text-fg">{p.name}</span>
                {p.handle && <span className="block truncate text-xs text-muted">@{p.handle}</span>}
              </span>
              <button type="button" onClick={() => unblock(p)} className="rounded-full border border-line px-3 py-1.5 text-sm font-semibold text-fg hover:bg-surface-strong">
                Débloquer
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-6 text-center text-sm text-muted">Vous n’avez bloqué personne.</p>
      )}
    </Modal>
  )
}

/** Suppression du compte : il faut taper SUPPRIMER pour confirmer. */
function DeleteDialog({ open, onClose, onConfirm }) {
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const ok = typed.trim().toUpperCase() === 'SUPPRIMER'
  return (
    <Modal
      open={open}
      onClose={() => {
        setTyped('')
        onClose()
      }}
      title="Supprimer mon compte ?"
      description="Vos publications, photos, loops, stories, messages et amis seront effacés définitivement. Impossible de revenir en arrière."
    >
      <label className="block text-sm">
        <span className="mb-1 block text-muted">
          Tapez <strong className="text-fg">SUPPRIMER</strong> pour confirmer
        </span>
        <input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" className="h-11 w-full rounded-xl border border-line bg-bg px-3 text-fg outline-none focus:border-red-500" />
      </label>
      <button
        type="button"
        disabled={!ok || busy}
        onClick={async () => {
          setBusy(true)
          await onConfirm().finally(() => setBusy(false))
        }}
        className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-red-500 font-semibold text-white transition hover:bg-red-600 disabled:opacity-50"
      >
        {busy && <KiffLoader size={16} />} Supprimer définitivement
      </button>
    </Modal>
  )
}

/** Paramètres : compte, apparence, sécurité, confidentialité, aide, déconnexion et suppression du compte. */
export default function Settings() {
  const { leave } = useOutletContext()
  const { reportProblem } = useReport()
  const me = person(ME_KEY)
  const [account, setAccount] = useState(null) // { email, hasPassword }
  const [blocked, setBlocked] = useState([])
  const [dialog, setDialog] = useState(null) // 'password' | 'blocked' | 'sessions' | 'delete'

  useEffect(() => {
    document.title = 'Paramètres · Kiff'
    apiGet('/users/me')
      .then((u) => setAccount({ email: u.email, hasPassword: u.hasPassword }))
      .catch(() => {})
    loadBlocked()
      .then(setBlocked)
      .catch(() => {})
  }, [])

  const hasPassword = account?.hasPassword ?? true

  return (
    <>
      <PageHeader title="Paramètres" subtitle="Votre compte, la sécurité et l’apparence de Kiff." />

      <Section title="Compte">
        <Row icon={UserCircle} label={me.name} hint={account?.email ?? `@${me.handle}`} to="/profil" />
        <Row icon={Image} label="Mes photos" hint="Album et photos de vos publications" to="/photos" />
      </Section>

      <Section title="Apparence">
        <Row icon={Monitor} label="Thème" right={<ThemeChoice />} />
      </Section>

      <Section title="Sécurité">
        <Row
          icon={KeyRound}
          label={hasPassword ? 'Changer le mot de passe' : 'Définir un mot de passe'}
          hint={hasPassword ? undefined : 'Pour vous connecter aussi sans Google'}
          onClick={() => setDialog('password')}
        />
        <Row icon={LogOut} label="Se déconnecter de tous les appareils" hint="Téléphones, ordinateurs, navigateurs" onClick={() => setDialog('sessions')} />
      </Section>

      <Section title="Confidentialité">
        <Row
          icon={UserX}
          label="Comptes bloqués"
          hint={blocked.length ? `${blocked.length} compte${blocked.length > 1 ? 's' : ''}` : 'Aucun'}
          onClick={() => setDialog('blocked')}
        />
        <Row
          icon={Repeat2}
          label="Autoriser le partage et la republication"
          hint="Les autres membres peuvent envoyer à leurs amis et republier vos publications, loops et stories, à votre nom"
          right={<RepostSwitch />}
        />
        <Row icon={Shield} label="Qui voit mes informations" hint="Réglable sur chaque info de votre profil" to="/profil" />
      </Section>

      <Section title="Aide">
        <Row icon={Flag} label="Signaler un problème" onClick={reportProblem} />
      </Section>

      <Section title="Session">
        <Row icon={LogOut} label="Se déconnecter" danger onClick={() => leave()} />
        <Row icon={Trash2} label="Supprimer mon compte" danger onClick={() => setDialog('delete')} />
      </Section>

      <PasswordDialog
        open={dialog === 'password'}
        onClose={() => setDialog(null)}
        hasPassword={hasPassword}
        onDone={() => setAccount((a) => (a ? { ...a, hasPassword: true } : a))}
      />
      <BlockedDialog open={dialog === 'blocked'} onClose={() => setDialog(null)} blocked={blocked} setBlocked={setBlocked} />
      <Modal open={dialog === 'sessions'} onClose={() => setDialog(null)} title="Se déconnecter partout ?" description="Toutes vos sessions seront fermées, y compris sur cet appareil.">
        <button
          type="button"
          onClick={() => leave(logoutEverywhere).catch((err) => toast(err.message, { tone: 'error' }))}
          className="h-11 w-full rounded-xl bg-red-500 font-semibold text-white transition hover:bg-red-600"
        >
          Se déconnecter partout
        </button>
      </Modal>
      <DeleteDialog
        open={dialog === 'delete'}
        onClose={() => setDialog(null)}
        onConfirm={() => leave(deleteAccount).catch((err) => toast(err.message || 'Suppression impossible.', { tone: 'error' }))}
      />
    </>
  )
}
