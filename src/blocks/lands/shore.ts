import type { Line, Pt } from '../draw/lines.ts'
import { area, curve, even, middle } from '../draw/lines.ts'
import { far } from '../draw/far.ts'
import { Mask, fillPoly } from '../draw/fill.ts'
import { cutter, rimOf, runOf, seedOf } from '../landform.ts'
import type { Block } from '../plan.ts'

// what every kind of land needs: the spot where the ship lands, the way up from there, and a number that belongs to his line

export const round = (v: number) => Math.round(v * 100) / 100 + 0
export const half = (v: number) => Math.round(v * 2) / 2
export const go = ([x, y]: Pt, [a, b]: Pt, far: number): Pt => [round(x + a * far), round(y + b * far)]
export const sizeOf = (p: Line) => Math.sqrt(Math.abs(area(p)))

/** so far stairs reach into the floor they lead up to. its edge gets broken when it's drawn, so it can be a step further back */
export const INTO = 0.9
const FINE = 4, ROUND = 16, known = new WeakMap<Line, (x: number, y: number) => number>()
/** how far in a spot is from the edge of a shape, and under zero how far it is outside of it. it's looked up, so asking for every spot of an island takes no time */
export function depthIn(p: Line): (x: number, y: number) => number {
  const had = known.get(p)
  if (had) return had
  const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), x0 = Math.min(...xs) - ROUND, y0 = Math.min(...ys) - ROUND, w = Math.ceil((Math.max(...xs) - x0 + ROUND) * FINE), h = Math.ceil((Math.max(...ys) - y0 + ROUND) * FINE), m = new Mask(w, h)
  fillPoly(m, p.flatMap((q) => [even((q[0] - x0) * FINE), even((q[1] - y0) * FINE)]))
  const deep = far(m.data, w, h, 1 / FINE), off = far(m.data.map((v) => (v ? 0 : 1)), w, h, 1 / FINE)
  const at = (x: number, y: number) => { const u = Math.floor((x - x0) * FINE), v = Math.floor((y - y0) * FINE), i = v * w + u; return u < 0 || v < 0 || u >= w || v >= h ? -ROUND : m.data[i] ? deep[i] : -off[i] }
  known.set(p, at)
  return at
}

/** where the ship lands, and which way is out to the sea */
export interface Ship { q: Pt; out: Pt }

/** the spot of his rim closest to where his line begins that can be seen from the front, with open water before it and so much ground behind it */
export function shipAt(p: Line, start: Pt, ground = 6): Ship {
  const rim = rimOf(p), n = rim.length, on = depthIn(p)
  let best: Ship = { q: p[0], out: [1, 0] }, least = Infinity
  for (let i = 0; i < n; i++) {
    // the way out of a whole piece of the rim, so a small dent doesn't turn the dock
    let x = 0, y = 0
    for (let k = -4; k <= 4; k++) x += rim[(i + k + n) % n].out[0], y += rim[(i + k + n) % n].out[1]
    const long = Math.hypot(x, y) || 1, a = [x / long, y / long] as Pt, out: Pt = a[0] > 0.86 ? [1, 0] : a[1] > 0.86 ? [0, 1] : a, { q } = rim[i], front = (out[0] + out[1]) * Math.SQRT1_2
    const side: Pt = [-out[1], out[0]], wet = [2, 4, 6, 8, 10].filter((o) => [-2, 0, 2].some((s) => on(...go(go(q, out, o), side, s)) > 0)).length, dry = Array.from({ length: Math.ceil(ground / 2) }, (_, k) => 2 * k + 2).filter((o) => !(o > 6 ? [-5, 0, 5] : [-2, 0, 2]).every((s) => on(...go(go(q, out, -o), side, s)) > 0)).length
    const far = Math.hypot(q[0] - start[0], q[1] - start[1]) + Math.max(0, 0.4 - front) * 400 + wet * 12 + dry * 12
    if (far < least) least = far, best = { q, out }
  }
  return best
}
export const dockAt = ({ q, out }: Ship, far = INTO): Block => ({ kind: 'dock', from: go(q, out, -far), to: go(q, out, 6.5) })

/** numbers that belong to his line: always the same ones for the same line. `one(k)` is from 0 to 1, and `wave` goes up and down along an edge */
export function luckOf(p: Line) {
  const seed = seedOf(p), one = (k: number) => { const v = Math.sin((seed + 1) * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v) }
  return { seed, one, pick: (k: number, n: number) => Math.floor(one(k) * n), wave: (a: number, k = 0) => Math.sin(a * 2.3 + seed + k) * 0.5 + Math.sin(a * 5.1 + 2 * seed + 3 * k) * 0.35 + Math.sin(a * 11.3 + 5 * seed + k) * 0.15 }
}

/** is something on a round spot with an uneven edge */
export function spotOn([cx, cy]: Pt, rx: number, ry: number, turned: number, wave: (a: number, k?: number) => number, k: number) {
  const c = Math.cos(turned), s = Math.sin(turned)
  return (x: number, y: number) => { const u = ((x - cx) * c + (y - cy) * s) / rx, v = ((y - cy) * c - (x - cx) * s) / ry, r = Math.hypot(u, v); return r < 0.5 || (r < 1.5 && r < 1 + 0.2 * (wave(u / r, k) + wave(v / r, k + 5))) }
}
/** straight along a row of the ground when it's almost that, because stairs look best there */
export const straight = ([x, y]: Pt, much = 0.88): Pt => (Math.abs(x) > much ? [Math.sign(x), 0] : Math.abs(y) > much ? [0, Math.sign(y)] : [x, y])
/** the way from the middle to a spot of the rim, by its angle on the screen */
export const wayOf = (a: number): Pt => [Math.cos(a * Math.PI - Math.PI / 4), -Math.sin(a * Math.PI - Math.PI / 4)]

