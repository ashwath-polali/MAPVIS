import type { Cells } from '../blocks/art.ts'
import { BIG, SMALL } from './glyphs.ts'

export type PadTool = 'move' | 'pencil' | 'line' | 'box' | 'circle' | 'fill' | 'text' | 'eraser' | 'pick'
export type Cell = [number, number]

/** every cell from one to another */
export function lineOf(x0: number, y0: number, x1: number, y1: number): Cell[] {
  const out: Cell[] = [], dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1
  for (let x = x0, y = y0, e = dx + dy; ; ) {
    out.push([x, y])
    if (x === x1 && y === y1) return out
    const e2 = 2 * e
    if (e2 >= dy) (e += dy), (x += sx)
    if (e2 <= dx) (e += dx), (y += sy)
  }
}
/** the same cells with a thicker pencil */
export function thick(cells: Cell[], size: number): Cell[] {
  if (size < 2) return cells
  const from = -Math.floor((size - 1) / 2), out: Cell[] = []
  for (const [x, y] of cells) for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) out.push([x + from + i, y + from + j])
  return out
}
const sorted = (a: number, b: number) => (a < b ? [a, b] : [b, a])
export function boxOf(ax: number, ay: number, bx: number, by: number, full: boolean, size: number): Cell[] {
  const [x0, x1] = sorted(ax, bx), [y0, y1] = sorted(ay, by), out: Cell[] = []
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (full || x - x0 < size || x1 - x < size || y - y0 < size || y1 - y < size) out.push([x, y])
  return out
}
/** a circle, or a longer one when the box isn't square */
export function roundOf(ax: number, ay: number, bx: number, by: number, full: boolean, size: number): Cell[] {
  const [x0, x1] = sorted(ax, bx), [y0, y1] = sorted(ay, by), cx = (x0 + x1 + 1) / 2, cy = (y0 + y1 + 1) / 2, rx = (x1 - x0 + 1) / 2, ry = (y1 - y0 + 1) / 2, out: Cell[] = []
  const on = (x: number, y: number, less = 0) => rx > less && ry > less && ((x + 0.5 - cx) / (rx - less)) ** 2 + ((y + 0.5 - cy) / (ry - less)) ** 2 <= 1
  const edge = (x: number, y: number) => (size < 2 ? !on(x - 1, y) || !on(x + 1, y) || !on(x, y - 1) || !on(x, y + 1) : !on(x, y, size))
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (on(x, y) && (full || edge(x, y))) out.push([x, y])
  return out
}
/** everything of one color that hangs together */
export function flood(cells: Cells, w: number, h: number, x: number, y: number, inside: (i: number) => boolean): Cell[] {
  const from = y * w + x, was = cells[from], out: Cell[] = [], seen = new Uint8Array(cells.length), line = [from]
  if (!inside(from)) return out
  seen[from] = 1
  for (let i; (i = line.pop()) !== undefined; ) {
    const cx = i % w, cy = (i - cx) / w
    out.push([cx, cy])
    for (const k of [cx > 0 ? i - 1 : -1, cx < w - 1 ? i + 1 : -1, cy > 0 ? i - w : -1, cy < h - 1 ? i + w : -1]) if (k >= 0 && !seen[k] && cells[k] === was && inside(k)) (seen[k] = 1), line.push(k)
  }
  return out
}
/** words as cells, and how much room they take. size 1 is tiny, 2 is the letters of this page, and then twice and three times that */
export function lettersOf(text: string, size: number): { w: number; h: number; cells: Cell[] } {
  const tiny = size < 2, set = tiny ? SMALL : BIG, times = Math.max(1, size - 1), cells: Cell[] = [], [top, high] = tiny ? [0, 5] : [3, 8]
  let x = 0
  for (const c of tiny ? text.toUpperCase() : text) {
    const g = set.get(c)
    if (!g) { x += tiny ? 2 : 4; continue }
    g.rows.forEach((row, y) => { for (let i = 0; i < g.w; i++) if ((row >> (g.w - 1 - i)) & 1) for (let a = 0; a < times; a++) for (let b = 0; b < times; b++) cells.push([(x + i) * times + a, (y - top) * times + b]) })
    x += g.w + 1
  }
  return { w: Math.max(0, x - 1) * times, h: high * times, cells }
}
/** the same cells once more on the other side of a line. at is that line, between two cells */
export const mirrored = (cells: Cell[], at: number): Cell[] => [...cells, ...cells.map(([x, y]): Cell => [2 * at - 1 - x, y])]
/** a corner that makes a line go straight or a box a square */
export function straight(tool: PadTool, x0: number, y0: number, x: number, y: number): Cell {
  const dx = x - x0, dy = y - y0, ax = Math.abs(dx), ay = Math.abs(dy), most = Math.max(ax, ay)
  if (tool === 'line' || tool === 'pencil' || tool === 'eraser') return ax > 2 * ay ? [x, y0] : ay > 2 * ax ? [x0, y] : [x0 + Math.sign(dx) * most, y0 + Math.sign(dy) * most]
  return [x0 + (Math.sign(dx) || 1) * most, y0 + (Math.sign(dy) || 1) * most]
}
