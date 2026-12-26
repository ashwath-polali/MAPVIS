import type { Named } from './draw/ground.ts'
import type { Cast } from './draw/light.ts'
import { castOf } from './draw/light.ts'
import type { Line, Pt } from './draw/lines.ts'
import type { Sprite } from './draw/pen.ts'
import type { Rect } from './draw/space.ts'
import { STEP, around, isEmpty, nothing } from './draw/space.ts'

/** something drawn on its own, with what the walk has to know about it */
export interface Piece {
  who: number
  b: Named
  s: Sprite
  flags?: Uint8Array
  cast: Cast
  solid: Line[]
  over: Line[]
  z: number
  /** how many thousandths of a second it took to draw */
  took?: number
  /** pushed along instead of drawn again. `whole` when it looks just like a new one */
  pushed?: 'whole' | 'about'
  /** a hole: where it starts at every pixel, and where Thor gets through. `s` is where it ends */
  front?: Sprite
  open?: Line[]
  /** the thing before the holes went through it */
  whole?: Piece
  /** what else it was drawn for */
  how?: string
  /** the one that was really drawn, and how far this one lies from it */
  root?: { p: Piece; by: Pt; h: number }
}

/** the picture of a block at the spot it was moved to */
export function pushed(from: Piece, b: Named, by: Pt, up: number, whole = false): Piece {
  const p = from.root?.p ?? from, x = by[0] + (from.root?.by[0] ?? 0), y = by[1] + (from.root?.by[1] ?? 0), h = up + (from.root?.h ?? 0)
  const over = Math.round((x - y) * STEP), down = Math.round(((x + y) * STEP) / 2 - h * STEP), move = (r: Rect) => ({ x0: r.x0 + over, y0: r.y0 + down, x1: r.x1 + over, y1: r.y1 + down })
  const casts = p.s.casts.map((c) => c.map((v, i) => v + [x, y, h][i % 3])), s = { ...p.s, ...move(p.s), near: higher(p.s.near, x + y + h), casts }
  return { ...p, b, s, cast: castOf(casts), solid: p.solid.map((q) => q.map((a): Pt => [a[0] + x, a[1] + y])), over: p.over.map((q) => q.map((a): Pt => [a[0] + x, a[1] + y])), z: p.z + h, pushed: whole && from.pushed !== 'about' ? 'whole' : 'about', root: { p, by: [x, y], h } }
}

function higher(near: Float32Array, by: number) {
  const out = new Float32Array(near.length)
  for (let i = 0; i < near.length; i++) out[i] = near[i] + by
  return out
}

const words = new WeakMap<ArrayBufferLike, Int32Array>()
const asWords = (a: Float32Array) => words.get(a.buffer) ?? (words.set(a.buffer, new Int32Array(a.buffer, a.byteOffset, a.length)), words.get(a.buffer)!)

/** where two pictures of the same thing are not the same. land that got a little bigger is only new where it grew */
export function apart(a: Rect, b: Rect, on: (which: 0 | 1, i: number) => boolean, same: (i: number, k: number) => boolean): Rect {
  if (isEmpty(a) || isEmpty(b)) return isEmpty(a) ? b : a
  const q = around(a, b), wa = a.x1 - a.x0, wb = b.x1 - b.x0, out = nothing()
  for (let y = q.y0; y < q.y1; y++) {
    const inA = y >= a.y0 && y < a.y1, inB = y >= b.y0 && y < b.y1, ia = (y - a.y0) * wa - a.x0, ib = (y - b.y0) * wb - b.x0
    const off = (x: number) => {
      const p = inA && x >= a.x0 && x < a.x1, k = inB && x >= b.x0 && x < b.x1
      return p && k ? !same(ia + x, ib + x) : p ? on(0, ia + x) : k && on(1, ib + x)
    }
    let x0 = q.x0, x1 = q.x1
    while (x0 < x1 && !off(x0)) x0++
    if (x0 === x1) continue
    while (!off(x1 - 1)) x1--
    out.x0 = Math.min(out.x0, x0)
    out.x1 = Math.max(out.x1, x1)
    out.y0 = Math.min(out.y0, y)
    out.y1 = y + 1
  }
  return out
}
function apartOf(a: Piece, b: Piece): Rect {
  const s = a.s, t = b.s, an = asWords(s.near), bn = asWords(t.near), ac = asWords(s.rgb), bc = asWords(t.rgb), al = asWords(s.sunny), bl = asWords(t.sunny), af = a.flags, bf = b.flags
  return apart(s, t, (w, i) => (w ? t : s).part[i] > 0, (i, k) => s.part[i] === t.part[k] && (!s.part[i] || (an[i] === bn[k] && ac[3 * i] === bc[3 * k] && ac[3 * i + 1] === bc[3 * k + 1] && ac[3 * i + 2] === bc[3 * k + 2] && al[i] === bl[k] && s.how[i] === t.how[k] && (af ? af[i] : 0) === (bf ? bf[k] : 0))))
}
/** the same for what they look like from where the sun is */
function apartInSun(a: Piece, b: Piece): Rect {
  const an = asWords(a.cast.near), bn = asWords(b.cast.near)
  return apart(a.cast, b.cast, (w, i) => (w ? b : a).cast.near[i] > -1e6, (i, k) => an[i] === bn[k])
}

/** like changes(), but a big thing that only changed in one spot counts only there */
export function newIn(a: Piece[], b: Piece[], sun = false): Rect {
  const old = new Set(a), now = new Set(b), was = new Map<number, Piece>()
  let r = nothing()
  for (const p of a) if (!now.has(p)) was.set(p.who, p)
  for (const p of b) {
    if (old.has(p)) continue
    const q = was.get(p.who), size = (p.s.x1 - p.s.x0) * (p.s.y1 - p.s.y0)
    if (q && size > 9000) was.delete(p.who), r = add(r, sun ? apartInSun(q, p) : apartOf(q, p))
    else r = add(r, sun ? p.cast : p.s)
  }
  for (const p of was.values()) r = add(r, sun ? p.cast : p.s)
  return r
}

/** the part of the paper where two lists of pieces are not the same */
export function changes(a: Piece[], b: Piece[], of: (p: Piece) => Rect = (p) => p.s): Rect {
  const old = new Set(a), now = new Set(b)
  let r = nothing()
  for (const p of a) if (!now.has(p)) r = add(r, of(p))
  for (const p of b) if (!old.has(p)) r = add(r, of(p))
  return r
}
export const add = (r: Rect, q: Rect) => (isEmpty(q) ? r : around(r, q))
