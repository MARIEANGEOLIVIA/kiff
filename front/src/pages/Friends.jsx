import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Link, useSearchParams } from 'react-router-dom'
import { Check, Flag, MapPin, MessageCircle, MoreHorizontal, Phone, Search, UserMinus, UserPlus, Video, X } from 'lucide-react'
import PageHeader, { Empty, Tabs } from '../components/app/PageHeader'
import Avatar, { AvatarStack } from '../components/ui/Avatar'
import ProfileLink from '../components/ui/ProfileLink'
import Menu from '../components/ui/Menu'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import GroupsTab from '../components/friends/GroupsTab'
import {
  acceptRequest, cancelRequest, declineRequest, person, removeFriend, sendRequest, suggestionsFrom, useDemo,
} from '../lib/store'
import { timeAgo } from '../lib/format'
import { useReport } from '../lib/reportContext'
import { useCall } from '../lib/callContext'
import { toast, useNow } from '../lib/toast'

/** Amis en commun simulés (stables pour une même personne). */
function mutualOf(key, friends) {
  const others = friends.filter((k) => k !== key)
  const n = [...key].reduce((a, c) => a + c.charCodeAt(0), 0) % 4
  return others.slice(0, Math.min(n + 1, others.length))
}

function Card({ personKey, friends, children, footer }) {
  const p = person(personKey)
  const mutual = mutualOf(personKey, friends)
  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className="flex flex-col rounded-[1.5rem] border border-line bg-surface p-4"
    >
      <div className="flex items-start gap-3">
        <ProfileLink person={p} aria-label={`Profil de ${p.name}`}>
          <Avatar person={p} size="h-14 w-14" />
        </ProfileLink>
        <div className="min-w-0 flex-1 leading-tight">
          <ProfileLink person={p} className="block truncate font-semibold text-fg hover:underline">{p.name}</ProfileLink>
          <p className="truncate text-xs text-muted">@{p.handle}</p>
          <p className="mt-1 flex items-center gap-1 truncate text-xs text-muted">
            <MapPin size={12} /> {p.city}, {p.country}
          </p>
        </div>
        {children}
      </div>
      {mutual.length > 0 && (
        <p className="mt-3 flex items-center gap-2 text-xs text-muted">
          <AvatarStack people={mutual.map(person)} size="h-5 w-5" />
          {mutual.length} ami{mutual.length > 1 ? 's' : ''} en commun
        </p>
      )}
      {footer && <div className="mt-4 flex gap-2">{footer}</div>}
    </motion.li>
  )
}

const btn = 'flex flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold transition'

