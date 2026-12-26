import { artOf, cellsOf, quartered, type Art, type Cells } from '../blocks/art.ts'
import { PAPER } from '../blocks/draw/space.ts'
import { Drawing } from '../blocks/drawing.ts'
import { picture } from '../blocks/picture.ts'
import type { Block, Plan } from '../blocks/plan.ts'
import { BIG, SMALL, type Glyph } from '../page/glyphs.ts'
import { rich } from './rich.ts'

// the painter can't write. so whatever somebody wrote on a side of something goes back onto the painting afterwards, exactly where it is
// on the drawing, and it gets the light and the little stains of the wall it's on. a drawing without letters is his to paint

/** where on its paper the island lay when it was painted, and if its edges were full. it's guide.json */
export type Guide = { origin?: [number, number]; paper?: [number, number]; edges?: number } | null
type Pic = { width: number; height: number; data: Uint8ClampedArray }

// ---- which cells of a drawing are letters ----

interface Bit { c: number; x0: number; y0: number; x1: number; y1: number; at: number[] }
const wide = (b: Bit) => b.x1 - b.x0 + 1, high = (b: Bit) => b.y1 - b.y0 + 1

/** everything of one color that hangs together, corners too */
function bitsOf(cells: Cells, w: number, h: number): Bit[] {
  const seen = new Uint8Array(cells.length), out: Bit[] = []
  for (let i = 0; i < cells.length; i++) {
    if (!cells[i] || seen[i]) continue
    const c = cells[i], b: Bit = { c, x0: w, y0: h, x1: 0, y1: 0, at: [] }, line = [i]
    seen[i] = 1
    for (let p; (p = line.pop()) !== undefined; ) {
      const x = p % w, y = (p - x) / w
      b.at.push(p)
      b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y)
      for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) {
        const q = (y + dy) * w + x + dx
        if (x + dx >= 0 && x + dx < w && y + dy >= 0 && y + dy < h && !seen[q] && cells[q] === c) { seen[q] = 1; line.push(q) }
      }
    }
    out.push(b)
  }
  return out
}

/** the letters of the pad, without the empty rows round them. a dash and a dot look like anything, so they don't count alone */
const known = new Map<string, true>()
for (const set of [BIG, SMALL]) for (const g of (set as Map<string, Glyph>).values()) {
  const rows = [...g.rows]
  while (rows.length && !rows[0]) rows.shift()
  while (rows.length && !rows.at(-1)) rows.pop()
  const full = 2 ** g.w - 1
  if (rows.length > 2 && !rows.every((r) => r === full)) known.set(shapeOf(g.w, rows.map((r) => Array.from({ length: g.w }, (_, i) => (r >> (g.w - 1 - i)) & 1))), true)
}
function shapeOf(w: number, rows: number[][]): string {
  const cols = Array.from({ length: w }, (_, x) => rows.some((r) => r[x])), x0 = cols.indexOf(true), x1 = cols.lastIndexOf(true)
  return rows.map((r) => r.slice(x0, x1 + 1).join('')).join('/')
}
/** somebody typed it: the shape is one of the letters on the pad, in one of its sizes */
function typed(b: Bit, cells: Cells, w: number): boolean {
  for (const n of [1, 2, 3]) {
    if (wide(b) % n || high(b) % n || high(b) / n > 11 || wide(b) / n > 11) continue
    const W = wide(b) / n, H = high(b) / n, rows = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => (cells[(b.y0 + y * n) * w + b.x0 + x * n] === b.c ? 1 : 0)))
    if (rows.flat().filter(Boolean).length * n * n === b.at.length && known.has(shapeOf(W, rows))) return true
  }
  return false
}
/** it could be a letter somebody drew by hand: thin lines, taller than a speck, and not much wider than tall */
function drawnLike(b: Bit, cells: Cells, w: number): boolean {
  const W = wide(b), H = high(b)
  if (H < 4 || W > H * 2.2 || b.at.length < 5) return false
  const on = (p: number) => cells[p] === b.c
  let rim = 0
  for (const p of b.at) { const x = p % w; if (x === 0 || x === w - 1 || !on(p - 1) || !on(p + 1) || p < w || !on(p - w) || !on(p + w)) rim++ }
  const thick = (2 * b.at.length) / Math.max(1, rim)
  return thick <= Math.max(2.2, H * 0.45) && (b.at.length / (W * H) < 0.82 || W < H * 0.45)
}

