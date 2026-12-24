// keeps the design in this browser, so it's still here after a refresh
import { MAX } from './weave'
import { RING_COLORS, describeRing } from './rings'

const KEY = 'chainmail-design'
const FIRST = 48 // character code of "0": an empty spot is "0", color 1 is "1", and so on

// Each row becomes a line of text like "0110022", without the empty spots at its end.
function packCells(cells) {
  const rows = []
  for (let row = 0; row < MAX; row++) {
    let text = ''
    for (let col = 0; col < MAX; col++) text += String.fromCharCode(FIRST + cells[row * MAX + col])
    rows.push(text.replace(/0+$/, ''))
  }
  return rows.join(',').replace(/,+$/, '')
}

function unpackCells(text) {
  const cells = new Uint8Array(MAX * MAX)
  text.split(',').slice(0, MAX).forEach((line, row) => {
    for (let col = 0; col < Math.min(line.length, MAX); col++) {
      const color = line.charCodeAt(col) - FIRST
      if (color > 0 && color <= RING_COLORS.length) cells[row * MAX + col] = color
    }
  })
  return cells
}

// returns false if the browser wouldn't store it
export function saveDesign({ size, ring, cells }) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ size, ring, cells: packCells(cells) }))
    return true
  } catch {
    return false
  }
}

// returns null if there's no saved design, or it can't be read
export function loadDesign() {
  try {
    const { size, ring, cells } = JSON.parse(localStorage.getItem(KEY))
    const fits = (n) => Number.isInteger(n) && n >= 1 && n <= MAX
    if (!fits(size.rows) || !fits(size.cols) || !describeRing(ring).ok) return null
    return { size, ring, cells: unpackCells(cells) }
  } catch {
    return null
  }
}
