import { useRef, useState } from 'react'
import { Camera, Crown, LogOut, MoreHorizontal, Pencil, Shield, ShieldOff, UserMinus, UserPlus, Users } from 'lucide-react'
import Modal from '../ui/Modal'
import Avatar from '../ui/Avatar'
import ProfileLink from '../ui/ProfileLink'
import Menu from '../ui/Menu'
import ConfirmDialog from '../ui/ConfirmDialog'
import { TagChips, TagPicker } from '../feed/PostTags'
import { ME_KEY } from '../../lib/store'
import { ACCEPTED_IMAGES, compressImage } from '../../lib/images'
import { addGroupMembers, removeGroupMember, setGroupRole, updateGroup } from '../../lib/groups'
import { toast } from '../../lib/toast'

/** Photo d'un groupe, ou une pastille avec l'icône « groupe » quand il n'en a pas. */
export function GroupAvatar({ group, size = 'h-12 w-12' }) {
  if (group?.photo) return <img src={group.photo} alt={group.name} className={`block shrink-0 rounded-full object-cover ${size}`} />
  return (
    <span className={`grid shrink-0 place-items-center rounded-full bg-primary/15 text-primary ${size}`} aria-label={group?.name ?? 'Groupe'}>
      <Users size={20} />
    </span>
  )
}

/** Bouton qui choisit une photo et la renvoie compressée (data URL). */
export function PhotoPicker({ value, onChange, name }) {
  const input = useRef(null)
  const pick = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      onChange(await compressImage(file, 800))
    } catch {
      toast('Image illisible.', { tone: 'error' })
    }
  }
  return (
    <button type="button" onClick={() => input.current?.click()} className="group relative shrink-0" aria-label="Choisir la photo du groupe">
      <GroupAvatar group={{ photo: value, name }} size="h-20 w-20" />
      <span className="absolute -bottom-1 -right-1 grid h-8 w-8 place-items-center rounded-full border-2 border-bg bg-primary text-on-primary">
        <Camera size={15} />
      </span>
      <input ref={input} type="file" accept={ACCEPTED_IMAGES} onChange={pick} className="hidden" />
    </button>
  )
}

