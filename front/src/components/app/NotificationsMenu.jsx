import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell } from 'lucide-react'
import Avatar from '../ui/Avatar'
import KiffLoader from '../ui/KiffLoader'
import { timeAgo } from '../../lib/format'
import { describe, loadNotifications, markNotificationsSeen, useNotifications } from '../../lib/notifications'

/** Cloche de l'en-tête : liste des notifications, un clic mène à ce qui est concerné. */
export default function NotificationsMenu() {
  const navigate = useNavigate()
  const items = useNotifications((s) => s.items)
  const unread = useNotifications((s) => s.unread)
  const loaded = useNotifications((s) => s.loaded)
  const [open, setOpen] = useState(false)
  const root = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    loadNotifications()
      .catch(() => {})
      .finally(() => markNotificationsSeen())
    const onDown = (e) => !root.current?.contains(e.target) && setOpen(false)
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const go = (to) => {
    setOpen(false)
    navigate(to)
  }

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
          <p className="px-2 pb-2 pt-1 text-sm font-semibold">Notifications</p>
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
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => go(to)}
                      className={`flex w-full items-start gap-3 rounded-xl px-2 py-2 text-left text-sm transition hover:bg-surface ${n.unread ? 'bg-primary/10' : ''}`}
                    >
                      <Avatar person={n.actor} size="h-10 w-10" />
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2">{text}</span>
                        <span className="block text-xs text-muted">{timeAgo(n.at)}</span>
                      </span>
                      {n.unread && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-primary" aria-label="Nouvelle" />}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
