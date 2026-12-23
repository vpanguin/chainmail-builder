// Paints one ring as chrome, copied from the "jump ring" Figma design. It has the same
// four layers: base metal, a white highlight, a dark line, and reflections on top.
// Sizes are in wire thicknesses, so the look scales to any gauge.

// base metal across the wire, from the inside of the ring (-1) to the outside (1)
const METAL = [
  [-1, [107, 107, 110]],
  [-0.64, [158, 158, 162]],
  [0, [189, 189, 193]],
  [0.64, [158, 158, 162]],
  [1, [107, 107, 110]],
]

// Soft circles drawn over the metal. The highlight is shifted up a little and the dark
// line down (negative), so the dark line sits just below the highlight all the way around.
const HIGHLIGHT = { color: 255, width: 0.25, up: 0.083 }
const DARK_LINE = { color: 20, width: 0.083, up: -0.167 }
const LINE_OFFSET = 0.083 // how much bigger both circles are than the middle of the wire
const LINE_BLUR = 0.042

// brightness of the reflections at the right, bottom, left and top of the ring (0 to 1)
const REFLECTIONS = [0.8, 0.2, 1, 0.2]
const REFLECTION_STRENGTH = 0.6

const mix = (a, b, t) => a + (b - a) * t

function metalColor(across) {
  const i = Math.max(1, METAL.findIndex(([at]) => at >= across))
  const [[from, a], [to, b]] = [METAL[i - 1], METAL[i]]
  return a.map((value, n) => mix(value, b[n], (across - from) / (to - from)))
}

// how much of a blurred line covers a point this far from its middle
function lineCoverage(distance, width) {
  const erf = (x) => {
    const k = 0.147 * x * x
    return Math.sign(x) * Math.sqrt(1 - Math.exp((-x * x * (4 / Math.PI + k)) / (1 + k)))
  }
  const edge = (side) => erf((width / 2 + side * distance) / (LINE_BLUR * Math.SQRT2))
  return (edge(1) + edge(-1)) / 2
}

function reflectionAt(angle) {
  const quarter = ((angle / (Math.PI / 2)) % 4 + 4) % 4
  const i = Math.floor(quarter)
  return mix(REFLECTIONS[i], REFLECTIONS[(i + 1) % 4], quarter - i)
}

// the same as Figma's Overlay blend mode, for values from 0 to 1
const overlay = (below, above) =>
  (below < 0.5 ? 2 * below * above : 1 - 2 * (1 - below) * (1 - above))

// color at a spot on a round ring; ovals are this, squashed
function chromeColor(angle, across, ringRadius) {
  const fromCenter = ringRadius + across / 2
  const x = fromCenter * Math.cos(angle)
  const y = fromCenter * Math.sin(angle)
  const reflection = reflectionAt(angle)
  const cover = ({ width, up }) =>
    lineCoverage(Math.hypot(x, y + up) - ringRadius - LINE_OFFSET, width)
  const [highlight, dark] = [cover(HIGHLIGHT), cover(DARK_LINE)]

  return metalColor(across).map((metal) => {
    const lit = mix(mix(metal, HIGHLIGHT.color, highlight), DARK_LINE.color, dark) / 255
    return mix(lit, overlay(lit, reflection), REFLECTION_STRENGTH) * 255
  })
}

// half = half the image size, radiusX and radiusY go to the middle of the wire
export function paintChromeRing({ half, resolution, radiusX, radiusY, wire }) {
  const canvas = document.createElement('canvas')
  const size = canvas.width = canvas.height = half * 2 * resolution
  const ctx = canvas.getContext('2d')
  const image = ctx.createImageData(size, size)

  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const x = (col + 0.5) / resolution - half
      const y = (row + 0.5) / resolution - half
      if (Math.abs(Math.hypot(x / radiusX, y / radiusY) - 1) * radiusX > wire / 2 + 1) continue

      // closest point on the middle of the wire
      let angle = Math.atan2(y / radiusY, x / radiusX)
      for (let i = 0; i < 4; i++) {
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
        const [dx, dy] = [radiusX * cos - x, radiusY * sin - y]
        const slope = -dx * radiusX * sin + dy * radiusY * cos
        const bend = (radiusX * sin) ** 2 + (radiusY * cos) ** 2
          - dx * radiusX * cos - dy * radiusY * sin
        angle -= slope / bend
      }
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)]

      // how far across the wire this is, from the inside of the ring (-1) to the outside (1)
      const [outX, outY] = [radiusY * cos, radiusX * sin]
      const offset = ((x - radiusX * cos) * outX + (y - radiusY * sin) * outY) / Math.hypot(outX, outY)
      const coverage = (wire / 2 - Math.abs(offset)) * resolution + 0.5
      if (coverage <= 0) continue
      const across = Math.max(-1, Math.min(1, offset / (wire / 2)))

      const at = (row * size + col) * 4
      chromeColor(angle, across, radiusY / wire).forEach((value, n) => { image.data[at + n] = value })
      image.data[at + 3] = Math.min(1, coverage) * 255
    }
  }
  ctx.putImageData(image, 0, 0)
  return canvas
}

// recolor a painted ring; the brightest spots stay close to white, so it still looks shiny
export function tintRing(ring, tint) {
  const canvas = document.createElement('canvas')
  canvas.width = ring.width
  canvas.height = ring.height
  const image = ring.getContext('2d').getImageData(0, 0, ring.width, ring.height)
  for (let i = 0; i < image.data.length; i += 4) {
    for (let n = 0; n < 3; n++) {
      const value = image.data[i + n]
      image.data[i + n] = value * mix(tint[n], 1, 0.6 * (value / 255) ** 4)
    }
  }
  canvas.getContext('2d').putImageData(image, 0, 0)
  return canvas
}
