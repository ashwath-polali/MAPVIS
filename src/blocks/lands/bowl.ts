import type { Pt } from '../draw/lines.ts'
import { outlineOf } from '../draw/ground.ts'
import { cutter, rimOf, runOf } from '../landform.ts'
import type { Block } from '../plan.ts'
import type { Make } from './index.ts'
import { INTO, angleFrom, apart, depthIn, dockAt, go, landLike, luckOf, middle, outAt, shipAt, sizeOf, straight } from './shore.ts'

/** stone that fits to the rest of the island */
const SEATS: Record<string, Partial<Block>> = { snow: { top: '#d5dbe8', wall: '#a9add0' }, lava: { top: '#8a7484', wall: '#6d5c74' }, sand: { top: '#e2b48c', wall: '#d2966c' } }

/** a low field with steps to sit on around two thirds of it. they follow his line, so a long island is a long bowl */
export const bowl: Make = (p, start, b, plan, tall) => {
  const ship = shipAt(p, start), size = sizeOf(p), m = middle(p), turn = angleFrom(m), luck = luckOf(p), cut = cutter(p), low = 1.5
  const rows = size < 20 ? 2 : 3, up = tall < 0.8 ? 1.25 : 1.5, deep = Math.max(size < 24 ? 2.6 : 3.1, Math.min(4.3, size * (0.08 + 0.02 * luck.one(1)))), open = turn(...ship.q) * 0.75
  // the rows are wider on one side, and there the last one is a wide floor over the bowl
  const more = luck.one(2) < 0.5 ? -1 : 1, wide = (a: number) => rows * deep * (1 + 0.3 * Math.max(0, 1 - apart(a, open + more * 0.75) * 2.5))
  const field = cut((x, y, d) => { const a = turn(x, y), far = apart(a, open) - 0.3; return far < 0 || d > wide(a) * Math.min(1, 0.6 + far * 4) + 0.5 * luck.wave(a * 4) }, 5) ?? p
  const out: Block[] = [landLike(b, p, low)], tiers: Block[] = [], off = depthIn(field)
  for (let k = 0; k < rows; k++) {
    // every row begins a little later than the one under it, so its ends are steps too
    const shape = cut((x, y) => apart(turn(x, y), open) > 0.3 + 0.035 * k && off(x, y) < -k * deep)
    if (shape) tiers.push(k < rows - 1 ? { kind: 'quay', name: 'Seats', shape, soft: true, h: low + up * (k + 1), top: 'stone', ...SEATS[plan.nature ?? ''] } : { kind: 'land', name: 'Upper floor', shape, h: low + up * (k + 1) })
  }
  out.push(...tiers)
  // the ways up lie in a line, straight away from the field. they are where somebody who looks from the front sees their steps, and not too close together
  const rim = rimOf(field, 0.5), on = tiers.map((t) => depthIn(outlineOf(t, true))), run = runOf(up)
  const flights = (q: Pt, d: Pt, behind: number): Block[] | null => {
    const side: Pt = [-d[1], d[0]], all: Block[] = []
    for (let k = 0; k < tiers.length; k++) {
      const edge = k + 1 === tiers.length ? 0.6 : 0.25
      let far = 0
      while (far < 30 && on[k](...go(q, d, far)) <= 0) far += 0.25
      // the whole foot stands on the row under it, and the whole top on its own. the edge of real ground gets broken by half a step when it's drawn
      const fits = [-1.9, 0, 1.9].every((s) => { const at = (o: number) => go(go(q, d, far + o), side, s), foot = at(-run - 0.7); return on[k](...at(1.3)) > edge && on[k](...foot) < -edge && (!k || on[k - 1](...foot) > 0) && (k + 1 === tiers.length ? on[k](...at(behind)) > edge : on[k + 1](...at(1.3)) < 0) })
      if (far > rows * deep + 3 || !fits) return null
      all.push({ kind: 'stairs', from: go(q, d, far + (k + 1 === tiers.length ? INTO : 0.4)), to: go(q, d, far - run), wide: 3 })
    }
    return all
  }
  const spots = rim.map(({ q }, i) => ({ q, d: straight(outAt(rim, i, 5), 0.93), a: turn(...q) })).filter(({ a }) => apart(a, open) > 0.4), ways: { q: Pt; all: Block[] }[] = []
  // when none of them fits where it should be, any other place is good
  for (const hard of [0, 1, 2]) for (const want of [1, 0.6, -0.6].map((v) => v + 0.2 * (luck.one(3) - 0.5))) {
    if (hard && ways.length) break
    const near = spots.filter(({ q, d, a }) => (hard === 2 || d[0] + d[1] < 0.1) && (hard > 0 || apart(a, want) < 0.25) && ways.every((w) => Math.hypot(w.q[0] - q[0], w.q[1] - q[1]) > 9)).sort((x, y) => apart(x.a, want) + (x.d[0] && x.d[1] ? 0.06 : 0) - apart(y.a, want) - (y.d[0] && y.d[1] ? 0.06 : 0))
    for (const { q, d } of near) { const all = flights(q, d, hard ? 2 : 2.8); if (all) { ways.push({ q, all }); break } }
  }
  return [...out, ...ways.flatMap((w) => w.all), dockAt(ship)]
}