/** the cells of a drawing that are letters, or null when there are none. a side can lie on its edge, so the words on it stand upright only after a quarter turn or two */
export function written(art: Art): Uint8Array | null {
  const { w, h } = art, cells = cellsOf(art)
  for (const n of [0, 1, 3, 2]) {
    const got = n % 2 ? writtenIn(quartered(cells, w, h, n), h, w) : writtenIn(quartered(cells, w, h, n), w, h)
    if (got) return n % 2 ? quartered(got, h, w, 4 - n) : quartered(got, w, h, n)
  }
  return null
}
/** one letter somebody typed is enough, and by hand it takes two next to each other */
function writtenIn(cells: Cells, w: number, h: number): Uint8Array | null {
  const all = bitsOf(cells, w, h).filter((b) => b.at.length < cells.length * 0.5), sure = new Set(all.filter((b) => typed(b, cells, w))), out = new Uint8Array(cells.length)
  const near = (a: Bit, b: Bit) => { const over = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) + 1, gap = Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1) - 1, big = Math.max(high(a), high(b)); return a.c === b.c && over >= Math.min(high(a), high(b)) * 0.55 && gap <= big * 1.1 + 1 }
  const like = all.filter((b) => !sure.has(b) && drawnLike(b, cells, w))
  // letters in one line that aren't all the same. five windows in a row are no word
  const rows: Bit[][] = []
  for (const b of like) {
    const with_ = rows.filter((r) => r.some((q) => near(q, b) && high(q) < high(b) * 1.8 && high(b) < high(q) * 1.8)), one = [b, ...with_.flat()]
    for (const r of with_) rows.splice(rows.indexOf(r), 1)
    rows.push(one)
  }
  const shape = (b: Bit) => { let s = `${wide(b)} ${high(b)} `; for (const p of [...b.at].sort((x, y) => x - y)) s += `${p - b.at[0]},`; return s }
  for (const r of rows) if (r.length > 1 && r.length < 40 && new Set(r.map(shape)).size > 1) for (const b of r) sure.add(b)
  if (!sure.size) return null
  // the dot on an i, a dash, and whatever else stands in the same line
  const done = [...sure]
  for (const b of all) if (!sure.has(b) && b.at.length < 400 && done.some((s) => s.c === b.c && b.y0 >= s.y0 - high(s) * 0.4 && b.y1 <= s.y1 + high(s) * 0.4 && Math.max(b.x0, s.x0) - Math.min(b.x1, s.x1) - 1 <= high(s) && wide(b) <= high(s) * 1.5)) sure.add(b)
  for (const b of sure) for (const p of b.at) out[p] = 1
  return out
}

/** the same drawing without its letters: what's round a letter goes on under it */
function wiped(art: Art, letters: Uint8Array): Art | undefined {
  const { w, h } = art, cells = Uint8Array.from(cellsOf(art)), todo = Uint8Array.from(letters)
  let line: number[] = []
  for (let i = 0; i < cells.length; i++) if (!todo[i]) line.push(i)
  while (line.length) {
    const next: number[] = []
    for (const p of line) { const x = p % w; for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < w * h && todo[q]) { todo[q] = 0; cells[q] = cells[p]; next.push(q) } }
    line = next
  }
  return artOf(cells, w, h, art.colors, { ...(art.turn !== undefined && { turn: art.turn }), ...(art.tilt !== undefined && { tilt: art.tilt }) })
}

