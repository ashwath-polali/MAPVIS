import type { Pt } from '../draw/lines.ts'
import { cutter } from '../landform.ts'
import { natureOf } from '../nature.ts'
import type { Block } from '../plan.ts'
import type { Make } from './index.ts'
import { angleFrom, apart, depthIn, dockAt, go, half, landLike, luckOf, middle, shipAt, sizeOf, spotOn, stairsDown, wayOf } from './shore.ts'

/** one low floor just over the water: wide sand round a meadow, pools that the sea left behind, flat rocks at the rim and a little rise or two */
export const flat: Make = (p, start, b, plan) => {
  const ship = shipAt(p, start), size = sizeOf(p), m = middle(p), turn = angleFrom(m), luck = luckOf(p), cut = cutter(p), on = depthIn(p), low = 1
  const out: Block[] = [landLike(b, p, low, { top: natureOf(plan).sand ?? 'sand' })], here = turn(...ship.q), wide = luck.one(1) * 2 - 1
  // the meadow lies in the middle, or a sandy way from the ship splits it in two, or it's only on one side and the rest is open sand
  const way = luck.seed % 3, along = wayOf(here + 0.5 * (luck.one(5) - 0.5) + (way === 2 ? 0.5 : 0)), sand = way ? 1.6 + size * 0.03 : 0, over = way === 2 ? size * (0.1 - 0.12 * luck.one(6)) : 0
  const split = (x: number, y: number) => { const u = (x - m[0]) * along[0] + (y - m[1]) * along[1]; return (x - m[0]) * -along[1] + (y - m[1]) * along[0] + over + size * 0.055 * luck.wave(u * 0.09, 4) }
  for (const part of way === 1 ? [-1, 1] : way === 2 ? [luck.one(7) < 0.5 ? -1 : 1] : [0]) {
    const shape = cut((x, y, d) => { const a = turn(x, y); return d > size * (0.09 + (way ? 0.04 : 0.12) * Math.max(0, 1 - apart(a, wide) * 1.6) + 0.04 * luck.wave(a * 3)) && (!part || split(x, y) * part > sand) }, 5)
    if (shape) out.push({ kind: 'land', name: 'Meadow', shape, h: low + 0.25 })
  }
  /** the spot of an angle that is so deep inside his line */
  const at = (a: number, far: number): Pt => { const d = wayOf(a); let t = 0; while (t < 60 && on(...go(m, d, t)) > 0) t += 0.25; return go(m, d, Math.max(0, t - far)) }
  const rises = 1 + luck.pick(3, 2), many = 2 + luck.pick(2, 3)
  // there's always a way between two of them
  const taken: [Pt, number][] = [], room = (c: Pt, r: number) => taken.every(([q, k]) => Math.hypot(q[0] - c[0], q[1] - c[1]) > (r + k) * 1.35 + 1.4) && !!taken.push([c, r])
  for (let i = 0; i < rises; i++) {
    const a = 1 + (i ? -1 : 1) * (luck.one(4) < 0.5 ? -1 : 1) * (0.12 + 0.25 * luck.one(80 + i)), r = size * (0.15 - 0.04 * i), c = at(a, size * 0.12 + r * 0.7), free = room(c, r), q = spotOn(c, r * 1.25, r * 0.85, luck.one(90 + i) * 3, luck.wave, 20 + i), shape = free && cut((x, y, d) => d > 1.5 && q(x, y))
    if (!shape) continue
    const h = low + (i ? 1.5 : 2), down = stairsDown(shape, h - low, (x, y) => on(x, y) > 0 && !out.some((q) => q.name === 'Rise' && depthIn(q.shape!)(x, y) > 0), m, 3)
    if (down) out.push({ kind: 'land', name: 'Rise', shape, h }, down)
  }
  for (let i = 0; i < 2 * many; i++) {
    const a = here + 0.3 + ((i + 0.6 * luck.one(10 + i)) / (2 * many)) * 1.4, r = size * (0.05 + 0.03 * luck.one(20 + i)), c = at(a, size * 0.07 + r * 0.8), q = spotOn(c, r * 1.4, r * 0.8, luck.one(30 + i) * 3, luck.wave, i), shape = room(c, r) && cut((x, y, d) => d > 1.6 && q(x, y))
    if (shape) out.push({ kind: 'pool', name: 'Pool', shape })
  }
  for (let i = 0; i < 10; i++) {
    const a = here + 0.2 + ((i + 0.7 * luck.one(40 + i)) / 10) * 1.64, r = size * (0.05 + 0.045 * luck.one(50 + i)), c = at(a, r * 0.5), q = spotOn(c, r * 1.3, r * 0.8, luck.one(60 + i) * 3, luck.wave, 9 + i), shape = room(c, r) && cut((x, y) => q(x, y))
    if (shape) out.push({ kind: 'land', name: 'Flat rock', shape, h: half(low + 0.75 + luck.one(70 + i)), top: natureOf(plan).rock ?? 'rock', walk: false })
  }
  return [...out, dockAt(ship)]
}
