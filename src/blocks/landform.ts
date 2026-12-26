import type { Line, Pt } from './draw/lines.ts'
import { along, area, even, middle } from './draw/lines.ts'
import { Mask, fillPoly } from './draw/fill.ts'
import { blurMask } from './draw/blur.ts'
import { far } from './draw/far.ts'
import { biggestOutline } from './draw/outline.ts'
import { atX, atY } from './draw/space.ts'
import { calmed, fewer } from './pencil/line.ts'
import { outlineOf } from './draw/ground.ts'
import { usedOf } from './room.ts'
import type { Block, Plan } from './plan.ts'

// one line on the ocean is a whole landform in four heights: a landing with a dock, stairs in two flights, the floor for the game,
// a terrace on one side, and rock in the back with two shoulders and room between them for the big thing. all of it stays inside
// his line, and all of it is made of blocks he can pull on, move and delete

const round = (v: number) => Math.round(v * 100) / 100 + 0, half = (v: number) => Math.round(v * 2) / 2
const go = ([x, y]: Pt, [a, b]: Pt, far: number): Pt => [round(x + a * far), round(y + b * far)]

/** spots round an outline with the way out at each of them */
export function rimOf(p: Line, gap = 0.8): { q: Pt; out: Pt }[] {
  const line = along(p, gap), n = line.length, turn = area(p) > 0 ? 1 : -1
  return line.map((q, i): { q: Pt; out: Pt } => {
    const a = line[(i + n - 2) % n], b = line[(i + 2) % n], x = (b[1] - a[1]) * turn, y = (a[0] - b[0]) * turn, long = Math.hypot(x, y) || 1
    return { q: [q[0], q[1]], out: [x / long, y / long] }
  })
}

/** how long stairs are for what they climb */
export const runOf = (up: number) => Math.max(1.5, half(up * 1.15))

/** a low landing at the foot of a side that is too high for a dock, the stairs up from it and the dock */
export function landingAt(q: Pt, out: Pt, h: number, look: Partial<Block> = {}): Block[] {
  const side: Pt = [-out[1], out[0]], low = 1.5, run = runOf(h - low), deep = run + 3, at = (o: number, s: number): Pt => go(go(q, out, o), side, s)
  return [
    { kind: 'land', name: 'Landing', shape: [at(-1.4, -4), at(deep * 0.5, -4.6), at(deep - 0.4, -3.6), at(deep + 0.2, -0.4), at(deep - 0.2, 3), at(deep * 0.55, 4.4), at(-1.4, 4)], h: low, ...look },
    { kind: 'stairs', from: at(-0.3, 0), to: at(-0.3 + run, 0), wide: 4 },
    { kind: 'dock', from: at(deep - 0.5, 0), to: at(deep + 6.5, 0) },
  ]
}

/** the spot where a landing goes on its own: in front, on the right */
function frontRight(p: Line): { q: Pt; out: Pt } {
  const m = middle(p), size = Math.sqrt(Math.abs(area(p)))
  let best = { q: p[0], out: [1, 0] as Pt }, most = -Infinity
  for (const e of rimOf(p)) {
    const v = e.out[0] * 1.6 + (e.q[0] - m[0]) / size - (0.7 * Math.abs(e.q[1] - m[1] - size * 0.08)) / size
    if (v > most) most = v, best = e
  }
  return { q: best.q, out: best.out[0] > 0.8 ? [1, 0] : best.out }
}

const FINE = 4
/** cuts shapes out of a piece of land. every question gets the spot and how far it is from the edge */
export function cutter(p: Line) {
  const x0 = Math.min(...p.map((q) => q[0])) - 1, y0 = Math.min(...p.map((q) => q[1])) - 1
  const w = Math.ceil((Math.max(...p.map((q) => q[0])) - x0 + 1) * FINE), h = Math.ceil((Math.max(...p.map((q) => q[1])) - y0 + 1) * FINE), m = new Mask(w, h)
  fillPoly(m, p.flatMap((q) => [even((q[0] - x0) * FINE), even((q[1] - y0) * FINE)]))
  const deep = far(m.data, w, h, 1 / FINE)
  return (ok: (x: number, y: number, deep: number) => boolean, soft = 3): Line | null => {
    const on = new Uint8Array(w * h)
    let many = 0
    for (let i = 0; i < on.length; i++) if (m.data[i] && ok(x0 + ((i % w) + 0.5) / FINE, y0 + (Math.floor(i / w) + 0.5) / FINE, deep[i])) (on[i] = 1), many++
    if (many < 7 * FINE * FINE) return null
    // a corner gets round where it was cut. what his line was stays his line
    const round = blurMask(on, w, h, soft)
    for (let i = 0; i < on.length; i++) on[i] = m.data[i] && round[i] > 120 ? 1 : 0
    const line = biggestOutline(on, w, h)
    if (line.length < 8) return null
    return fewer(calmed(line.map(([x, y]): Pt => [x0 + x / FINE, y0 + y / FINE]), true, 1), true).map(([x, y]): Pt => [Math.round(x * 100) / 100, Math.round(y * 100) / 100])
  }
}

