import { useState, useRef, useEffect, useMemo } from 'react'
import { MAX, createWeave, tinted } from './weave'
import { DEFAULT_RING, RING_COLORS, RULER_CORRECTION, describeRing } from './rings'
import { loadDesign, saveDesign } from './save'
import AdvancedMenu from './AdvancedMenu'
import Popup from './Popup'

// ===== app settings =====
const DEFAULT_SIZE = { rows: 20, cols: 20 }
const LIMIT = 50
const SAVE_DELAY = 300 // wait this long after a change before saving, in milliseconds
const MIN_ZOOM = 0.01
const MAX_ZOOM = 4
const ZOOM_STEP = 1.25
const WHEEL_SPEED = 0.0015
const FIT_MAX_ZOOM = 1.5
const FIT_FILL = 0.95
const ADD_BUTTON = { size: 30, gap: 8 } // the + buttons, in screen pixels
const ADD_MANY = 10 // rows or columns added by Shift-clicking +
const EXPORT_MAX_SCALE = 2
const EXPORT_MAX_PIXELS = 8000
const UNITS = { // for typing in a target size
  cm: { mm: 10, digits: 1 },
  inches: { mm: 25.4, digits: 2 },
}
const HOVER_OPACITY = 0.7
const DASH = [8, 6]
const DASH_WIDTH = 2
const MIDDLE_BUTTON = 1
const RIGHT_BUTTON = 2

const FILL_BOX = { line: '#557a4a', shade: 'rgba(85, 122, 74, 0.1)', preview: 0.4 }
const REMOVE_BOX = { line: '#f87171', shade: 'rgba(239, 68, 68, 0.1)', preview: 0.6 }
const SELECTED_LINE = '#93a68b'

const RULER = {
  top: 22, left: 40,        // strip sizes, in screen pixels
  minLabelGap: 50,
  minorPerMajor: 5,
  major: 8, minor: 4,       // tick lengths
  steps: [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000], // mm
  background: '#f5f8f3', ink: '#56654f',
  font: "12px 'EB Garamond Variable', 'Palatino Linotype', Palatino, Georgia, serif",
}

const clampScale = (s) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, s))
const formatMm = (mm) => (mm < 10 ? `${mm.toFixed(1)} mm` : `${(mm / 10).toFixed(1)} cm`)

function drawRuler(ctx, screen, view, edge, mmPerUnit) {
  ctx.fillStyle = RULER.background
  ctx.fillRect(0, 0, screen.w, RULER.top)
  ctx.fillRect(0, 0, RULER.left, screen.h)
  ctx.fillStyle = ctx.strokeStyle = RULER.ink
  ctx.font = RULER.font
  ctx.lineWidth = 1

  const axis = (horizontal) => {
    const correction = horizontal ? RULER_CORRECTION.x : RULER_CORRECTION.y
    const pxPerMm = view.scale / (mmPerUnit * correction)
    const step = RULER.steps.find((s) => s * pxPerMm >= RULER.minLabelGap) ?? RULER.steps.at(-1)
    const tick = step / RULER.minorPerMajor
    const zero = horizontal ? view.x + edge.x * view.scale : view.y + edge.y * view.scale
    const start = horizontal ? RULER.left : RULER.top
    const end = horizontal ? screen.w : screen.h

    for (let i = Math.max(0, Math.ceil((start - zero) / (tick * pxPerMm))); ; i++) {
      const at = zero + i * tick * pxPerMm
      if (at > end) break
      const isMajor = i % RULER.minorPerMajor === 0
      const length = isMajor ? RULER.major : RULER.minor
      const mm = i * tick
      const label = step < 10 ? `${mm.toFixed(0)}mm` : `${(mm / 10).toFixed(0)}cm`

      ctx.beginPath()
      if (horizontal) {
        ctx.moveTo(at, RULER.top)
        ctx.lineTo(at, RULER.top - length)
        if (isMajor) ctx.fillText(label, at + 2, RULER.top - RULER.major - 2)
      } else {
        ctx.moveTo(RULER.left, at)
        ctx.lineTo(RULER.left - length, at)
        if (isMajor) ctx.fillText(label, 2, at - 2)
      }
      ctx.stroke()
    }
  }

  axis(true)
  axis(false)
  ctx.fillStyle = RULER.background
  ctx.fillRect(0, 0, RULER.left, RULER.top) // blank corner
}

