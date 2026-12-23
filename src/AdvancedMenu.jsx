import { useState } from 'react'
import { GAUGES, describeRing } from './rings'

const field = { padding: '6px 8px', border: '1px solid var(--line)', borderRadius: 5, font: 'inherit' }

export default function AdvancedMenu({ ring, onApply }) {
  const [draft, setDraft] = useState(ring)
  const info = describeRing(draft)
  const set = (key) => (e) => setDraft({ ...draft, [key]: e.target.value })

  function submit(e) {
    e.preventDefault()
    if (info.ok) onApply(draft)
  }

  return (
    <form className="group" onSubmit={submit}
      style={{ flexWrap: 'wrap', gap: 12, padding: 12, marginBottom: 16 }}>
      <label>
        Gauge system
        <select style={field} value={draft.system} onChange={set('system')}>
          {Object.keys(GAUGES).map((s) => <option key={s}>{s}</option>)}
        </select>
      </label>
      <label>
        Gauge
        <select style={field} value={draft.gauge} onChange={set('gauge')}>
          {Object.entries(GAUGES[draft.system]).map(([g, mm]) => (
            <option key={g} value={g}>{g} ({mm} mm)</option>
          ))}
        </select>
      </label>
      <label>
        Inner diameter
        <input style={{ ...field, width: 80 }} value={draft.id} onChange={set('id')} />
        <select style={field} value={draft.unit} onChange={set('unit')}>
          <option value="mm">mm</option>
          <option value="in">inches</option>
        </select>
      </label>
      <button className="primary" style={{ margin: 0 }} disabled={!info.ok}>Apply</button>

      <p style={{ width: '100%', margin: 0, fontSize: 15, color: info.ok ? 'var(--muted)' : '#b3372f' }}>
        {info.ar && `Aspect ratio ${info.ar.toFixed(2)}. `}{info.ok && `Rings tilt about ${Math.round(info.tilt)}°. `}{info.message}
      </p>
      <p style={{ width: '100%', margin: 0, fontSize: 15, color: '#80600f' }}>
        ⚠ Sizes are estimates for a piece spread open sideways. A relaxed or stretched piece will
        measure differently.
      </p>
    </form>
  )
}