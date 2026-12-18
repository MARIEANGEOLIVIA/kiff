import Modal from './Modal'

/** Demande de confirmation avant une action irréversible (suppression…). */
export default function ConfirmDialog({ open, onClose, onConfirm, title, description, confirmLabel = 'Supprimer' }) {
  return (
    <Modal open={open} onClose={onClose} title={title} description={description}>
      <div className="flex gap-3">
        <button
          type="button"
          onClick={onClose}
          className="h-11 flex-1 rounded-xl border border-line font-semibold text-fg transition hover:bg-surface"
        >
          Annuler
        </button>
        <button
          type="button"
          onClick={() => {
            onConfirm()
            onClose()
          }}
          className="h-11 flex-1 rounded-xl bg-red-500 font-semibold text-white transition hover:bg-red-600"
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  )
}
