export default function Popup({ title, message, note, confirmLabel, onConfirm, onCancel }) {
  return (
    <div onClick={onCancel}
      style={{ position: 'fixed', inset: 0, background: 'rgba(20, 22, 28, 0.4)',
        display: 'grid', placeItems: 'center', padding: 24, zIndex: 10 }}>
      <div role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}
        style={{ background: 'white', borderRadius: 16, padding: 24, width: '100%',
          maxWidth: 380, boxShadow: '0 20px 60px rgba(0, 0, 0, 0.2)' }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>{title}</h2>
        <p style={{ margin: '8px 0 0' }}>{message}</p>
        {note && <p style={{ margin: '8px 0 0', fontSize: 13, color: '#6b6f78' }}>{note}</p>}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 20 }}>
          <button autoFocus onClick={onCancel} style={{ border: '1px solid #e2e3e8' }}>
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