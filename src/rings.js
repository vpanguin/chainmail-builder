// real jump ring sizes and the rules for them
export const DRAW_RADIUS = 30     // ring radius on screen, before zoom
const DRAWN_WIRE_SCALE = 0.7      // draw wire thinner than true, so it's readable
const MAX_DRAWN_WIRE = 11
const MM_PER_INCH = 25.4

const MIN_AR = 2.9
const STIFF_AR = 3.3
const LOOSE_AR = 4.5
const MAX_AR = 6

// ruler correction: change these once you've measured a real swatch
export const RULER_CORRECTION = { x: 1, y: 1 }

export const GAUGES = { // wire diameter in mm
  AWG: { 12: 2.05, 14: 1.63, 16: 1.29, 18: 1.02, 20: 0.81, 22: 0.64, 24: 0.51 },
  SWG: { 12: 2.64, 14: 2.03, 16: 1.63, 18: 1.22, 20: 0.91, 22: 0.71, 24: 0.56 },
}

export const DEFAULT_RING = { system: 'AWG', gauge: '18', id: '4.5', unit: 'mm' }

export function describeRing({ system, gauge, id, unit }) {
  const [top, bottom = 1] = String(id).split('/').map(Number) // allows "5/32"
  const idMm = (top / bottom) * (unit === 'in' ? MM_PER_INCH : 1)
  if (!Number.isFinite(idMm) || idMm <= 0) {
    return { ok: false, message: 'Enter an inner diameter, like 4 or 5/32.' }
  }

  const wd = GAUGES[system][gauge]
  const ar = idMm / wd
  const od = idMm + 2 * wd
  const trueWire = (2 * DRAW_RADIUS) / (ar + 1)
  const wire = Math.min(trueWire * DRAWN_WIRE_SCALE, MAX_DRAWN_WIRE)

  let ok = true
  let message = 'Good ratio for European 4-in-1.'
  if (ar < MIN_AR) {
    ok = false
    message = 'No: the rings are too tight to weave European 4-in-1.'
  } else if (ar > MAX_AR) {
    ok = false
    message = 'No: the rings are too loose to hold the pattern.'
  } else if (ar < STIFF_AR) {
    message = 'This will work, but it will be stiff.'
  } else if (ar > LOOSE_AR) {
    message = 'This will work, but it will be loose.'
  }

  return { ok, message, ar, wire, mmPerUnit: od / (2 * DRAW_RADIUS + wire) }
}