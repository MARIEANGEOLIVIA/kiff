import { motion } from 'motion/react'
import { Eye, Radio } from 'lucide-react'
import Avatar from '../ui/Avatar'
import { useLive } from '../../lib/liveContext'

/** Haut du fil : bouton « Lancer un live » et lives en cours des amis. */
export default function LiveStrip() {
  const { lives, startLive, watch } = useLive()

  return (
    <section aria-label="Kiff Live" className="rounded-[1.5rem] border border-line bg-surface p-4">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-red-600/10 text-red-600">
          <Radio size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-fg">Kiff Live</p>
          <p className="truncate text-xs text-muted">{lives.length ? `${lives.length} ami${lives.length > 1 ? 's' : ''} en direct` : 'Filmez en direct pour vos amis'}</p>
        </div>
        <motion.button
          type="button"
          whileTap={{ scale: 0.95 }}
          onClick={startLive}
          className="flex shrink-0 items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-red-700"
        >
          <Radio size={16} /> Lancer un live
        </motion.button>
      </div>

      {lives.length > 0 && (
        <div className="no-scrollbar -mx-1 mt-4 flex gap-3 overflow-x-auto px-1 pb-1">
          {lives.map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => watch(l)}
              aria-label={`Regarder le live de ${l.host.name}`}
              className="flex w-20 shrink-0 flex-col items-center gap-1.5 text-xs text-fg"
            >
              <span className="relative">
                <span className="block rounded-full p-[3px] ring-2 ring-red-600">
                  <Avatar person={l.host} size="h-16 w-16" />
                </span>
                <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded bg-red-600 px-1.5 text-[10px] font-bold leading-4 text-white">LIVE</span>
              </span>
              <span className="mt-1 w-full truncate text-center">{l.host.first}</span>
              <span className="flex items-center gap-0.5 text-[11px] text-muted">
                <Eye size={11} /> {l.viewers}
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