/** Fiche d'un groupe : nom et photo, membres ; les admins ajoutent, retirent et nomment d'autres admins. */
export default function GroupInfo({ open, onClose, group, onLeft }) {
  const admin = group.role === 'admin'
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(group.name)
  const [photo, setPhoto] = useState(group.photo)
  const [adding, setAdding] = useState(false)
  const [picked, setPicked] = useState([])
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(null) // { kind: 'leave' } | { kind: 'remove', person }

  const run = async (fn, done) => {
    setBusy(true)
    try {
      await fn()
      done?.()
    } catch (e) {
      toast(e.message, { tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const startEdit = () => {
    setName(group.name)
    setPhoto(group.photo)
    setEditing(true)
  }
  const save = () =>
    run(
      () => updateGroup(group.id, { name: name.trim(), ...(photo !== group.photo ? { photo } : {}) }),
      () => setEditing(false),
    )
  const add = () =>
    run(
      () => addGroupMembers(group.id, picked),
      () => {
        setPicked([])
        setAdding(false)
      },
    )

  const memberIds = group.members.map((m) => m.person.id)

  return (
    <>
      <Modal open={open} onClose={onClose} title="Infos du groupe">
        <div className="flex flex-col items-center gap-3 text-center">
          {editing ? (
            <>
              <PhotoPicker value={photo} onChange={setPhoto} name={name} />
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={60}
                aria-label="Nom du groupe"
                className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-center font-semibold text-fg outline-none focus:border-primary"
              />
              <div className="flex gap-2">
                <button type="button" onClick={() => setEditing(false)} className="rounded-xl px-4 py-2 text-sm font-semibold text-muted hover:bg-surface">
                  Annuler
                </button>
                <button type="button" disabled={busy || !name.trim()} onClick={save} className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-on-primary disabled:opacity-50">
                  Enregistrer
                </button>
              </div>
            </>
          ) : (
            <>
              <GroupAvatar group={group} size="h-20 w-20" />
              <p className="flex items-center gap-2 text-lg font-bold text-fg">
                {group.name}
                {admin && (
                  <button type="button" onClick={startEdit} aria-label="Modifier le nom et la photo" className="grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-surface hover:text-fg">
                    <Pencil size={15} />
                  </button>
                )}
              </p>
              <p className="text-sm text-muted">{group.members.length} membre{group.members.length > 1 ? 's' : ''}</p>
            </>
          )}
        </div>

        <div className="mt-5 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-muted">Membres</h3>
          {admin && !adding && (
            <button type="button" onClick={() => setAdding(true)} className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-primary hover:bg-primary/10">
              <UserPlus size={16} /> Ajouter
            </button>
          )}
        </div>

        {adding && (
          <div className="mt-2 space-y-2">
            <TagPicker value={picked} onChange={setPicked} onClose={() => setAdding(false)} exclude={memberIds} emptyText="Ajoutez des amis pour les inviter dans le groupe." />
            <TagChips value={picked} onChange={setPicked} />
            {picked.length > 0 && (
              <button type="button" disabled={busy} onClick={add} className="w-full rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-on-primary disabled:opacity-50">
                Ajouter {picked.length} ami{picked.length > 1 ? 's' : ''}
              </button>
            )}
          </div>
        )}

        <ul className="mt-2 space-y-1">
          {group.members.map(({ person: p, role }) => {
            const me = p.id === ME_KEY
            const actions = admin && !me
              ? [
                  role === 'admin'
                    ? { label: 'Retirer le rôle d’admin', icon: ShieldOff, onSelect: () => run(() => setGroupRole(group.id, p.id, 'member')) }
                    : { label: 'Nommer admin', icon: Shield, onSelect: () => run(() => setGroupRole(group.id, p.id, 'admin')) },
                  { label: 'Retirer du groupe', icon: UserMinus, danger: true, onSelect: () => setConfirm({ kind: 'remove', person: p }) },
                ]
              : []
            return (
              <li key={p.id} className="flex items-center gap-3 rounded-xl px-2 py-1.5">
                <ProfileLink person={p}>
                  <Avatar person={p} size="h-10 w-10" />
                </ProfileLink>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-fg">{me ? 'Vous' : p.name}</span>
                  {p.handle && <span className="block truncate text-xs text-muted">@{p.handle}</span>}
                </span>
                {role === 'admin' && (
                  <span className="flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                    <Crown size={12} /> Admin
                  </span>
                )}
                {actions.length > 0 && <Menu label={`Actions pour ${p.name}`} icon={MoreHorizontal} buttonClassName="h-8 w-8" align="right" items={actions} />}
              </li>
            )
          })}
        </ul>

        <button
          type="button"
          onClick={() => setConfirm({ kind: 'leave' })}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-red-500/30 px-4 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-500/10"
        >
          <LogOut size={16} /> Quitter le groupe
        </button>
      </Modal>

      <ConfirmDialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title={confirm?.kind === 'leave' ? 'Quitter le groupe ?' : `Retirer ${confirm?.person?.first ?? 'ce membre'} ?`}
        description={
          confirm?.kind === 'leave'
            ? 'Vous ne recevrez plus ses messages. Un admin pourra vous ajouter à nouveau.'
            : 'Cette personne ne verra plus la conversation du groupe.'
        }
        confirmLabel={confirm?.kind === 'leave' ? 'Quitter' : 'Retirer'}
        onConfirm={() => {
          const c = confirm
          setConfirm(null)
          if (c.kind === 'leave')
            run(
              () => removeGroupMember(group.id, ME_KEY),
              () => {
                onClose()
                onLeft?.()
              },
            )
          else run(() => removeGroupMember(group.id, c.person.id))
        }}
      />
    </>
  )
}
