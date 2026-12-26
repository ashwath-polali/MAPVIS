import { far } from '../draw/far.ts'
import { Mask, fillPoly } from '../draw/fill.ts'
import { outlineOf } from '../draw/ground.ts'
import type { Line, Pt } from '../draw/lines.ts'
import { area, even, inside, middle, offLine } from '../draw/lines.ts'
import { atX, atY } from '../draw/space.ts'
import { cutter, rimOf, runOf } from '../landform.ts'
import type { Block, Plan } from '../plan.ts'
import { usedOf } from '../room.ts'

// what a mountain, a ring, two islands and decks all have to know about his line

const HALF = Math.SQRT1_2
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
export const cents = (v: number) => Math.round(v * 100) / 100 + 0
export const half = (v: number) => Math.round(v * 2) / 2
export const go = ([x, y]: Pt, [a, b]: Pt, far: number): Pt => [cents(x + a * far), cents(y + b * far)]
export const farOf = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** the way that looks so far to the right. 0 comes to the front, a quarter turn goes to the right and half a turn to the back */
export const wayAt = (turn: number): Pt => [(Math.cos(turn) + Math.sin(turn)) * HALF, (Math.cos(turn) - Math.sin(turn)) * HALF]
/** and which way a spot lies from another one */
export const turnOf = ([x, y]: Pt, [u, v]: Pt) => Math.atan2(u - x - (v - y), u - x + (v - y))
/** how far in front of another spot one lies */
export const front = ([x, y]: Pt) => (x + y) * HALF
/** the shortest way from one turn to another, from minus half a turn to half a turn */
export const between = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a))

export interface Shore { q: Pt; out: Pt }

/** where the ship lands: the spot of the rim that's nearest to the start of his line and that somebody sees from the front. there has to be open water behind it */
export function shoreAt(p: Line, start: Pt, long = 6.5): Shore {
  let best: Shore | null = null, least = Infinity
  for (const { q, out } of rimOf(p, 1)) {
    const f = front(out)
    if (f < -0.05) continue
    // next to straight is straight. everything else stays the way his line goes
    const a = Math.round(Math.atan2(out[1], out[0]) / (Math.PI / 2)) * (Math.PI / 2), flat: Pt = [Math.round(Math.cos(a)) + 0, Math.round(Math.sin(a)) + 0], way = out[0] * flat[0] + out[1] * flat[1] > 0.9 ? flat : out
    const end = go(q, way, long), mid = go(q, way, long / 2)
    if (inside(p, ...end) || inside(p, ...mid) || offLine(p, ...end, true) < Math.min(long * 0.7, 4.4)) continue
    const v = farOf(q, start) + (f < 0.25 ? 2 : 0)
    if (v < least) least = v, best = { q, out: way }
  }
  return best ?? { q: rimOf(p, 1)[0].q, out: [1, 0] }
}

const FINE = 4
/** the edge of a shape as it gets painted. that's softer than the shape, so corners are missing */
export const drawn = (shape: Line) => outlineOf({ kind: 'land', shape } as Block, true)
/** where a bridge ends on a floor: so far in from its rim that broken edges don't matter. `deep` knows how far in a spot is */
export function landsOn(deep: (x: number, y: number) => number, rim: Pt, d: Pt): Pt {
  let k = 0.4
  while (k < 3 && deep(...go(rim, d, k + 0.7)) < 1.6) k += 0.2
  return go(rim, d, k)
}
/** how far a spot is from the edge of a shape, and nothing outside of it. it draws the shape once, so it can be asked very often */
export function deepIn(p: Line): (x: number, y: number) => number {
  const x0 = Math.min(...p.map((q) => q[0])) - 1, y0 = Math.min(...p.map((q) => q[1])) - 1, w = Math.ceil((Math.max(...p.map((q) => q[0])) - x0 + 1) * FINE), h = Math.ceil((Math.max(...p.map((q) => q[1])) - y0 + 1) * FINE), m = new Mask(w, h)
  fillPoly(m, p.flatMap((q) => [even((q[0] - x0) * FINE), even((q[1] - y0) * FINE)]))
  const deep = far(m.data, w, h, 1 / FINE)
  return (x, y) => { const u = Math.floor((x - x0) * FINE), v = Math.floor((y - y0) * FINE); return u < 0 || v < 0 || u >= w || v >= h ? 0 : deep[v * w + u] }
}

