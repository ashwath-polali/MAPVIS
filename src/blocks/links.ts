import { floorIn } from './grounds.ts'
import type { Plate } from './draw/ground.ts'
import { landingAt } from './landform.ts'
import type { Pt } from './draw/lines.ts'
import { inside } from './draw/lines.ts'
import type { Block } from './plan.ts'
import type { Ground } from './sides.ts'
import { edges, go, isLand, walked } from './sides.ts'
import { fitStairs } from './stairs.ts'

const half = (v: number) => Math.round(v * 2) / 2, snap = (p: Pt): Pt => [half(p[0]), half(p[1])]

/** both ends of a bridge a bit onto the floors next to them, where the ground is dry */
function fitBridge(b: Block, g: Ground, reach: number, free: boolean) {
  const a = b.from!, z = b.to as Pt, long = Math.hypot(z[0] - a[0], z[1] - a[1]) || 1, d: Pt = [(z[0] - a[0]) / long, (z[1] - a[1]) / long]
  const end = (p: Pt, way: Pt): Pt | null => {
    const holds = (q: Pt) => g.floor(...go(q, way, 0.5)) !== null && (g.dry?.(...q) ?? true)
    if (holds(p)) return p
    const on = free ? (q: Pt) => q : snap
    for (let k = 0.5; k <= reach; k += 0.5) if (holds(go(p, way, k))) return on(go(p, way, k + (g.floor(...p) === null ? 0 : 0.5)))
    return null
  }
  const from = end(a, [-d[0], -d[1]]), to = end(z, d)
  return from && to ? { ...b, from, to } : null
}

/** the ground without some of its blocks. a dock that looks for its place would be in its own way otherwise, and end up somewhere else with every step of the mouse */
export function groundWithout(d: Ground & { blocks: { who: number }[]; decks: Plate[]; ways: Ground }, which: number[]): Ground {
  const who = new Set(which.map((i) => d.blocks[i]?.who)), { ways } = d, plates = ways.plates.filter((q) => !who.has(q.b.who))
  return plates.length === ways.plates.length ? ways : { plates, floor: (x, y) => floorIn(plates, x, y), ...(d.dry && { dry: (x: number, y: number) => d.dry!(x, y) }) }
}

/** a dock from the lowest floor nearby straight out onto the water */
function fitDock(b: Block, near: Pt, g: Ground, reach: number, free: boolean) {
  const low = g.plates.filter((q) => q.h <= 2.6 && (walked(q) || q.b.kind === 'beach')), on = free ? (p: Pt) => p : snap
  const long = b.from && Array.isArray(b.to) ? Math.max(5, Math.hypot(b.to[0] - b.from[0], b.to[1] - b.from[1])) : 7
  for (const e of edges(near, low).filter((q) => q.far < reach).sort((a, c) => (walked(a.plate) ? 0 : 6) + a.far - (walked(c.plate) ? 0 : 6) - c.far)) {
    const from = on(go(e.q, e.out, -0.4)), to = on(go(from, e.out, long)), h = g.floor(...go(from, e.out, -0.6))
    if (h !== null && h <= 2.6 && g.floor(...to) === null && g.floor(...go(from, e.out, long * 0.6)) === null) return { ...b, from, to }
  }
  return null
}

/** a dock where somebody wants it. where the land is too high it comes with a low landing and the stairs up from there */
export function docked(b: Block, near: Pt, g: Ground, reach = 9, free = false): Block[] | null {
  const low = fitDock(b, near, g, reach, free), far = low?.from ? Math.hypot(low.from[0] - near[0], low.from[1] - near[1]) : Infinity
  const [e] = edges(near, g.plates.filter((q) => isLand(q) && q.b.kind !== 'beach' && q.h > 2.6)).filter((q) => q.far < reach && g.floor(...go(q.q, q.out, 8 + q.plate.h)) === null).sort((p, q) => p.far + p.plate.h * 0.1 - q.far - q.plate.h * 0.1)
  if (low && (!e || far < e.far + 3)) return [low]
  if (!e) return null
  const straight = [[1, 0], [0, 1], [-1, 0], [0, -1]].find(([x, y]) => e.out[0] * x + e.out[1] * y > 0.86) as Pt | undefined
  return landingAt(e.q, straight ?? e.out, e.plate.h)
}

/** joins stairs, a bridge or a dock to the floors around a spot. nothing when there is no good place for it */
export function connect(b: Block, near: Pt, g: Ground, reach = 5, free = false): Block | null {
  if (b.kind === 'stairs') return fitStairs(b, near, g, reach, free)
  if (b.kind === 'bridge') return b.from && Array.isArray(b.to) ? fitBridge(b, g, reach, free) : null
  return b.kind === 'dock' ? fitDock(b, near, g, reach, free) : null
}

/** joins something again that lost a floor. it looks around its middle first, and then around both ends */
export function rejoin(b: Block, near: Pt, g: Ground): Block | null {
  for (const p of [near, b.to, b.from]) {
    const got = Array.isArray(p) ? connect(b, p, g, 7) : null
    if (got) return got
  }
  return null
}

/** do both ends touch what they have to */
export function joined(b: Block, g: Ground): boolean {
  if (!b.from || !Array.isArray(b.to)) return false
  const a = b.from, z = b.to, long = Math.hypot(z[0] - a[0], z[1] - a[1]) || 1, d: Pt = [(z[0] - a[0]) / long, (z[1] - a[1]) / long]
  if (b.kind === 'dock') {
    const h = g.floor(...go(a, d, -0.6))
    return h !== null && h <= 2.6 && g.plates.filter(isLand).every((q) => !inside(q.p, ...z))
  }
  const up = g.floor(...go(a, d, b.kind === 'stairs' ? -0.7 : -0.5)), low = g.floor(...go(z, d, b.kind === 'stairs' ? 0.7 : 0.5))
  return up !== null && low !== null && (b.kind === 'bridge' || up >= low + 0.4)
}