/** the plan without a single letter, or null when nobody wrote anything */
export function unwritten(plan: Plan): Plan | null {
  let any = false
  const clean = (all: Record<string, Art> | undefined) => {
    if (!all) return all
    const out: Record<string, Art> = {}
    for (const [side, art] of Object.entries(all)) { const m = written(art), now = m ? wiped(art, m) : art; if (m) any = true; if (now) out[side] = now }
    return Object.keys(out).length ? out : undefined
  }
  const blocks = plan.blocks.map((b): Block => (b.hidden || (!b.art && !b.parts?.some((p) => p.art)) ? b : { ...b, ...(b.art && { art: clean(b.art) }), ...(b.parts && { parts: b.parts.map((p) => (p.art ? { ...p, art: clean(p.art) } : p)) }) }))
  return any ? { ...plan, blocks } : null
}

// ---- onto the painting ----

const light = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b
const apart = (a: ArrayLike<number>, i: number, b: ArrayLike<number>, k: number) => Math.abs(a[i] - b[k]) + Math.abs(a[i + 1] - b[k + 1]) + Math.abs(a[i + 2] - b[k + 2])

/** a soft middle of what's round every pixel of a box, out of the pixels that count */
function soft(from: Float32Array, counts: Uint8Array, w: number, h: number, r: number): Float32Array {
  const pass = (v: Float32Array) => {
    const t = new Float32Array(v.length), o = new Float32Array(v.length)
    for (let y = 0; y < h; y++) { let s = 0; for (let x = -r; x < w; x++) { if (x + r < w) s += v[y * w + x + r]; if (x - r - 1 >= 0) s -= v[y * w + x - r - 1]; if (x >= 0) t[y * w + x] = s } }
    for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y < h; y++) { if (y + r < h) s += t[(y + r) * w + x]; if (y - r - 1 >= 0) s -= t[(y - r - 1) * w + x]; if (y >= 0) o[y * w + x] = s } }
    return o
  }
  const n = pass(pass(Float32Array.from(counts))), out = new Float32Array(w * h * 3)
  for (let c = 0; c < 3; c++) { const v = pass(pass(Float32Array.from({ length: w * h }, (_, i) => (counts[i] ? from[i * 3 + c] : 0)))); for (let i = 0; i < w * h; i++) out[i * 3 + c] = n[i] > 0.5 ? v[i] / n[i] : NaN }
  return out
}

/** the painting with the words of the drawing on it again. it's the same picture when there are none, or when it isn't the painting of this drawing */
export function lettered<T extends Pic>(p: T, plan: Plan, guide: Guide, make: (w: number, h: number) => T): T {
  const { width: W, height: H } = p, own = { ...plan, ...(guide?.origin && { origin: guide.origin }), ...(guide?.paper && { paper: guide.paper }) }
  if (!unwritten(own)) return p
  // the plants at the edges stand in front of a wall sometimes, so they have to be on both pictures
  const full = guide?.edges ? rich(own) : own, da = new Drawing().draw(full), a = picture(da, null), b = picture(new Drawing().draw(unwritten(full)!), null)
  if (a.w !== W || a.h !== H) return p
  const who = new Int32Array(W * H), ink = new Uint8Array(W * H)
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
    const px = x - a.origin[0] + PAPER.cx, py = y - a.origin[1] + PAPER.cy
    if (px < 0 || py < 0 || px >= PAPER.w || py >= PAPER.h) continue
    if (da.sheet.part[py * PAPER.w + px]) who[i] = da.sheet.who[py * PAPER.w + px] + 1
    if (a.rgba[i * 4 + 3] && apart(a.rgba, i * 4, b.rgba, i * 4) > 18) ink[i] = 1
  }
  const out = make(W, H), d = out.data
  d.set(p.data)
  for (const word of words(ink, who, W, H)) write(word, p, d, a.rgba, b.rgba, ink, who)
  return out
}