/** what stays the same about a line, however often somebody asks */
const looked = new WeakMap<Line, { m: Pt; size: number; own: number; spots: { q: Pt; deep: number }[]; cut: ReturnType<typeof cutter>; deep: ReturnType<typeof deepIn>; ships: Map<string, Shore> }>()
function lookAt(p: Line) {
  let all = looked.get(p)
  if (all) return all
  const m = middle(p), size = Math.sqrt(Math.abs(area(p))), n = p.length, deep = deepIn(p), spots: { q: Pt; deep: number }[] = [], xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), step = size > 24 ? 1.5 : 1
  for (let x = Math.min(...xs); x < Math.max(...xs); x += step) for (let y = Math.min(...ys); y < Math.max(...ys); y += step) { const d = deep(x, y); if (d) spots.push({ q: [x, y], deep: d }) }
  // the number of a line stays the same when all of it gets smaller
  const own = Math.floor([3, 7, 11, 5, 13, 2, 9, 4].reduce((s, w, k) => s + (w * farOf(p[Math.floor((k * n) / 8)], m)) / size, 0) * 9)
  looked.set(p, (all = { m, size, own, spots, cut: cutter(p), deep, ships: new Map() }))
  return all
}

/** all that is known about a line: its middle, how big it is, where the ship lands, its spots with how far they are from the edge, and numbers that are always the same for the same line. another luck gives other ones */
export function about(p: Line, start: Pt, kind: number, luck = 0) {
  const { m, size, own, spots, cut, deep, ships } = lookAt(p), seed = own + kind * 31 + luck * 57, roll = (k: number) => { const v = Math.sin((seed + k * 17.3) * 12.9898) * 43758.5453; return v - Math.floor(v) }
  /** the edge round a spot, never further out than `most` says and with no sudden jumps, so ledges along it stay wide enough */
  const rim = (c: Pt, most: (turn: number) => number, least: number) => {
    const n = 120, raw = Array.from({ length: n }, (_, i) => { const turn = ((i - n / 2) * Math.PI * 2) / n, w = wayAt(turn); let t = 0; while (t < 80 && deep(c[0] + w[0] * t, c[1] + w[1] * t)) t += 0.5; return Math.min(most(turn), Math.max(least, t - 0.4)) })
    const low = raw.map((_, i) => Math.min(...[-3, -2, -1, 0, 1, 2, 3].map((k) => raw[(i + k + n) % n]))), all = low.map((_, i) => { let v = 0; for (let k = -6; k <= 6; k++) v += low[(i + k + n) % n]; return v / 13 })
    return (turn: number) => { const k = (between(0, turn) / Math.PI / 2 + 0.5) * n, i = Math.floor(k) % n; return all[i] + (all[(i + 1) % n] - all[i]) * (k - Math.floor(k)) }
  }
  /** a soft wave round a middle, so no edge is a circle */
  const waves = new Map<number, number[]>()
  const wave = (turn: number, k: number) => {
    let w = waves.get(k)
    if (!w) waves.set(k, (w = [6.3 * roll(k), 6.3 * roll(k + 1), 6.3 * roll(k + 2)]))
    return 0.55 * Math.sin(turn * 2 + w[0]) + 0.45 * Math.sin(turn * 3 + w[1]) + 0.3 * Math.sin(turn * 5 + w[2])
  }
  const shore = ships.get(String(start)) ?? shoreAt(p, start)
  ships.set(String(start), shore)
  return { m, size, roll, spots, rim, wave, cut, deep, shore }
}

/** the dock, straight off the rim */
export const dockAt = ({ q, out }: Shore, long = 6.5): Block => ({ kind: 'dock', from: go(q, out, -0.6), to: go(q, out, long) })