export default function Friends() {
  const { startCall } = useCall()
  const { reportContent } = useReport()
  const now = useNow()
  const friends = useDemo((s) => s.friends)
  const requests = useDemo((s) => s.requests)
  const sent = useDemo((s) => s.sentRequests)
  const [params] = useSearchParams()
  const [tab, setTab] = useState(params.get('onglet') === 'groupes' ? 'groups' : requests.length ? 'requests' : 'friends')
  const [query, setQuery] = useState('')
  const [toRemove, setToRemove] = useState(null)

  useEffect(() => {
    document.title = 'Amis · Kiff'
  }, [])

  const suggestions = suggestionsFrom({ friends, requests, sentRequests: sent })
  const q = query.trim().toLowerCase()
  const match = (k) => {
    const p = person(k)
    return !q || `${p.name} ${p.handle} ${p.city} ${p.country}`.toLowerCase().includes(q)
  }

  const report = (p) => reportContent({ type: 'USER', id: p.handle, handle: p.handle, label: `le compte @${p.handle}` })

  return (
    <>
      <PageHeader title="Amis" subtitle="Vos proches, vos demandes et des personnes à découvrir." />

      <Tabs
        label="Sections amis"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'friends', label: 'Mes amis', count: friends.length },
          { id: 'requests', label: 'Demandes', count: requests.length },
          { id: 'suggestions', label: 'Suggestions', count: suggestions.length },
          { id: 'groups', label: 'Créer un groupe' },
        ]}
      />

      {tab === 'friends' && (
        <>
          <label className="mb-4 flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-muted">
            <Search size={16} aria-hidden="true" />
            <span className="sr-only">Rechercher un ami</span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher un ami (nom, ville, pays)…"
              className="w-full bg-transparent text-fg outline-none placeholder:text-muted/70"
            />
          </label>
          {friends.filter(match).length === 0 ? (
            <Empty title={q ? 'Aucun résultat' : 'Pas encore d’amis'} text={q ? 'Essayez un autre nom ou une autre ville.' : 'Ajoutez des personnes depuis l’onglet Suggestions.'} />
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              <AnimatePresence mode="popLayout">
                {friends.filter(match).map((k) => {
                  const p = person(k)
                  return (
                    <Card
                      key={k}
                      personKey={k}
                      friends={friends}
                      footer={
                        <div className="flex gap-2">
                          <Link to={`/messages/${k}`} className={`${btn} flex-1 bg-surface-strong text-fg hover:bg-primary/15`}>
                            <MessageCircle size={16} /> Message
                          </Link>
                          <button type="button" onClick={() => startCall(p, 'audio')} aria-label={`Appeler ${p.first}`} title="Appel audio" className={`${btn} bg-surface-strong px-3 text-fg hover:bg-primary/15`}>
                            <Phone size={16} />
                          </button>
                          <button type="button" onClick={() => startCall(p, 'video')} aria-label={`Appel vidéo avec ${p.first}`} title="Appel vidéo" className={`${btn} bg-surface-strong px-3 text-fg hover:bg-primary/15`}>
                            <Video size={16} />
                          </button>
                        </div>
                      }
                    >
                      <Menu
                        label={`Options pour ${p.first}`}
                        icon={MoreHorizontal}
                        items={[
                          { label: 'Retirer des amis', icon: UserMinus, onSelect: () => setToRemove(k) },
                          { label: `Signaler @${p.handle}`, icon: Flag, danger: true, onSelect: () => report(p) },
                        ]}
                      />
                    </Card>
                  )
                })}
              </AnimatePresence>
            </ul>
          )}
        </>
      )}

      {tab === 'requests' &&
        (requests.length === 0 ? (
          <Empty title="Aucune demande en attente" text="Les nouvelles demandes d’ami apparaîtront ici." />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            <AnimatePresence mode="popLayout">
              {requests.map(({ from, createdAt }) => {
                const p = person(from)
                return (
                  <Card
                    key={from}
                    personKey={from}
                    friends={friends}
                    footer={
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            acceptRequest(from)
                            toast(`${p.first} fait maintenant partie de vos amis 🎉`)
                          }}
                          className={`${btn} bg-primary text-on-primary`}
                        >
                          <Check size={16} /> Accepter
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            declineRequest(from)
                            toast('Demande refusée')
                          }}
                          className={`${btn} border border-line text-fg hover:bg-surface-strong`}
                        >
                          <X size={16} /> Refuser
                        </button>
                      </>
                    }
                  >
                    <span className="shrink-0 text-[11px] text-muted">{timeAgo(createdAt, now)}</span>
                  </Card>
                )
              })}
            </AnimatePresence>
          </ul>
        ))}

      {tab === 'suggestions' && (
        <>
          {sent.length > 0 && (
            <section className="mb-6">
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">Demandes envoyées</h2>
              <ul className="grid gap-3 sm:grid-cols-2">
                <AnimatePresence mode="popLayout">
                  {sent.map((k) => (
                    <Card
                      key={k}
                      personKey={k}
                      friends={friends}
                      footer={
                        <button
                          type="button"
                          onClick={() => {
                            cancelRequest(k)
                            toast('Demande annulée')
                          }}
                          className={`${btn} border border-line text-fg hover:bg-surface-strong`}
                        >
                          Annuler la demande
                        </button>
                      }
                    />
                  ))}
                </AnimatePresence>
              </ul>
            </section>
          )}
          {suggestions.length === 0 ? (
            <Empty title="Plus de suggestions pour le moment" text="Revenez bientôt : de nouvelles personnes rejoignent Kiff chaque jour." />
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              <AnimatePresence mode="popLayout">
                {suggestions.map((k) => {
                  const p = person(k)
                  return (
                    <Card
                      key={k}
                      personKey={k}
                      friends={friends}
                      footer={
                        <button
                          type="button"
                          onClick={() => {
                            sendRequest(k)
                            toast(`Demande envoyée à ${p.first}`)
                          }}
                          className={`${btn} bg-primary text-on-primary`}
                        >
                          <UserPlus size={16} /> Ajouter
                        </button>
                      }
                    >
                      <Menu label={`Options pour ${p.first}`} icon={MoreHorizontal} items={[{ label: `Signaler @${p.handle}`, icon: Flag, danger: true, onSelect: () => report(p) }]} />
                    </Card>
                  )
                })}
              </AnimatePresence>
            </ul>
          )}
        </>
      )}

      {tab === 'groups' && <GroupsTab />}

      <ConfirmDialog
        open={toRemove !== null}
        onClose={() => setToRemove(null)}
        title={toRemove ? `Retirer ${person(toRemove).first} de vos amis ?` : ''}
        description="Cette personne ne sera pas prévenue. Vous pourrez la rajouter plus tard."
        confirmLabel="Retirer"
        onConfirm={() => {
          removeFriend(toRemove)
          toast('Ami retiré')
        }}
      />
    </>
  )
}
