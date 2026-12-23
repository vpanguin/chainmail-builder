export default function Popup({ title, message, note, confirmLabel, onConfirm, onCancel }) {
  return (
    <div onClick={onCancel}
      style={{ position: 'fixed', inset: 0, background: 'rgba(8, 20, 10, 0.55)',
        display: 'grid', placeItems: 'center', padding: 24, zIndex: 10 }}>
      <div role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}
        style={{ background: 'white', borderRadius: 16, padding: 24, width: '100%',
          maxWidth: 380, boxShadow: '0 20px 60px rgba(0, 0, 0, 0.2)' }}>
        <h2 style={{ margin: 0, fontSize: 24, fontWeight: 500 }}>{title}</h2>
        <p style={{ margin: '8px 0 0' }}>{message}</p>
        {note && <p style={{ margin: '8px 0 0', fontSize: 15, color: 'var(--muted)' }}>{note}</p>}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 20 }}>
          <button autoFocus onClick={onCancel} style={{ border: '1px solid var(--moss)', color: 'var(--moss)' }}>
            {onConfirm ? 'Cancel' : 'OK'}
          </button>
          {onConfirm && (
            <button className="primary" onClick={onConfirm} style={{ margin: 0 }}>
              {confirmLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}