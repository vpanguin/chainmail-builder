// real jump ring sizes and the rules for them
export const DRAW_RADIUS = 30     // ring radius to the middle of the wire, before zoom
const MM_PER_INCH = 25.4

const MIN_AR = 2.9
const STIFF_AR = 3.3
const LOOSE_AR = 4.5
const MAX_AR = 6

// Ring colors. tint = how much red, green and blue the metal reflects (0 to 1).
// Designs store a color as its place in this list, starting from 1 (0 = no ring).
export const RING_COLORS = [
  { name: 'Silver', tint: [1, 1, 1] },
  { name: 'Gold', tint: [1, 0.78, 0.32] },
  { name: 'Copper', tint: [0.93, 0.55, 0.38] },
  { name: 'Black', tint: [0.3, 0.31, 0.34] },
  { name: 'Red', tint: [0.85, 0.16, 0.18] },
  { name: 'Blue', tint: [0.2, 0.42, 0.9] },
  { name: 'Green', tint: [0.2, 0.62, 0.36] },
  { name: 'Purple', tint: [0.55, 0.32, 0.85] },
]

// ruler correction: change these once you've measured a real swatch
export const RULER_CORRECTION = { x: 1, y: 1 }

export const GAUGES = { // wire diameter in mm
  AWG: { 12: 2.05, 14: 1.63, 16: 1.29, 18: 1.02, 20: 0.81, 22: 0.64, 24: 0.51 },
  SWG: { 12: 2.64, 14: 2.03, 16: 1.63, 18: 1.22, 20: 0.91, 22: 0.71, 24: 0.56 },
}

// How rings sit when the weave is spread open sideways, by aspect ratio.
// Worked out for rigid rings that touch but never pass through each other:
// tilt = lean in degrees, spacing = distance between rings in a row, in outer diameters.
const POSES = [
  { ar: 3, tilt: 33, spacing: 0.504 },
  { ar: 3.2, tilt: 30.5, spacing: 0.552 },
  { ar: 3.5, tilt: 30, spacing: 0.616 },
  { ar: 4, tilt: 28.5, spacing: 0.704 },
  { ar: 4.5, tilt: 28, spacing: 0.78 },
  { ar: 5, tilt: 27.5, spacing: 0.844 },
  { ar: 5.5, tilt: 27, spacing: 0.9 },
  { ar: 6, tilt: 26, spacing: 0.948 },
]

function poseFor(ar) {
  const x = Math.min(POSES.at(-1).ar, Math.max(POSES[0].ar, ar))
  const i = Math.max(1, POSES.findIndex((p) => p.ar >= x))
  const [a, b] = [POSES[i - 1], POSES[i]]
  const t = (x - a.ar) / (b.ar - a.ar)
  return {
    tilt: a.tilt + (b.tilt - a.tilt) * t,
    spacing: a.spacing + (b.spacing - a.spacing) * t,
  }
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
  const wire = (2 * DRAW_RADIUS) / (ar + 1) // true thickness, so touching rings look like they touch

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

  return {
    ok, message, ar, wire, ...poseFor(ar),
    mmPerUnit: (idMm + wd) / (2 * DRAW_RADIUS),
  }
}