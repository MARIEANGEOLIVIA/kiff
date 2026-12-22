import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Users } from 'lucide-react'
import { Empty } from '../app/PageHeader'
import { TagChips, TagPicker } from '../feed/PostTags'
import { GroupAvatar, PhotoPicker } from '../messages/GroupInfo'
import { createGroup, loadGroups, useGroups } from '../../lib/groups'
import { useDemo } from '../../lib/store'
import { toast } from '../../lib/toast'

const MAX_NAME = 60

/** Onglet « Créer un groupe » de la page Amis : formulaire (nom, photo, amis) puis la liste de ses groupes. */
export default function GroupsTab() {
  const navigate = useNavigate()
  const friends = useDemo((s) => s.friends)
  const groups = useGroups((s) => s.groups)
  const loaded = useGroups((s) => s.loaded)
  const [name, setName] = useState('')
  const [photo, setPhoto] = useState(null)
  const [members, setMembers] = useState([])
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    loadGroups().catch((e) => toast(e.message, { tone: 'error' }))
  }, [])

  const submit = async (e) => {
    e.preventDefault()
    if (!name.trim() || !members.length) return
    setBusy(true)
    try {
      const group = await createGroup({ name: name.trim(), photo, memberIds: members })
      toast('Groupe créé')
      navigate(`/messages/groupe/${group.id}`)
    } catch (err) {
      toast(err.message, { tone: 'error' })
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={submit} className="space-y-4 rounded-[1.5rem] border border-line bg-surface p-4 sm:p-5">
        <h2 className="font-semibold text-fg">Nouveau groupe</h2>
        <div className="flex items-center gap-4">
          <PhotoPicker value={photo} onChange={setPhoto} name={name} />
          <label className="min-w-0 flex-1">
            <span className="mb-1 block text-sm text-muted">Nom du groupe</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={MAX_NAME}
              placeholder="Ex. : Les cousins, Équipe foot…"
              className="w-full rounded-xl border border-line bg-bg px-3 py-2.5 text-fg outline-none focus:border-primary"
            />
          </label>
        </div>

        {friends.length ? (
          <div className="space-y-2">
            <p className="text-sm text-muted">Membres ({members.length})</p>
            <TagChips value={members} onChange={setMembers} />
            <TagPicker value={members} onChange={setMembers} autoFocus={false} emptyText="" />
          </div>
        ) : (
          <p className="text-sm text-muted">Ajoutez des amis pour pouvoir créer un groupe avec eux.</p>
        )}

        <button
          type="submit"
          disabled={busy || !name.trim() || !members.length}
          className="w-full rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary transition disabled:opacity-50"
        >
          {busy ? 'Création…' : 'Créer le groupe'}
        </button>
      </form>

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">Mes groupes</h2>
        {loaded && !groups.length ? (
          <Empty title="Aucun groupe" text="Créez un groupe ci-dessus pour discuter à plusieurs." />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {groups.map((g) => (
              <li key={g.id}>
                <Link to={`/messages/groupe/${g.id}`} className="flex items-center gap-3 rounded-[1.25rem] border border-line bg-surface p-3 transition hover:bg-surface-strong">
                  <GroupAvatar group={g} size="h-12 w-12" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-fg">{g.name}</span>
                    <span className="flex items-center gap-1 text-xs text-muted">
                      <Users size={12} /> {g.members} membre{g.members > 1 ? 's' : ''}
                      {g.role === 'admin' && ' · admin'}
                    </span>
                  </span>
                  {g.unread > 0 && (
                    <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[11px] font-bold text-on-primary">{g.unread}</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