export default function App() {
  const [saved] = useState(loadDesign) // the design from last time, if there is one
  const [saveFailed, setSaveFailed] = useState(false)
  const [size, setSize] = useState(saved?.size ?? DEFAULT_SIZE)
  const [sizeForm, setSizeForm] = useState({
    unit: 'rings', cols: size.cols, rows: size.rows, edited: false,
  })
  const [ring, setRing] = useState(saved?.ring ?? DEFAULT_RING)
  const [advanced, setAdvanced] = useState(false)
  const [cells] = useState(() => saved?.cells ?? new Uint8Array(MAX * MAX))
  const [history] = useState(() => [])
  const [version, setVersion] = useState(0)
  const [fontReady, setFontReady] = useState(false)
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 })
  const [screen, setScreen] = useState({ w: 0, h: 0 })
  const [mode, setMode] = useState('place')
  const [color, setColor] = useState(1) // place in RING_COLORS, starting from 1
  const [hover, setHover] = useState(null)
  const [box, setBox] = useState(null)
  const [selected, setSelected] = useState(null)
  const [space, setSpace] = useState(false)
  const [popup, setPopup] = useState(null)
  const drag = useRef(null)
  const keepView = useRef(false)
  const canvasRef = useRef(null)

  const info = describeRing(ring)
  const weave = useMemo(() => createWeave(describeRing(ring)), [ring])
  const {
    EDGE, PAINT_STEP, SPRITES, previewFor, spotAt, spotsInBox, isDetailed,
    gridWidth, gridHeight, pieceWidth, pieceHeight, gridForSize, stamp, drawPiece,
  } = weave

  const big = size.rows > LIMIT || size.cols > LIMIT
  const detailScale = big ? view.scale : 1

  // real size of the whole grid (approximate)
  const mmX = info.mmPerUnit * RULER_CORRECTION.x
  const mmY = info.mmPerUnit * RULER_CORRECTION.y
  const widthMm = pieceWidth(size.cols) * mmX
  const heightMm = pieceHeight(size.rows) * mmY

  const colorCounts = useMemo(() => {
    const counts = RING_COLORS.map(() => 0)
    for (let row = 0; row < size.rows; row++) {
      for (let col = 0; col < size.cols; col++) {
        const at = cells[row * MAX + col]
        if (at) counts[at - 1]++
      }
    }
    return counts
  }, [cells, size, version])
  const ringCount = colorCounts.reduce((sum, count) => sum + count, 0)
  const colorList = RING_COLORS
    .map(({ name }, i) => [name, colorCounts[i]])
    .filter(([, count]) => count)
    .map(([name, count]) => `${count.toLocaleString()} ${name.toLowerCase()}`)

  // ---------- changing rings ----------
  // value is a color, or 0 for no ring. step remembers what was there, for Undo
  function change(ids, value, step = { cells: [], was: [] }) {
    for (const id of ids) {
      if (cells[id] !== value) {
        step.cells.push(id)
        step.was.push(cells[id])
        cells[id] = value
      }
    }
    if (step.cells.length && !step.saved) {
      history.push(step)
      step.saved = true
    }
    setVersion((v) => v + 1)
  }

  function undo() {
    const step = history.pop()
    if (!step) return
    step.cells.forEach((id, i) => { cells[id] = step.was[i] })
    setSelected(null)
    setVersion((v) => v + 1)
  }

  function clear() {
    const ids = []
    cells.forEach((on, id) => on && ids.push(id))
    change(ids, 0)
    setSelected(null)
    setPopup(null)
  }

  function askClear() {
    if (!cells.some((on) => on)) return
    setPopup({
      title: 'Clear your design?',
      message: 'Are you sure you want to remove every ring?',
      note: 'You can get them back with Undo.',
      confirmLabel: 'Clear',
      onConfirm: clear,
      onCancel: () => setPopup(null),
    })
  }

  // ---------- saving ----------
  // save shortly after each change, or right away if the page is closing
  useEffect(() => {
    const stop = () => {
      clearTimeout(timer)
      window.removeEventListener('pagehide', save)
    }
    const save = () => {
      stop()
      setSaveFailed(!saveDesign({ size, ring, cells }))
    }
    const timer = setTimeout(save, SAVE_DELAY)
    window.addEventListener('pagehide', save)
    return stop
  }, [cells, version, size, ring])

  // ---------- size ----------
  function applySize(next) {
    setSize(next)
    setSelected(null)
    setHover(null)
    setPopup(null)
  }

  // the size boxes, filled in to match the grid on screen
  function currentSize(name, grid = size) {
    const unit = UNITS[name]
    const show = (mm) => (mm / unit.mm).toFixed(unit.digits)
    return {
      unit: name, edited: false,
      cols: unit ? show(pieceWidth(grid.cols) * mmX) : grid.cols,
      rows: unit ? show(pieceHeight(grid.rows) * mmY) : grid.rows,
    }
  }

  // convert the boxes to the new unit, but leave numbers the user just typed alone
  function changeUnit(e) {
    const unit = e.target.value
    setSizeForm(sizeForm.edited ? { ...sizeForm, unit } : currentSize(unit))
  }

  function resize(e) {
    e.preventDefault()
    const unit = UNITS[sizeForm.unit]
    const [cols, rows] = [Number(sizeForm.cols), Number(sizeForm.rows)]
    const next = unit ? gridForSize((cols * unit.mm) / mmX, (rows * unit.mm) / mmY) : { rows, cols }

    if (next.rows > MAX || next.cols > MAX) {
      const most = [pieceWidth(MAX) * mmX, pieceHeight(MAX) * mmY]
        .map((mm) => (mm / unit.mm).toFixed(unit.digits)).join(' × ')
      return setPopup({
        title: 'That size is too big',
        message: `It needs ${next.cols.toLocaleString()} × ${next.rows.toLocaleString()} rings, and the limit is ${MAX} × ${MAX}.`,
        note: `The biggest size with these rings is about ${most} ${sizeForm.unit}.`,
        onCancel: () => setPopup(null),
      })
    }

    setSizeForm({ ...sizeForm, edited: false })
    confirmSize(next, () => applySize(next), () => setSizeForm(currentSize(sizeForm.unit)))
  }

  // ask first if this switches to the bigger layout
  function confirmSize(next, apply, cancel) {
    const goingBig = next.rows > LIMIT || next.cols > LIMIT
    if (!goingBig || big) return apply()

    setPopup({
      title: 'Switch to bigger layout?',
      message: 'This may cause it to look worse when zoomed out.',
      note: `Small layout limit: ${LIMIT} × ${LIMIT}`,
      confirmLabel: 'Switch',
      onConfirm: apply,
      onCancel: () => {
        cancel()
        setPopup(null)
      },
    })
  }

  // The + buttons: add rows or columns. The far edge stays put so the button stays under
  // the mouse, and it zooms out when the near edge would go off screen.
  function expand(side, amount) {
    const next = { ...size, [side]: Math.min(MAX, size[side] + amount) }
    confirmSize(next, () => {
      const [axis, length, other, across, edge] = side === 'cols'
        ? ['x', gridWidth, 'y', gridHeight(size.rows), RULER.left + ADD_BUTTON.gap]
        : ['y', gridHeight, 'x', gridWidth(size.cols), RULER.top + ADD_BUTTON.gap]
      const end = view[axis] + length(size[side]) * view.scale
      const cutOff = view[axis] >= edge && end - length(next[side]) * view.scale < edge
      const scale = cutOff ? clampScale((end - edge) / length(next[side])) : view.scale
      setView({
        scale,
        [axis]: end - length(next[side]) * scale,
        [other]: view[other] + (across * (view.scale - scale)) / 2,
      })
      keepView.current = true
      applySize(next)
      setSizeForm(currentSize(sizeForm.unit, next))
    }, () => {})
  }

  // ---------- zoom ----------
  function zoomAt(factor, sx, sy) {
    setView((v) => {
      const scale = clampScale(v.scale * factor)
      const k = scale / v.scale
      return { scale, x: sx - (sx - v.x) * k, y: sy - (sy - v.y) * k }
    })
  }

  const zoomCenter = (factor) => zoomAt(factor, screen.w / 2, screen.h / 2)

  function fit() {
    if (!screen.w) return
    const w = gridWidth(size.cols)
    const h = gridHeight(size.rows)
    const roomW = screen.w - RULER.left
    const roomH = screen.h - RULER.top
    const buttons = 2 * (ADD_BUTTON.size + ADD_BUTTON.gap)
    const scale = clampScale(Math.min(
      (roomW - buttons) / w, (roomH - buttons) / h, FIT_MAX_ZOOM * FIT_FILL))
    setView({
      scale,
      x: RULER.left + (roomW - w * scale) / 2,
      y: RULER.top + (roomH - h * scale) / 2,
    })
  }

  useEffect(() => {
    if (keepView.current) keepView.current = false
    else fit()
  }, [screen, size, weave])

  useEffect(() => {
    const canvas = canvasRef.current
    const observer = new ResizeObserver(([entry]) => {
      setScreen({ w: entry.contentRect.width, h: entry.contentRect.height })
    })
    observer.observe(canvas)

    function onWheel(e) {
      e.preventDefault()
      const r = canvas.getBoundingClientRect()
      zoomAt(Math.exp(-e.deltaY * WHEEL_SPEED), e.clientX - r.left, e.clientY - r.top)
    }
    canvas.addEventListener('wheel', onWheel, { passive: false })

    return () => {
      observer.disconnect()
      canvas.removeEventListener('wheel', onWheel)
    }
  }, [])

  // the rulers are painted, so repaint them once the font has loaded
  useEffect(() => {
    document.fonts.load(RULER.font).then(() => setFontReady(true), () => {})
  }, [])

  // ---------- keyboard ----------
  useEffect(() => {
    function down(e) {
      if (popup) {
        if (e.key === 'Escape') popup.onCancel()
        return
      }
      if (['INPUT', 'SELECT'].includes(e.target.tagName)) return
      if (e.code === 'Space') {
        e.preventDefault()
        setSpace(true)
      }
      if (e.key === 'Escape') setSelected(null)
      if ((e.key === 'Delete' || e.key === 'Backspace') && selected) {
        e.preventDefault()
        change(selected.ids, 0)
        setSelected(null)
      }
    }
    const up = (e) => e.code === 'Space' && setSpace(false)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  })

  // ---------- mouse ----------
  function getPoint(e) {
    const r = canvasRef.current.getBoundingClientRect()
    return {
      x: (e.clientX - r.left - view.x) / view.scale,
      y: (e.clientY - r.top - view.y) / view.scale,
    }
  }

  function paintLine(a, b) {
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / PAINT_STEP))
    const ids = []
    for (let i = 0; i <= steps; i++) {
      const p = { x: a.x + ((b.x - a.x) * i) / steps, y: a.y + ((b.y - a.y) * i) / steps }
      const id = spotAt(p, size.rows, size.cols)
      if (id !== null) ids.push(id)
    }
    change(ids, drag.current.value, drag.current.step)
  }

  function onDown(e) {
    e.preventDefault()
    if (drag.current) return
    document.activeElement.blur()
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = getPoint(e)
    const rightClick = e.button === RIGHT_BUTTON

    if (space || e.button === MIDDLE_BUTTON) {
      drag.current = { type: 'pan', x: e.clientX, y: e.clientY }
    } else if (mode === 'select') {
      drag.current = { type: 'box' }
      setSelected(null)
      setBox({ x1: p.x, y1: p.y, x2: p.x, y2: p.y, value: rightClick ? 0 : color })
    } else {
      const value = rightClick || mode === 'erase' ? 0 : color
      drag.current = { type: 'paint', value, step: { cells: [], was: [] }, last: p }
      setSelected(null)
      paintLine(p, p)
    }
  }

  function onMove(e) {
    const d = drag.current
    const p = getPoint(e)
    setHover(spotAt(p, size.rows, size.cols))

    if (d?.type === 'pan') {
      const dx = e.clientX - d.x
      const dy = e.clientY - d.y
      d.x = e.clientX
      d.y = e.clientY
      setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }))
    } else if (d?.type === 'box') {
      setBox((b) => b && { ...b, x2: p.x, y2: p.y })
    } else if (d?.type === 'paint') {
      paintLine(d.last, p)
      d.last = p
    }
  }

  function onUp(e) {
    if (drag.current?.type === 'box' && box) {
      const p = getPoint(e)
      const final = { ...box, x2: p.x, y2: p.y }
      const ids = spotsInBox(final, size.rows, size.cols)
      change(ids, final.value)

      if (final.value && ids.length) {
        setSelected({
          ids,
          x1: Math.min(final.x1, final.x2), y1: Math.min(final.y1, final.y2),
          x2: Math.max(final.x1, final.x2), y2: Math.max(final.y1, final.y2),
        })
      }
      setBox(null)
    }
    drag.current = null
  }

  // ---------- drawing ----------
  useEffect(() => {
    if (!screen.w) return
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const dpr = window.devicePixelRatio || 1
    canvas.width = screen.w * dpr
    canvas.height = screen.h * dpr

    const { scale, x, y } = view
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * x, dpr * y)
    const area = {
      x1: -x / scale,
      y1: -y / scale,
      x2: (screen.w - x) / scale,
      y2: (screen.h - y) / scale,
    }
    drawPiece(ctx, cells, size.rows, size.cols, area, detailScale, true)

    const detailed = isDetailed(detailScale)
    const boxStyle = box?.value ? FILL_BOX : REMOVE_BOX
    const stampId = (sprite, id) => stamp(ctx, sprite, Math.floor(id / MAX), id % MAX)

    if (box && detailed) {
      const sprite = box.value ? SPRITES.fill : SPRITES.remove
      ctx.globalAlpha = boxStyle.preview
      for (const id of spotsInBox(box, size.rows, size.cols)) {
        if (box.value || cells[id]) stampId(sprite, id)
      }
      ctx.globalAlpha = 1
    }

    if (detailed && !drag.current && mode !== 'select' && hover !== null &&
        (mode === 'erase' ? cells[hover] > 0 : cells[hover] !== color)) {
      ctx.globalAlpha = HOVER_OPACITY
      stampId(mode === 'erase' ? SPRITES.erase : previewFor(color), hover)
      ctx.globalAlpha = 1
    }

    const dashed = (r, color, shade) => {
      const left = Math.min(r.x1, r.x2)
      const top = Math.min(r.y1, r.y2)
      const w = Math.abs(r.x2 - r.x1)
      const h = Math.abs(r.y2 - r.y1)
      if (shade) {
        ctx.fillStyle = shade
        ctx.fillRect(left, top, w, h)
      }
      ctx.strokeStyle = color
      ctx.lineWidth = DASH_WIDTH / scale
      ctx.setLineDash(DASH.map((d) => d / scale))
      ctx.strokeRect(left, top, w, h)
      ctx.setLineDash([])
    }
    if (box) dashed(box, boxStyle.line, boxStyle.shade)
    if (selected) dashed(selected, SELECTED_LINE)

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0) // the ruler is drawn in screen pixels
    drawRuler(ctx, screen, view, EDGE, info.mmPerUnit)
  }, [cells, version, view, screen, size, box, hover, selected, mode, color, detailScale, weave, ring, fontReady])

  function savePng() {
    const w = gridWidth(size.cols)
    const h = gridHeight(size.rows)
    const scale = Math.min(EXPORT_MAX_SCALE, EXPORT_MAX_PIXELS / Math.max(w, h))
    const canvas = document.createElement('canvas')
    canvas.width = w * scale
    canvas.height = h * scale
    const ctx = canvas.getContext('2d')
    ctx.scale(scale, scale)
    drawPiece(ctx, cells, size.rows, size.cols, { x1: 0, y1: 0, x2: w, y2: h },
      big ? scale : 1, false)

    canvas.toBlob((blob) => {
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = 'chainmail.png'
      link.click()
      URL.revokeObjectURL(link.href)
    })
  }

  const sizeInput = {
    type: 'number',
    required: true,
    ...(UNITS[sizeForm.unit] ? { min: 0.01, step: 'any' } : { min: 1, max: MAX, step: 1 }),
    onChange: (e) => setSizeForm({ ...sizeForm, [e.target.name]: e.target.value, edited: true }),
  }

  // where the + buttons go: just past the grid's edge, halfway along the part you can see
  const { size: button, gap } = ADD_BUTTON
  const left = view.x + EDGE.x * view.scale
  const top = view.y + EDGE.y * view.scale
  const right = view.x + (gridWidth(size.cols) - EDGE.x) * view.scale
  const bottom = view.y + (gridHeight(size.rows) - EDGE.y) * view.scale
  const middle = (from, to, start, end) => (Math.max(from, start) + Math.min(to, end)) / 2 - button / 2
  const addButtons = [
    { side: 'cols', name: 'column', left: right + gap, top: middle(top, bottom, RULER.top, screen.h) },
    { side: 'rows', name: 'row', left: middle(left, right, RULER.left, screen.w), top: bottom + gap },
  ].filter((b) => size[b.side] < MAX && b.left >= RULER.left && b.top >= RULER.top &&
    b.left < screen.w && b.top < screen.h)

  return (
    <main>
      <header>
        <svg className="emblem" viewBox="0 0 64 28" aria-hidden="true">
          <ellipse cx="16" cy="14" rx="11" ry="12" />
          <ellipse cx="48" cy="14" rx="11" ry="12" />
          <ellipse cx="32" cy="14" rx="11" ry="12" />
        </svg>
        <h1>Chainmail Builder</h1>
        <p>Left-click to place, right-click to erase. Scroll to zoom, Space + drag to move.</p>
      </header>

      <div className="page">

        <div className="toolbar">
          <div className="group">
            {['place', 'erase', 'select'].map((m) => (
              <button key={m} className={mode === m ? 'active' : ''}
                onClick={() => { setMode(m); setSelected(null) }}>
                {m[0].toUpperCase() + m.slice(1)}
              </button>
            ))}
          </div>

          <div className="group" role="group" aria-label="Ring color">
            {RING_COLORS.map(({ name, tint }, i) => (
              <button key={name} className={`swatch ${color === i + 1 ? 'picked' : ''}`}
                title={name} aria-label={name} aria-pressed={color === i + 1}
                style={{ '--metal': tinted([205, 208, 214], tint) }}
                onClick={() => { setColor(i + 1); if (mode === 'erase') setMode('place') }} />
            ))}
          </div>

          <div className="group">
            <button onClick={undo} disabled={history.length === 0}>Undo</button>
            <button onClick={askClear}>Clear</button>
          </div>

          <div className="group">
            <button onClick={() => zoomCenter(1 / ZOOM_STEP)}>−</button>
            <span className="zoom">{Math.round(view.scale * 100)}%</span>
            <button onClick={() => zoomCenter(ZOOM_STEP)}>+</button>
            <button onClick={fit}>Fit</button>
          </div>

          <form className="group" onSubmit={resize}>
            <label>
              Width
              <input name="cols" {...sizeInput} value={sizeForm.cols} />
            </label>
            <label>
              Height
              <input name="rows" {...sizeInput} value={sizeForm.rows} />
            </label>
            <select name="unit" aria-label="Size unit" value={sizeForm.unit} onChange={changeUnit}>
              {['rings', ...Object.keys(UNITS)].map((u) => <option key={u}>{u}</option>)}
            </select>
            <button type="submit">Resize</button>
          </form>

          <div className="group">
            <button className={advanced ? 'active' : ''} onClick={() => setAdvanced(!advanced)}>
              Advanced
            </button>
          </div>

          <button className="primary" onClick={savePng}>Save PNG</button>
        </div>

        {advanced && (
          <AdvancedMenu ring={ring} onApply={(next) => { setRing(next); setSelected(null) }} />
        )}

        <div className="board">
          <canvas
            ref={canvasRef}
            style={{ cursor: space ? 'grab' : mode === 'select' ? 'crosshair' : 'pointer' }}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={() => { drag.current = null; setBox(null) }}
            onPointerLeave={() => setHover(null)}
            onMouseDown={(e) => e.preventDefault()}
            onContextMenu={(e) => e.preventDefault()}
          />
          {screen.w > 0 && addButtons.map(({ side, name, left, top }) => (
            <button key={side} className="add" aria-label={`Add a ${name}`}
              title={`Add a ${name} (Shift-click for ${ADD_MANY})`}
              style={{ left, top, width: button, height: button }}
              onClick={(e) => expand(side, e.shiftKey ? ADD_MANY : 1)}>
              <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                <path d="M6 0V12M0 6H12" stroke="currentColor" strokeWidth="2" />
              </svg>
            </button>
          ))}
        </div>

        <footer>
          {ringCount.toLocaleString()} rings{colorList.length > 1 && ` (${colorList.join(', ')})`} · grid ≈ {formatMm(widthMm)} × {formatMm(heightMm)} (estimate)
          {saveFailed && ' · ⚠ this browser is not saving your design'}
        </footer>
      </div>

      {popup && <Popup {...popup} />}
    </main>
  )
}