/** which way a spot lies from the middle on the screen: 0 is in front, 0.5 is right, -0.5 is left, and 1 and -1 are in the back */
export const angleFrom = (m: Pt) => (x: number, y: number) => { const a = x - m[0], b = y - m[1]; return Math.atan2(a - b, a + b) / Math.PI }
/** how far two of those are from each other */
export const apart = (a: number, b: number) => { const d = Math.abs(a - b) % 2; return d > 1 ? 2 - d : d }

type Where = (x: number, y: number, deep: number) => number
/** the way up from the ship to a floor: a low landing cut into his rim, and stairs in one flight or in two. `main` is the floor without that piece.
 *  where `shelf` is over zero the landing goes on along the water, so far in from the rim. nothing else may stand where it's `busy` */
export function wayUp(p: Line, ship: Ship, h: number, look: Partial<Block> = {}, shelf: Where = () => 0): { main: Line; blocks: Block[]; busy: (x: number, y: number) => boolean } {
  const { q, out } = ship, side: Pt = [-out[1], out[0]], low = 1.5, two = h > 6.4, mid = two ? half((h + low) / 2) : low, run = runOf(mid - low), rise = runOf(h - mid), first = two ? run + 3.5 : 0, deep = first + rise + (two ? 2.5 : 3.5), wide = two ? 6.5 : 5
  const cut = cutter(p), at = (o: number, s: number): Pt => go(go(q, out, -o), side, s), to = (x: number, y: number): Pt => [-((x - q[0]) * out[0] + (y - q[1]) * out[1]), (x - q[0]) * side[0] + (y - q[1]) * side[1]]
  const gap = (o: number) => (o > deep ? 0 : two && o > first ? 3.6 : wide * (1 + 0.35 * Math.max(0, 1 - o / 5)))
  const main = cut((x, y, d) => { const [o, s] = to(x, y); return Math.abs(s) > gap(o) && d >= shelf(x, y, d) }) ?? p, blocks: Block[] = []
  const step = two ? cut((x, y, d) => { const [o, s] = to(x, y); return d >= shelf(x, y, d) && o > first - 0.01 && o < deep + 1.5 && Math.abs(s) < 5.2 }) : null, landing = cut((x, y, d) => { const [o, s] = to(x, y), far = shelf(x, y, d); return (o < (two ? first : deep) + 1.5 && Math.abs(s) < gap(o) + 1.6) || (far > 0 && d < far + 1.6) })
  if (step) blocks.push({ kind: 'land', name: 'Landing', shape: step, h: mid }, { kind: 'stairs', from: at(deep + INTO, 0), to: at(deep + 0.3 - rise, 0), wide: 4 })
  if (landing) blocks.push({ kind: 'land', name: 'Landing', shape: landing, h: low, ...look }, { kind: 'stairs', from: at((two ? first : deep) + INTO, 0), to: at((two ? first - run : deep - rise) + 0.3, 0), wide: 4 })
  return { main, blocks: [...blocks, dockAt(ship)], busy: (x, y) => { const [o, s] = to(x, y); return o < deep + 4.5 && Math.abs(s) < Math.max(4.4, gap(o) + 1.8) } }
}
/** the way out of a piece of a rim, so a small dent in it doesn't matter */
export function outAt(rim: Ship[], i: number, wide = 3): Pt {
  let x = 0, y = 0
  for (let k = -wide; k <= wide; k++) { const { out } = rim[(i + k + rim.length) % rim.length]; x += out[0], y += out[1] }
  const long = Math.hypot(x, y) || 1
  return [x / long, y / long]
}
/** stairs from the edge of a higher floor down to where there's room for them, as close to a spot as they can. they look to the front, so everybody sees their steps.
 *  `free` says where their foot can be, and `open` where nothing lies on the floor they come from */
export function stairsDown(shape: Line, up: number, free: (x: number, y: number) => boolean, near: Pt, wide = 3.5, open: (x: number, y: number) => boolean = () => true): Block | null {
  const line = curve(shape), rim = rimOf(line, 0.5), run = runOf(up), on = depthIn(line)
  let best: Block | null = null, least = Infinity
  for (let i = 0; i < rim.length; i++) {
    const { q } = rim[i], d = straight(outAt(rim, i, 4)), side: Pt = [-d[1], d[0]], ends = [-wide / 2 - 0.3, 0, wide / 2 + 0.3], cost = Math.hypot(q[0] - near[0], q[1] - near[1]) + Math.max(0, 0.2 - d[0] - d[1]) * 14 + (d[0] && d[1] ? 2.5 : 0)
    if (cost >= least || !ends.every((s) => [run + 0.4, run + 1.5, run + 2.8].every((o) => free(...go(go(q, d, o), side, s))) && [-0.6, -1.6].every((o) => { const t = go(go(q, d, o), side, s); return on(...t) > (o < -1 ? 0.6 : 0) && open(...t) }))) continue
    least = cost
    best = { kind: 'stairs', from: go(q, d, -INTO), to: go(q, d, run), wide }
  }
  return best
}
/** the land that stays from his line, with another outline and height */
export const landLike = (b: Block, shape: Line, h: number, more: Partial<Block> = {}): Block => { const out: Block = { ...b, shape, h, ...more }; delete out.box; delete out.round; return out }
export { middle }