/** a low piece of shore where the ship lands, the floor behind it that is left over, and the stairs between them */
export function landing(a: Pick<ReturnType<typeof about>, 'shore' | 'roll' | 'cut'>, b: Block, p: Line, plan: Pick<Plan, 'nature'>, base: number, wide = 11, low = 1.5): Block[] {
  const { shore: { q, out }, roll, cut } = a, side: Pt = [-out[1], out[0]], run = runOf(base - low), at = (o: number, i = 0): Pt => go(go(q, out, -o), side, i), turn = 6.3 * roll(5)
  /** so far in from the dock, and so far to its side */
  const to = (x: number, y: number): Pt => [-((x - q[0]) * out[0] + (y - q[1]) * out[1]), (x - q[0]) * side[0] + (y - q[1]) * side[1]]
  // stairs that come down to the side or to the back show nobody their steps, so they always turn a bit to the front
  const f = front(out), k = f < 0.42 ? 0.5 - f : 0, long = Math.hypot(out[0] + k * HALF, out[1] + k * HALF), down: Pt = [(out[0] + k * HALF) / long, (out[1] + k * HALF) / long], low1 = at(3.7)
  /** the low ground right in front of the lowest step, as wide as the stairs and a bit more */
  const foot = (x: number, y: number) => { const u = (x - low1[0]) * down[0] + (y - low1[1]) * down[1], v = (y - low1[1]) * down[0] - (x - low1[0]) * down[1]; return u > -0.6 && u < 4 && Math.abs(v) < 2.9 }
  const on = (x: number, y: number, d: number) => { const [o, i] = to(x, y), u = Math.abs(i); return foot(x, y) || (u < 2.8 ? o < 4.3 : o < 8 && u < wide && d < (3.6 + 1.2 * Math.sin(i * 0.55 + turn)) * Math.min(1, (wide - u) / 3)) }
  const shape = cut((x, y, d) => { const [o, i] = to(x, y); return foot(x, y) || (Math.abs(i) < wide + 1.5 && o < 9 && (d < 5.6 || Math.abs(i) < 3.4)) })
  return [
    ...(shape ? [{ kind: 'land', name: 'Landing', shape, h: low, ...(sandy(plan) ? { top: 'sand' } : {}) }] : []),
    { ...b, shape: cut((x, y, d) => !on(x, y, d)) ?? p, h: base },
    { kind: 'stairs', from: go(low1, down, -run), to: low1, wide: 4 },
  ]
}
/** there's sand at the water, and the rock on top is bare */
export const sandy = (plan: Pick<Plan, 'nature'>) => !plan.nature || plan.nature === 'lawn' || plan.nature === 'jungle'

/** is a spot next to stairs or a bridge, or right where somebody comes off them */
export const nextTo = (links: Block[], x: number, y: number, room = 2.7, past = 2.3) => links.some(({ from, to }) => {
  if (!from || !Array.isArray(to)) return false
  const long = farOf(from, to) || 1, d: Pt = [(to[0] - from[0]) / long, (to[1] - from[1]) / long]
  return offLine([go(from, d, -past), go(to, d, past)], x, y) < room
})
/** would rock that is so much higher stand on stairs or a bridge, or in front of them where nobody could see them any more */
export function inWay(links: Block[], x: number, y: number, high: number, room = 2.7) {
  if (nextTo(links, x, y, room)) return true
  for (let k = 1.5; k < high + 1; k += 1.5) if (nextTo(links, x - k, y - k, 2.4, 2.8)) return true
  return false
}

/** how far the middle of a shape is from its edge */
export function deepOf(p: Line) {
  const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), deep = deepIn(p)
  let most = 0
  for (let x = Math.min(...xs); x < Math.max(...xs); x += 0.5) for (let y = Math.min(...ys); y < Math.max(...ys); y += 0.5) most = Math.max(most, deep(x, y))
  return most
}

/** the middle of a square of eight by eight steps on a floor, where a host and a crowd have room. it keeps away from stairs */
export function roomOn(p: Line, links: Block[], near: Pt, wide = 8.8): Pt | null {
  const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), r = wide / 2, deep = deepIn(p), fits = (x: number, y: number) => { for (let k = -2; k <= 2; k++) for (const s of [-r, r]) if (!deep(x + s, y + (k * r) / 2) || !deep(x + (k * r) / 2, y + s)) return false; return true }
  let best: Pt | null = null, most = -Infinity
  for (let x = Math.min(...xs) + r; x <= Math.max(...xs) - r; x++) for (let y = Math.min(...ys) + r; y <= Math.max(...ys) - r; y++) {
    if (!deep(x, y) || !fits(x, y)) continue
    const v = Math.min(8, deep(x, y)) - 0.1 * farOf([x, y], near) - (nextTo(links, x, y, 5) ? 3 : 0)
    if (v > most) most = v, best = [x, y]
  }
  return best
}
/** is a spot in the square round another one */
export const inRoom = (q: Pt | null, x: number, y: number, wide = 8.8) => !!q && Math.max(Math.abs(x - q[0]), Math.abs(y - q[1])) < wide / 2 + 0.3

