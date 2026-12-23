import { DRAW_RADIUS as RADIUS } from './rings'

export const MAX = 500

const GAP_PER_WIRE = 0.1   // space between neighbors in a row: higher = looser
const ROW_RATIO = 0.5      // row spacing, as a fraction of column spacing
const SPRITE_RES = 4
const MIN_RING_PIXELS = 12
const PATCH_PADDING = 1
const MESH_TILE = 6
const MESH_LINE = 1 / 6
const BLEED = 1

const COLORS = {
  metal: [[0, '#1f2226'], [0.38, '#b9bec6'], [0.67, '#9da2ab'], [1, '#464b54']],
  ghost: '#f1f1f4',
  fill: '#93c5fd',
  remove: '#fca5a5',
  place: '#8b9099',
  erase: '#d9534f',
  farBackground: '#f4f4f6',
  mesh: '#7b808a',
  meshLine: '#b4b9c1',
}

// builds everything needed to draw rings with a given wire thickness
export function createWeave(WIRE) {
  const INNER = RADIUS - WIRE / 2
  const OUTER = RADIUS + WIRE / 2
  const DX = OUTER * 2 + WIRE * GAP_PER_WIRE
  const DY = DX * ROW_RATIO
  const MARGIN = Math.ceil(OUTER) + 1
  const NEIGHBOR = Math.hypot(DX / 2, DY)
  const HIT_RADIUS = NEIGHBOR / 2

  const spotX = (row, col) => MARGIN + col * DX + (row % 2) * (DX / 2)
  const spotY = (row) => MARGIN + row * DY
  const gridWidth = (cols) => MARGIN * 2 + (cols - 1) * DX + DX / 2
  const gridHeight = (rows) => MARGIN * 2 + (rows - 1) * DY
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

  function makeSprite(style, from = 0, to = 360) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = MARGIN * 2 * SPRITE_RES
    const ctx = canvas.getContext('2d')
    ctx.scale(SPRITE_RES, SPRITE_RES)
    ctx.translate(MARGIN, MARGIN)
    ctx.lineWidth = WIRE
    if (Array.isArray(style)) {
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, OUTER)
      for (const [t, color] of style) g.addColorStop((INNER + t * WIRE) / OUTER, color)
      ctx.strokeStyle = g
    } else {
      ctx.strokeStyle = style
    }
    ctx.beginPath()
    ctx.arc(0, 0, RADIUS, (from * Math.PI) / 180, (to * Math.PI) / 180)
    ctx.stroke()
    return canvas
  }

  const SPRITES = {
    silver: makeSprite(COLORS.metal),
    ghost: makeSprite(COLORS.ghost),
    fill: makeSprite(COLORS.fill),
    remove: makeSprite(COLORS.remove),
    place: makeSprite(COLORS.place),
    erase: makeSprite(COLORS.erase),
  }

  // which angles of a ring are crossed by its lower-right neighbor
  const spreads = []
  for (const r of [INNER, RADIUS, OUTER]) {
    for (const s of [INNER, OUTER]) {
      const cos = (r * r + NEIGHBOR * NEIGHBOR - s * s) / (2 * r * NEIGHBOR)
      spreads.push((Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI)
    }
  }
  const near = Math.min(...spreads) - PATCH_PADDING
  const far = Math.max(...spreads) + PATCH_PADDING
  const toward = (Math.atan2(DY, DX / 2) * 180) / Math.PI

  const upper = [toward - far, toward - near]
  const lower = [toward + near, toward + far]
  const mirror = ([a, b]) => [180 - b, 180 - a]
  const patch = ([from, to]) => makeSprite(COLORS.metal, from, to)
  const PATCHES = {
    even: { right: patch(upper), left: patch(mirror(lower)) },
    odd: { right: patch(lower), left: patch(mirror(upper)) },
  }

  const meshSize = Math.round(MESH_TILE * (window.devicePixelRatio || 1))
  const MESH = document.createElement('canvas')
  MESH.width = MESH.height = meshSize
  const mesh = MESH.getContext('2d')
  mesh.fillStyle = COLORS.mesh
  mesh.fillRect(0, 0, meshSize, meshSize)
  mesh.strokeStyle = COLORS.meshLine
  mesh.lineWidth = meshSize * MESH_LINE
  mesh.beginPath()
  mesh.moveTo(0, 0)
  mesh.lineTo(meshSize, meshSize)
  mesh.moveTo(meshSize, 0)
  mesh.lineTo(0, meshSize)
  mesh.stroke()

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
      ctx.beginPath()
      for (let row = r0; row <= r1; row++) {
        let start = -1
        for (let col = c0; col <= c1 + 1; col++) {
          const on = col <= c1 && cells[row * MAX + col]
          if (on && start < 0) start = col
          if (!on && start >= 0) {
            ctx.rect(spotX(row, start) - DX / 2, spotY(row) - DY / 2 - BLEED,
              (col - start) * DX + BLEED, DY + BLEED * 2)
            start = -1
          }
        }
      }
      ctx.save()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.fillStyle = ctx.createPattern(MESH, 'repeat')
      ctx.fill()
      ctx.restore()
      return
    }

    if (showGrid) each((row, col) => stamp(ctx, SPRITES.ghost, row, col))
    each((row, col, on) => on && stamp(ctx, SPRITES.silver, row, col))
    each((row, col, on) => {
      if (!on || row + 1 >= rows) return
      const odd = row % 2
      const right = col + odd
      const left = right - 1
      const arcs = odd ? PATCHES.odd : PATCHES.even
      if (right < cols && cells[(row + 1) * MAX + right]) stamp(ctx, arcs.right, row, col)
      if (left >= 0 && cells[(row + 1) * MAX + left]) stamp(ctx, arcs.left, row, col)
    })
  }

  return {
    EDGE: MARGIN - OUTER, // where the piece really starts
    PAINT_STEP: HIT_RADIUS / 2,
    SPRITES, spotAt, spotsInBox, isDetailed, gridWidth, gridHeight, stamp, drawPiece,
  }
}