/** always the same number for the same line */
export const seedOf = (p: Line) => Math.floor(Math.abs((p[0][0] - p[p.length >> 1][0]) * 7.3 + (p[0][1] - p[p.length >> 1][1]) * 3.1))

/** rock along the back of a floor: a high shoulder on one side and a lower one on the other, each with a ledge in front. the middle stays open for the big thing */
export function backOf(b: Block, plan: Pick<Plan, 'nature'>, floor = b.h ?? 4, tall = 1): Block[] {
  const p = outlineOf(b, true), m = middle(p), size = Math.sqrt(Math.abs(area(p)))
  if (size < 7) return []
  const seed = seedOf(p), left = seed % 2 === 0, cut = cutter(p), up = Math.max(3, Math.min(11, size * 0.32)) * tall * (plan.nature === 'stone' ? 0.75 : 1)
  // where somebody looks from is the front. 0 is the back corner, and it goes to one on each side
  const turn = (x: number, y: number) => { const a = x - m[0], b = y - m[1]; return Math.atan2(a - b, -(a + b)) / (Math.PI / 2) * (left ? -1 : 1) }
  const wave = (a: number, k: number) => Math.sin(a * 5.3 + seed + k) * 0.5 + Math.sin(a * 11.7 + 2 * seed + k) * 0.3
  /** from one side to the other, so deep, and it runs out at both ends */
  const part = (from: number, to: number, wide: number, h: number): Block | null => {
    const shape = cut((x, y, deep) => {
      const a = turn(x, y)
      if (a < from || a > to) return false
      const t = Math.min(a - from, to - a) / Math.min(0.32, (to - from) / 2)
      return deep < wide * (0.45 + 0.55 * Math.min(1, t)) * (1 + 0.26 * wave(a, h))
    })
    return shape && { kind: 'hill', name: 'Rock', shape, h: half(floor + h) }
  }
  const wide = Math.min(6.5, size * 0.17)
  if (size < 14) return [part(-0.3, 0.95, wide * 1.2, up), part(-0.95, 0.1, wide, up * 0.4)].filter((q): q is Block => !!q)
  return [part(-0.98, 1.02, wide * 0.42, up * 0.22), part(0.05, 1.08, wide * 1.2, up * 0.44), part(0.2, 0.92, wide * 0.84, up), part(-1.0, -0.3, wide, up * 0.3), part(-0.88, -0.4, wide * 0.66, up * 0.66)].filter((q): q is Block => !!q)
}