/** would these floors never fit into one painting. it only looks at how wide and how high they are, so nobody waits for land that is too big anyway */
export function wayTooBig(floors: { p: Line; h: number }[]) {
  const r = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }
  for (const { p, h } of floors) for (const [x, y] of p) r.x0 = Math.min(r.x0, atX(x, y) - 20), r.x1 = Math.max(r.x1, atX(x, y) + 20), r.y0 = Math.min(r.y0, atY(x, y, h) - 40), r.y1 = Math.max(r.y1, atY(x, y, 0) + 20)
  return usedOf(r).part > 0.97
}

const STEPS = 2
/** walks over the floors on a map with squares of half a step: does he get from the dock to all of them, are all stairs whole, and is there a square of eight by eight */
export function walked(blocks: Block[], thick = 3): { ok: boolean; fine: boolean; points: number } {
  const flat = blocks.filter((b) => ['land', 'hill', 'plaza', 'pier'].includes(b.kind)), lines = flat.map((b) => outlineOf(b, true)), all = lines.flat(), x0 = Math.min(...all.map((q) => q[0])) - 1, y0 = Math.min(...all.map((q) => q[1])) - 1
  const w = Math.ceil((Math.max(...all.map((q) => q[0])) - x0 + 1) * STEPS), h = Math.ceil((Math.max(...all.map((q) => q[1])) - y0 + 1) * STEPS), high = new Float32Array(w * h), on = new Uint8Array(w * h), who = new Int8Array(w * h).fill(-1)
  flat.forEach((b, i) => {
    const m = new Mask(w, h), up = b.h ?? 2
    fillPoly(m, lines[i].flatMap((q) => [even((q[0] - x0) * STEPS), even((q[1] - y0) * STEPS)]))
    // rock gets wider at its foot
    if (b.kind === 'hill') for (const k of [...m.data.keys()].filter((k) => m.data[k])) m.data[k + 1] = m.data[k - 1] = m.data[k + w] = m.data[k - w] = 1
    for (let k = 0; k < high.length; k++) if (m.data[k] && up >= high[k]) high[k] = up, on[k] = b.kind === 'hill' ? 0 : 1, who[k] = i
  })
  // what lies behind something higher can't be seen, and nobody walks there
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (on[y * w + x]) for (let k = 1; k < 24 && x + k < w && y + k < h; k++) if (high[(y + k) * w + x + k] > high[y * w + x] + k / STEPS + 0.4) { on[y * w + x] = 0; break }
  // stairs stand on the floor below them, so nobody walks through them there
  for (const b of blocks) if (b.kind === 'stairs' && b.from && Array.isArray(b.to)) {
    const long = farOf(b.from, b.to), d: Pt = [(b.to[0] - b.from[0]) / long, (b.to[1] - b.from[1]) / long], r = (b.wide ?? 3) / 2 + 0.2
    for (let u = 1.1; u < long - 0.2; u += 0.3) for (let v = -r; v <= r; v += 0.3) { const x = Math.floor((b.from[0] + d[0] * u - d[1] * v - x0) * STEPS), y = Math.floor((b.from[1] + d[1] * u + d[0] * v - y0) * STEPS); if (x >= 0 && y >= 0 && x < w && y < h) on[y * w + x] = 0 }
  }
  // he's wider than one square, so a gap that is only a step wide stops him
  const near = [1, 2, 3].slice(0, thick).flatMap((k) => [k, -k, k * w, -k * w]), deck = who.map((n) => (n >= 0 && flat[n].kind === 'pier' ? 1 : 0)), same = (i: number, k: number) => on[k] && Math.abs(high[k] - high[i]) < (deck[i] || deck[k] ? 0.45 : 0.2), free = on.map((o, i) => (o && near.every((n) => same(i, i + n)) ? 1 : 0))
  // planks are narrow, but nothing is next to them that could stop him
  for (const b of flat) if (b.kind === 'pier' && b.along) for (const [i, a] of b.along.slice(0, -1).entries()) {
    const z = b.along[i + 1], long = farOf(a, z) || 1, d: Pt = [(z[0] - a[0]) / long, (z[1] - a[1]) / long], r = (b.wide ?? 2) / 2 - 0.3
    for (let u = -1.6; u < long + 1.6; u += 0.3) for (let v = -r; v <= r; v += 0.3) { const x = Math.floor((a[0] + d[0] * u - d[1] * v - x0) * STEPS), y = Math.floor((a[1] + d[1] * u + d[0] * v - y0) * STEPS); if (x >= 0 && y >= 0 && x < w && y < h) free[y * w + x] = on[y * w + x] }
  }
  const cell = ([x, y]: Pt) => { const u = Math.floor((x - x0) * STEPS), v = Math.floor((y - y0) * STEPS); return u < 0 || v < 0 || u >= w || v >= h ? -1 : v * w + u }
  let whole = true
  const ways = new Map<number, number[]>()
  for (const b of blocks) if ((b.kind === 'stairs' || b.kind === 'bridge') && b.from && Array.isArray(b.to)) {
    const long = farOf(b.from, b.to), d: Pt = [(b.to[0] - b.from[0]) / long, (b.to[1] - b.from[1]) / long], ends = [go(b.from, d, -1.3), go(b.to, d, 1.3)].map((q) => [-1, 0, 1].map((s) => cell([q[0] - d[1] * s, q[1] + d[0] * s])))
    const good = ends.map((e, k) => e[1] >= 0 && on[e[1]] === 1 && [0, 1, -1, w, -w].every((n) => Math.abs(high[n + cell(k ? go(b.to as Pt, d, 0.7) : go(b.from!, d, -0.7))] - high[e[1]]) < 0.2) && e.filter((i) => i >= 0 && on[i] && Math.abs(high[i] - high[e[1]]) < 0.05).length > 1)
    if (good.some((g) => !g) || (b.kind === 'stairs' && front(d) < -0.34) || (b.kind === 'stairs' && high[ends[0][1]] < high[ends[1][1]] + 0.4)) { whole = false; continue }
    for (const [a, z] of [ends, [ends[1], ends[0]]]) for (const i of a) ways.set(i, [...(ways.get(i) ?? []), z[1]])
  }
  const dock = blocks.find((b) => b.kind === 'dock'), first = dock ? cell(go(dock.from!, [(dock.from![0] - (dock.to as Pt)[0]) / farOf(dock.from!, dock.to as Pt), (dock.from![1] - (dock.to as Pt)[1]) / farOf(dock.from!, dock.to as Pt)], 0.9)) : -1
  const seen = new Uint8Array(w * h), line = first >= 0 && on[first] ? [first] : []
  for (const i of line) seen[i] = 1
  for (let i; (i = line.pop()) !== undefined; ) {
    for (const k of [i - 1, i + 1, i - w, i + w]) if (!seen[k] && free[k] && same(i, k)) seen[k] = 1, line.push(k)
    for (const k of ways.get(i) ?? []) if (!seen[k]) seen[k] = 1, line.push(k)
  }
  const got = flat.map(() => [0, 0]), square = new Uint8Array(w * h)
  for (let i = 0; i < who.length; i++) if (free[i] && who[i] >= 0) got[who[i]][0]++, got[who[i]][1] += seen[i]
  for (const i of seen.map((o, i) => (o ? i : 0)).filter((i) => i)) for (const n of near) if (same(i, i + n)) seen[i + n] = 1
  let side = 0
  for (let i = 0; i < who.length; i++) {
    if (who[i] < 0 || flat[who[i]].kind === 'hill' || !seen[i]) continue
    square[i] = Math.abs(high[i - 1] - high[i]) < 0.2 && Math.abs(high[i - w] - high[i]) < 0.2 && Math.abs(high[i - w - 1] - high[i]) < 0.2 ? 1 + Math.min(square[i - 1], square[i - w], square[i - w - 1]) : 1
    side = Math.max(side, square[i])
  }
  const floors = got.filter(([n]) => n > 16), reached = floors.filter(([n, k]) => k > n * 0.62).length
  const fine = whole && reached === floors.length
  return { ok: fine && side >= 8 * STEPS + 1, fine, points: (whole ? 2 : 0) + (3 * reached) / Math.max(1, floors.length) + (2 * Math.min(side, 17)) / 17 }
}

/** some lines are hard. then it's put together in another way, until Thor gets everywhere and a crowd has room. when nothing works it stays one flat rock with a dock */
export function lucky(p: Line, start: Pt, b: Block, make: (luck: number) => Block[], thick = 3, most = 6): Block[] {
  let best: Block[] = [], points = -1
  for (let k = 0; k < most; k++) {
    const all = make(k)
    // too big anyway, so nobody has to walk over it
    if (!all.some((b) => b.kind === 'dock')) return all
    const now = walked(all, thick)
    if (now.ok) return all
    if (now.points > points) points = now.points, best = all
  }
  return best.length && walked(best, 1).fine ? best : [{ ...b, shape: p, h: 2 }, dockAt(shoreAt(p, start))]
}
