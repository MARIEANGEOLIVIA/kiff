import { AnimatePresence, motion } from 'motion/react'
import { CheckCircle2, AlertCircle } from 'lucide-react'
import { useToasts } from '../../lib/toast'

export default function Toaster() {
  const toasts = useToasts()
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-[95] flex flex-col items-center gap-2 px-4 lg:bottom-6">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            className="flex items-center gap-2.5 rounded-2xl border border-line bg-bg px-4 py-3 text-sm font-medium text-fg shadow-2xl shadow-black/20"
          >
            {t.tone === 'error' ? <AlertCircle size={18} className="text-red-500" /> : <CheckCircle2 size={18} className="text-primary" />}
            {t.message}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