interface Word { x0: number; y0: number; x1: number; y1: number; who: number }
/** the letters that stand close together on the same thing. every one of these gets its own light */
function words(ink: Uint8Array, who: Int32Array, W: number, H: number): Word[] {
  const seen = new Uint8Array(ink.length), out: Word[] = [], R = 7
  for (let i = 0; i < ink.length; i++) {
    if (!ink[i] || seen[i]) continue
    const q: Word = { x0: W, y0: H, x1: 0, y1: 0, who: who[i] }, line = [i]
    seen[i] = 1
    for (let p; (p = line.pop()) !== undefined; ) {
      const x = p % W, y = (p - x) / W
      q.x0 = Math.min(q.x0, x); q.x1 = Math.max(q.x1, x); q.y0 = Math.min(q.y0, y); q.y1 = Math.max(q.y1, y)
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const k = (y + dy) * W + x + dx; if (x + dx >= 0 && x + dx < W && y + dy >= 0 && y + dy < H && ink[k] && !seen[k] && who[k] === q.who) { seen[k] = 1; line.push(k) } }
    }
    out.push(q)
  }
  return out
}

function write(q: Word, p: Pic, d: Uint8ClampedArray, a: Uint8ClampedArray, b: Uint8ClampedArray, ink: Uint8Array, who: Int32Array) {
  const W = p.width, H = p.height, tall = q.y1 - q.y0 + 1, room = Math.max(8, Math.round(tall * 0.7)), x0 = Math.max(0, q.x0 - room), y0 = Math.max(0, q.y0 - room), w = Math.min(W, q.x1 + room + 1) - x0, h = Math.min(H, q.y1 + room + 1) - y0, n = w * h, at = (i: number) => (y0 + ((i / w) | 0)) * W + x0 + (i % w)
  // the side the letters are on: the same thing, in one of the colors it has under them
  const under: number[][] = [], side = new Uint8Array(n), here = new Uint8Array(n), was = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) { const k = at(i); if (ink[k] && who[k] === q.who) { here[i] = 1; if (under.length < 24 && !under.some((u) => apart(u, 0, b, k * 4) < 14)) under.push([b[k * 4], b[k * 4 + 1], b[k * 4 + 2]]) } }
  let many = 0
  for (let i = 0; i < n; i++) {
    const k = at(i)
    for (let c = 0; c < 3; c++) was[i * 3 + c] = p.data[k * 4 + c]
    if (who[k] !== q.who || !p.data[k * 4 + 3]) continue
    if (here[i] || under.some((u) => apart(u, 0, b, k * 4) < 30)) { side[i] = 1; many++ }
  }
  if (many < 12) return
  // the wall as the painter left it, without what he scribbled where the letters are
  const mid = [0, 1, 2].map((c) => { const v: number[] = []; for (let i = 0; i < n; i++) if (side[i]) v.push(was[i * 3 + c]); v.sort((x, y) => x - y); return v[v.length >> 1] })
  let clean = Uint8Array.from(side, (s, i) => (s && apart(was, i * 3, mid, 0) < 105 ? 1 : 0)), wall = soft(was, clean, w, h, Math.max(4, Math.round(tall * 0.35)))
  clean = Uint8Array.from(side, (s, i) => (s && !Number.isNaN(wall[i * 3]) && apart(was, i * 3, wall, i * 3) < 66 ? 1 : 0))
  wall = soft(was, clean, w, h, Math.max(4, Math.round(tall * 0.35)))
  for (let i = 0; i < n; i++) if (Number.isNaN(wall[i * 3])) for (let c = 0; c < 3; c++) wall[i * 3 + c] = mid[c]
  // what the painter wrote is what isn't wall, close to the letters. leaves that hang into it from outside stay
  const close = new Uint8Array(n), D = Math.max(3, Math.round(tall * 0.22)), ink_ = [0, 0, 0]
  let inks = 0
  for (let i = 0; i < n; i++) if (here[i]) {
    const x = i % w, y = (i / w) | 0, k = at(i) * 4
    for (let c = 0; c < 3; c++) ink_[c] += a[k + c]
    inks++
    for (let dy = -D; dy <= D; dy++) for (let dx = -D; dx <= D; dx++) if (x + dx >= 0 && x + dx < w && y + dy >= 0 && y + dy < h) close[(y + dy) * w + x + dx] = 1
  }
  for (let c = 0; c < 3; c++) ink_[c] /= inks
  const mess = new Uint8Array(n), seen = new Uint8Array(n), front = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    if (seen[i] || !close[i] || !side[i] || clean[i]) continue
    const line = [i], all: number[] = []
    let far = 0, near = 0
    seen[i] = 1
    for (let k; (k = line.pop()) !== undefined; ) {
      all.push(k)
      if (!close[k] || !side[k]) far++
      if (apart(was, k * 3, ink_, 0) < 120) near++
      const x = k % w
      for (const m of [x > 0 ? k - 1 : -1, x < w - 1 ? k + 1 : -1, k - w, k + w]) if (m >= 0 && m < n && !seen[m] && !clean[m]) { seen[m] = 1; line.push(m) }
    }
    // a scribble stays close to where the letters are, or it has their color. anything else is a thing of its own, and it stays
    const scribble = far < all.length * 0.3 || near > all.length * 0.5
    for (const k of all) if (!scribble) front[k] = all.length > 40 ? 1 : 0; else if (side[k] && close[k]) mess[k] = 1
  }
  // under the scribbles the wall goes on with what's next to them, so its bricks and stains don't stop
  let line: number[] = []
  const has = new Uint8Array(n), wallAt = Float32Array.from(was)
  for (let i = 0; i < n; i++) if (clean[i]) { has[i] = 1; line.push(i) }
  while (line.length) {
    const next: number[] = []
    for (const k of line) { const x = k % w; for (const m of [x > 0 ? k - 1 : -1, x < w - 1 ? k + 1 : -1, k - w, k + w]) if (m >= 0 && m < n && !has[m] && mess[m]) { has[m] = 1; for (let c = 0; c < 3; c++) wallAt[m * 3 + c] = wallAt[k * 3 + c] * 0.6 + wall[m * 3 + c] * 0.4; next.push(m) } }
    line = next
  }
  for (let i = 0; i < n; i++) {
    const k = at(i) * 4
    if (mess[i]) for (let c = 0; c < 3; c++) d[k + c] = has[i] ? wallAt[i * 3 + c] : wall[i * 3 + c]
    if (!here[i] || front[i]) continue
    // as much lighter or darker as the wall got from the drawing to the painting, a bit of its color, and its grain
    const [r, g, bl] = [wall[i * 3], wall[i * 3 + 1], wall[i * 3 + 2]], lw = Math.max(8, light(r, g, bl)), lb = Math.max(8, light(b[k], b[k + 1], b[k + 2])), gain = Math.max(0.55, Math.min(1.3, lw / lb)), grain = has[i] || clean[i] ? Math.max(0.86, Math.min(1.12, light(wallAt[i * 3], wallAt[i * 3 + 1], wallAt[i * 3 + 2]) / lw)) : 1
    const now = [0, 1, 2].map((c) => { const tint = Math.max(0.75, Math.min(1.25, (([r, g, bl][c] / lw) * lb) / Math.max(8, b[k + c]))); return a[k + c] * gain * tint ** 0.35 * grain })
    // it has to stay as easy to read as on the drawing
    const la = light(now[0], now[1], now[2]), want = light(a[k], a[k + 1], a[k + 2]) - light(b[k], b[k + 1], b[k + 2]), need = Math.sign(want || 1) * Math.min(Math.abs(want) * 0.7, 70), more = Math.sign(want || 1) * (need - (la - lw)) > 0 ? need - (la - lw) : 0
    for (let c = 0; c < 3; c++) d[k + c] = Math.max(6, Math.min(250, now[c] + more))
  }
}