/** what the landform of this line looks like with rock that high */
function formOf(b: Block, p: Line, plan: Pick<Plan, 'nature'>, tall: number): Block[] {
  const size = Math.sqrt(Math.abs(area(p))), { q, out } = frontRight(p), side: Pt = [-out[1], out[0]], low = 1.5, sandy = !plan.nature || plan.nature === 'lawn' || plan.nature === 'jungle'
  const h = size > 27 ? 7.5 : size > 18 ? 6 : 4, two = size > 27, mid = two ? half((h + low) / 2) : low, look: Partial<Block> = sandy ? { top: 'sand' } : {}
  const run = runOf(mid - low), rise = runOf(h - mid), first = two ? run + 3.5 : 0, deep = first + rise + (two ? 2.5 : 3.5), wide = two ? 6.5 : 5
  const cut = cutter(p), at = (o: number, s: number): Pt => go(go(q, out, -o), side, s), to = (x: number, y: number): Pt => [-((x - q[0]) * out[0] + (y - q[1]) * out[1]), (x - q[0]) * side[0] + (y - q[1]) * side[1]]
  /** how wide the open side is so far in. it's widest at the water */
  const gap = (o: number) => (o > deep ? 0 : two && o > first ? 3.6 : wide * (1 + 0.35 * Math.max(0, 1 - o / 5)))
  const main = cut((x, y) => { const [o, s] = to(x, y); return Math.abs(s) > gap(o) }) ?? p
  const landing = cut((x, y) => { const [o, s] = to(x, y); return o < (two ? first : deep) + 1.5 && Math.abs(s) < gap(o) + 1.6 })
  const step = two ? cut((x, y) => { const [o, s] = to(x, y); return o > first - 0.01 && o < deep + 1.5 && Math.abs(s) < 5.2 }) : null
  const base: Block = { ...b, box: undefined, round: undefined, shape: main, h }, out2: Block[] = [base]
  for (const k of ['box', 'round'] as const) delete base[k]
  // the terrace lies across from the landing, and its stairs come down to the middle of the floor
  const x0 = Math.min(...p.map((r) => r[0])), across = Math.max(...p.map((r) => r[0])) - x0, edge = x0 + Math.min(11, across * 0.23), m = middle(p)
  if (two) {
    const terrace = cut((x, y) => x < edge + 1.2 * Math.sin(y * 0.33 + seedOf(p)) && y < m[1] + across * 0.24)
    const ys = terrace?.filter(([x]) => x > edge - 2.4).map((r) => r[1]) ?? []
    if (terrace && ys.length > 1) {
      const y = half(Math.min(m[1] + 2, (Math.min(...ys) + 3 * Math.max(...ys)) / 4))
      out2.push({ kind: 'land', name: 'Terrace', shape: terrace, h: h + 3 }, { kind: 'stairs', from: [round(edgeAt(terrace, y) - 0.3), y], to: [round(edgeAt(terrace, y) - 0.3 + runOf(3)), y], wide: 3.5 })
    }
  }
  if (step) out2.push({ kind: 'land', name: 'Landing', shape: step, h: mid }, { kind: 'stairs', from: at(deep + 0.3, 0), to: at(deep + 0.3 - rise, 0), wide: 4 })
  if (landing) out2.push({ kind: 'land', name: 'Landing', shape: landing, h: low, ...look }, { kind: 'stairs', from: at((two ? first : deep) + 0.3, 0), to: at((two ? first - run : deep - rise) + 0.3, 0), wide: 4 })
  out2.push({ kind: 'dock', from: at(0.5, 0), to: at(-6.5, 0) }, ...backOf({ ...base, shape: p }, plan, h, tall))
  return out2
}
/** where a floor ends on the right at this height of the paper */
function edgeAt(p: Line, y: number) {
  let x = -Infinity
  p.forEach((a, i) => { const b = p[(i + 1) % p.length]; if (a[1] <= y !== b[1] <= y) x = Math.max(x, a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])) })
  return x
}

/** how much of one painting it takes, with the sand round it and the trees on top */
function partOf(blocks: Block[]) {
  const r = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }
  for (const b of blocks) for (const [x, y] of (b.shape as Line | undefined) ?? [b.from as Pt, b.to as Pt]) {
    const h = b.shape ? Number(b.h ?? 4) : 1
    r.x0 = Math.min(r.x0, atX(x, y) - 18), r.x1 = Math.max(r.x1, atX(x, y) + 18), r.y0 = Math.min(r.y0, atY(x, y, h) - (b.kind === 'hill' ? 32 : 14)), r.y1 = Math.max(r.y1, atY(x, y, 0) + 20)
  }
  return usedOf(r).part
}

/** what the first line on the ocean becomes. it always fits into one painting: first the rock gets lower, then all of it a little smaller */
export function landform(b: Block, plan: Pick<Plan, 'nature'>): Block[] {
  const p = outlineOf({ ...b, kind: 'land' }, true), size = Math.sqrt(Math.abs(area(p))), m = middle(p)
  // a small rock stays a small rock
  if (size < 9) return [b]
  let all: Block[] = []
  for (const [k, tall] of [[1, 1], [1, 0.85], [1, 0.72], [0.96, 0.72], [0.92, 0.7], [0.88, 0.68], [0.84, 0.65], [0.8, 0.62], [0.75, 0.6], [0.7, 0.6], [0.65, 0.6], [0.6, 0.6], [0.5, 0.6], [0.4, 0.6]]) {
    all = formOf(b, k === 1 ? p : p.map(([x, y]): Pt => [round(m[0] + (x - m[0]) * k), round(m[1] + (y - m[1]) * k)]), plan, tall)
    if (partOf(all) < 0.93) break
  }
  return all
}
