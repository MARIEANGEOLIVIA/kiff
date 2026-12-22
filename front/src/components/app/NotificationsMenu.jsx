import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, Check, CheckCheck, Circle, Trash2, X } from 'lucide-react'
import Avatar from '../ui/Avatar'
import KiffLoader from '../ui/KiffLoader'
import ConfirmDialog from '../ui/ConfirmDialog'
import { timeAgo } from '../../lib/format'
import { toast } from '../../lib/toast'
import {
  clearNotifications, deleteNotification, describe, loadNotifications, markAllNotificationsRead, setNotificationRead, useNotifications,
} from '../../lib/notifications'

/**
 * Cloche de l'en-tête : liste des notifications, un clic mène à ce qui est concerné (et la marque lue).
 * Chaque notification peut être marquée lue / non lue ou supprimée ; en haut, « Tout marquer comme lu » et « Tout supprimer ».
 */
export default function NotificationsMenu() {
  const navigate = useNavigate()
  const items = useNotifications((s) => s.items)
  const unread = useNotifications((s) => s.unread)
  const loaded = useNotifications((s) => s.loaded)
  const [open, setOpen] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const root = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    loadNotifications().catch(() => {})
    const onDown = (e) => !root.current?.contains(e.target) && setOpen(false)
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const go = (n, to) => {
    setOpen(false)
    if (n.unread) setNotificationRead(n.id, true)
    navigate(to)
  }

  const action = 'grid h-8 w-8 place-items-center rounded-full text-muted transition hover:bg-surface-strong hover:text-fg'

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-label={unread ? `Notifications, ${unread} nouvelle(s)` : 'Notifications'}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="relative grid h-10 w-10 place-items-center rounded-full text-muted transition hover:bg-surface hover:text-fg"
      >
        <Bell size={20} />
        {unread > 0 && (
          <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-x-3 top-16 z-50 max-h-[70svh] overflow-y-auto rounded-2xl border border-line bg-bg p-2 shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-96">
          <div className="flex items-center justify-between gap-2 px-2 pb-2 pt-1">
            <p className="text-sm font-semibold">Notifications</p>
            {items.length > 0 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => markAllNotificationsRead()}
                  disabled={!unread}
                  className="flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium text-primary transition hover:bg-primary/10 disabled:text-muted disabled:hover:bg-transparent"
                >
                  <CheckCheck size={14} /> Tout marquer comme lu
                </button>
                <button type="button" onClick={() => setConfirmClear(true)} aria-label="Tout supprimer" title="Tout supprimer" className={`${action} hover:text-red-500`}>
                  <Trash2 size={15} />
                </button>
              </div>
            )}
          </div>
          {!loaded ? (
            <div className="grid place-items-center py-8">
              <KiffLoader size={24} />
            </div>
          ) : items.length === 0 ? (
            <p className="px-2 py-8 text-center text-sm text-muted">Aucune notification pour le moment.</p>
          ) : (
            <ul className="space-y-0.5">
              {items.map((n) => {
                const { text, to } = describe(n)
                return (
                  <li key={n.id} className={`group flex items-start gap-1 rounded-xl pr-1 transition hover:bg-surface ${n.unread ? 'bg-primary/10' : ''}`}>
                    <button type="button" onClick={() => go(n, to)} className="flex min-w-0 flex-1 items-start gap-3 px-2 py-2 text-left text-sm">
                      <Avatar person={n.actor} size="h-10 w-10" />
                      <span className="min-w-0 flex-1">
                        <span className={`line-clamp-2 ${n.unread ? 'font-medium' : ''}`}>{text}</span>
                        <span className="block text-xs text-muted">{timeAgo(n.at)}</span>
                      </span>
                      {n.unread && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-primary" aria-label="Non lue" />}
                    </button>
                    {/* Toujours visibles sur écran tactile, au survol sur ordinateur. */}
                    <div className="flex shrink-0 flex-col pt-1 transition [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100">
                      <button
                        type="button"
                        onClick={() => setNotificationRead(n.id, n.unread)}
                        aria-label={n.unread ? 'Marquer comme lue' : 'Marquer comme non lue'}
                        title={n.unread ? 'Marquer comme lue' : 'Marquer comme non lue'}
                        className={action}
                      >
                        {n.unread ? <Check size={15} /> : <Circle size={12} />}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteNotification(n.id)}
                        aria-label="Supprimer la notification"
                        title="Supprimer"
                        className={`${action} hover:text-red-500`}
                      >
                        <X size={15} />
                      </button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}

      <ConfirmDialog
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        onConfirm={() => {
          clearNotifications()
          toast('Notifications supprimées')
        }}
        title="Supprimer toutes les notifications ?"
        description="Elles disparaissent de la liste. Les nouvelles continueront d'arriver."
        confirmLabel="Tout supprimer"
      />
    </div>
  )
}
