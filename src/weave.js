import { DRAW_RADIUS as RADIUS, RING_COLORS } from './rings'
import { paintChromeRing, tintRing } from './chrome'

export const MAX = 500

const SPRITE_RES = 4
const MIN_RING_PIXELS = 12
const LAYERS = 4           // height slices per ring, so crossings overlap correctly
const SLICE_PADDING = 0.03 // radians, hides the seams between slices
const MESH_TILE = 6
const MESH_LINE = 1 / 6
const BLEED = 1

const COLORS = {
  // [width, color], width is in wire thicknesses
  shadow: [[1.7, 'rgba(12, 15, 24, 0.08)'], [1.5, 'rgba(12, 15, 24, 0.1)'], [1.25, 'rgba(12, 15, 24, 0.14)']],
  ghost: '#efefef',
  fill: '#a3c396',
  remove: '#fca5a5',
  erase: '#d9534f',
  farBackground: '#f3f3f3',
  mesh: [123, 128, 138],
  meshLine: [180, 185, 193],
}

export const tinted = (rgb, tint) => `rgb(${rgb.map((v, n) => Math.round(v * tint[n])).join(', ')})`

// builds everything needed to draw rings of one size (see describeRing)
export function createWeave({ wire, tilt, spacing }) {
  const OUTER = RADIUS + wire / 2
  const RADIUS_X = RADIUS * Math.cos((tilt * Math.PI) / 180) // tilted rings look narrower
  const DX = OUTER * 2 * spacing
  const DY = OUTER // rings two rows apart touch
  const MARGIN = Math.ceil(RADIUS + wire) // leaves room for shadows
  const NEIGHBOR = Math.hypot(DX / 2, DY)
  const HIT_RADIUS = NEIGHBOR / 2

  const spotX = (row, col) => MARGIN + col * DX + (row % 2) * (DX / 2)
  const spotY = (row) => MARGIN + row * DY
  const gridWidth = (cols) => MARGIN * 2 + (cols - 1) * DX + DX / 2
  const gridHeight = (rows) => MARGIN * 2 + (rows - 1) * DY
  // where the piece really starts, inside the margin
  const EDGE = { x: MARGIN - RADIUS_X - wire / 2, y: MARGIN - OUTER }
  const pieceWidth = (cols) => gridWidth(cols) - EDGE.x * 2
  const pieceHeight = (rows) => gridHeight(rows) - EDGE.y * 2

  // the grid whose piece comes closest to this size
  const gridForSize = (width, height) => ({
    rows: Math.max(1, 1 + Math.round((height - pieceHeight(1)) / DY)),
    cols: Math.max(1, 1 + Math.round((width - pieceWidth(1)) / DX)),
  })
  const isDetailed = (scale) => scale * OUTER * 2 >= MIN_RING_PIXELS

  function range(x1, y1, x2, y2, pad, rows, cols) {
    return {
      r0: Math.max(0, Math.ceil((y1 - pad - MARGIN) / DY)),
      r1: Math.min(rows - 1, Math.floor((y2 + pad - MARGIN) / DY)),
      c0: Math.max(0, Math.floor((x1 - pad - MARGIN - DX / 2) / DX)),
      c1: Math.min(cols - 1, Math.ceil((x2 + pad - MARGIN) / DX)),
    }
  }

  function spotAt(p, rows, cols) {
    const near = Math.round((p.y - MARGIN) / DY)
    let best = null
    let bestDistance = HIT_RADIUS
    for (let row = near - 1; row <= near + 1; row++) {
      if (row < 0 || row >= rows) continue
      const col = Math.round((p.x - spotX(row, 0)) / DX)
      if (col < 0 || col >= cols) continue
      const distance = Math.hypot(p.x - spotX(row, col), p.y - spotY(row))
      if (distance <= bestDistance) {
        best = row * MAX + col
        bestDistance = distance
      }
    }
    return best
  }

  function spotsInBox(b, rows, cols) {
    const [x1, x2] = [Math.min(b.x1, b.x2), Math.max(b.x1, b.x2)]
    const [y1, y2] = [Math.min(b.y1, b.y2), Math.max(b.y1, b.y2)]
    const { r0, r1, c0, c1 } = range(x1, y1, x2, y2, 0, rows, cols)
    const ids = []
    for (let row = r0; row <= r1; row++) {
      for (let col = c0; col <= c1; col++) {
        const x = spotX(row, col)
        if (x >= x1 && x <= x2) ids.push(row * MAX + col)
      }
    }
    return ids
  }

  // arcs are [from, to] pairs in radians
  function makeSprite(style, arcs = [[0, Math.PI * 2]]) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = MARGIN * 2 * SPRITE_RES
    const ctx = canvas.getContext('2d')
    ctx.scale(SPRITE_RES, SPRITE_RES)
    ctx.translate(MARGIN, MARGIN)
    for (const [width, color] of Array.isArray(style) ? style : [[1, style]]) {
      ctx.lineWidth = wire * width
      ctx.strokeStyle = color
      for (const [from, to] of arcs) {
        ctx.beginPath()
        ctx.ellipse(0, 0, RADIUS_X, RADIUS, 0, from, to)
        ctx.stroke()
      }
    }
    return canvas
  }

  const SPRITES = {
    ghost: makeSprite(COLORS.ghost),
    fill: makeSprite(COLORS.fill),
    remove: makeSprite(COLORS.remove),
    erase: makeSprite(COLORS.erase),
  }

  const chrome = paintChromeRing({
    half: MARGIN, resolution: SPRITE_RES, radiusX: RADIUS_X, radiusY: RADIUS, wire,
  })

  // Even rows lean right side up, odd rows left side up. Each ring is cut into
  // slices from its lowest part to its highest.
  const slices = (flip, ring) => {
    const side = flip ? -1 : 1
    return Array.from({ length: LAYERS }, (_, i) => {
      const arcs = (padding) => {
        const from = Math.acos((2 * (i + 1)) / LAYERS - 1) - padding
        const to = Math.acos((2 * i) / LAYERS - 1) + padding
        return [[from, to], [-to, -from]].map(([a, b]) => (flip ? [Math.PI - b, Math.PI - a] : [a, b]))
      }

      // cut this slice out of the chrome ring
      const metal = makeSprite([[1.2, '#000']], arcs(SLICE_PADDING))
      const cut = metal.getContext('2d')
      cut.setTransform(1, 0, 0, 1, 0, 0)
      cut.globalCompositeOperation = 'source-in'
      cut.drawImage(ring, 0, 0)

      // keep only the strip this slice covers, which is much faster to draw
      const ends = [i, i + 1].map((n) => side * RADIUS_X * ((2 * n) / LAYERS - 1))
      const x = Math.max(0, Math.floor(MARGIN + Math.min(...ends) - wire))
      const width = Math.min(MARGIN * 2, Math.ceil(MARGIN + Math.max(...ends) + wire)) - x
      const crop = (full) => {
        const image = document.createElement('canvas')
        image.width = width * SPRITE_RES
        image.height = full.height
        image.getContext('2d').drawImage(full, -x * SPRITE_RES, 0)
        return image
      }
      return {
        metal: crop(metal),
        shadow: crop(makeSprite(COLORS.shadow, arcs(0))),
        x, width,
      }
    })
  }

  // images for each color, made the first time that color is used
  const sliceCache = []
  function slicesFor(color) {
    if (!sliceCache[color]) {
      const ring = tintRing(chrome, RING_COLORS[color - 1].tint)
      sliceCache[color] = [slices(false, ring), slices(true, ring)]
    }
    return sliceCache[color]
  }

  const previewCache = []
  const previewFor = (color) =>
    (previewCache[color] ??= makeSprite(tinted([190, 194, 201], RING_COLORS[color - 1].tint)))

  // the pattern that stands in for rings when they're too small to see
  const meshCache = []
  function meshFor(color) {
    if (meshCache[color]) return meshCache[color]
    const { tint } = RING_COLORS[color - 1]
    const size = Math.round(MESH_TILE * (window.devicePixelRatio || 1))
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const mesh = canvas.getContext('2d')
    mesh.fillStyle = tinted(COLORS.mesh, tint)
    mesh.fillRect(0, 0, size, size)
    mesh.strokeStyle = tinted(COLORS.meshLine, tint)
    mesh.lineWidth = size * MESH_LINE
    mesh.beginPath()
    mesh.moveTo(0, 0)
    mesh.lineTo(size, size)
    mesh.moveTo(size, 0)
    mesh.lineTo(0, size)
    mesh.stroke()
    return (meshCache[color] = canvas)
  }

  function stamp(ctx, sprite, row, col) {
    ctx.drawImage(sprite, spotX(row, col) - MARGIN, spotY(row) - MARGIN, MARGIN * 2, MARGIN * 2)
  }

  function drawPiece(ctx, cells, rows, cols, area, scale, showGrid) {
    const { r0, r1, c0, c1 } = range(area.x1, area.y1, area.x2, area.y2, MARGIN, rows, cols)
    const each = (fn) => {
      for (let row = r0; row <= r1; row++) {
        for (let col = c0; col <= c1; col++) fn(row, col, cells[row * MAX + col])
      }
    }

    if (!isDetailed(scale)) {
      if (showGrid) {
        ctx.fillStyle = COLORS.farBackground
        ctx.fillRect(0, 0, gridWidth(cols), gridHeight(rows))
      }
      const paths = [] // one per color
      for (let row = r0; row <= r1; row++) {
        let start = c0
        for (let col = c0; col <= c1; col++) {
          const color = cells[row * MAX + col]
          if (col < c1 && cells[row * MAX + col + 1] === color) continue
          if (color) {
            paths[color] ??= new Path2D()
            paths[color].rect(spotX(row, start) - DX / 2, spotY(row) - DY / 2 - BLEED,
              (col + 1 - start) * DX + BLEED, DY + BLEED * 2)
          }
          start = col + 1
        }
      }
      const unzoom = ctx.getTransform().inverse() // keeps the pattern the same size at any zoom
      paths.forEach((path, color) => {
        const pattern = ctx.createPattern(meshFor(color), 'repeat')
        pattern.setTransform(unzoom)
        ctx.fillStyle = pattern
        ctx.fill(path)
      })
      return
    }

    // lowest slices first; each layer casts its shadow on the ones below it.
    // 'source-atop' keeps shadows on metal that's already drawn, never on the background
    for (let layer = 0; layer < LAYERS; layer++) {
      for (const part of ['shadow', 'metal']) {
        ctx.globalCompositeOperation = part === 'shadow' ? 'source-atop' : 'source-over'
        each((row, col, color) => {
          if (!color) return
          const slice = slicesFor(color)[row % 2][layer]
          ctx.drawImage(slice[part], spotX(row, col) - MARGIN + slice.x, spotY(row) - MARGIN,
            slice.width, MARGIN * 2)
        })
      }
    }

    // empty spots go behind the metal, so they don't catch shadows either
    ctx.globalCompositeOperation = 'destination-over'
    if (showGrid) each((row, col) => stamp(ctx, SPRITES.ghost, row, col))
    ctx.globalCompositeOperation = 'source-over'
  }

  return {
    EDGE, pieceWidth, pieceHeight, gridForSize,
    PAINT_STEP: HIT_RADIUS / 2,
    SPRITES, previewFor, spotAt, spotsInBox, isDetailed, gridWidth, gridHeight, stamp, drawPiece,
  }
}