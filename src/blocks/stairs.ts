import type { Pt } from './draw/lines.ts'
import { inside } from './draw/lines.ts'
import type { Block } from './plan.ts'
import type { Edge, Ground } from './sides.ts'
import { edges, go, isLand } from './sides.ts'

const half = (v: number) => Math.round(v * 2) / 2, snap = (p: Pt): Pt => [half(p[0]), half(p[1])], tidy = (p: Pt): Pt => [Math.round(p[0] * 4) / 4 + 0, Math.round(p[1] * 4) / 4 + 0]
/** stairs lead onto everything, hills and sand too. Thor can walk there from then on */
const leads = isLand

/** how long stairs should be for what they climb */
const run = (up: number, low: number) => Math.max(1.5, half((up - low) * 1.15))

/** straight off a side, with both ends on half steps */
function straight(b: Block, e: Edge, g: Ground, free: boolean): Block | null {
  const up = e.plate.h, on = free ? (p: Pt) => p : snap
  for (const back of [0.3, 0.8, 0, 1.3])
    for (const more of [0, 0.5, 1, 1.5, 2, 3]) {
      const from = on(go(e.q, e.out, -back)), top = g.floor(...go(from, e.out, -0.7))
      if (top === null || Math.abs(top - up) > 0.05) continue
      const guess = g.floor(...go(e.q, e.out, run(up, up - 2) + 1.2)) ?? g.floor(...go(e.q, e.out, 2))
      if (guess === null) continue
      const to = on(go(from, e.out, run(up, Math.min(guess, up - 0.5)) + more)), low = g.floor(...go(to, e.out, 0.7))
      if (low === null || low > up - 0.4 || Math.hypot(to[0] - from[0], to[1] - from[1]) < (up - low) * 0.75) continue
      const plate = g.plates.find((q) => q.h === low && inside(q.p, ...go(to, e.out, 0.7)))
      if (!plate || !leads(plate)) continue
      return { ...b, from, to }
    }
  return null
}

/** straight stairs from the edge of a high floor down to a low one, as short as they can be, and going the way somebody drew */
export function flight(e: Edge, low: number, g: Ground, wide: number, way: Pt): Block | null {
  const up = e.plate.h, drawn = (Math.atan2(e.out[0] * way[1] - e.out[1] * way[0], e.out[0] * way[0] + e.out[1] * way[1]) * 180) / Math.PI, mine = Math.max(-75, Math.min(75, Math.round(drawn / 5) * 5))
  for (const turn of [mine, ...[0, 25, -25, 50, -50, 70, -70].sort((a, b) => Math.abs(a - mine) - Math.abs(b - mine))]) {
    const a = (turn * Math.PI) / 180, out: Pt = [e.out[0] * Math.cos(a) - e.out[1] * Math.sin(a), e.out[0] * Math.sin(a) + e.out[1] * Math.cos(a)]
    for (const back of [0.3, 0.8, 1.4, 2.4, 3.6, 5]) {
      const from = tidy(go(e.q, out, -back)), top = g.floor(...go(from, out, -0.7))
      if (top === null || Math.abs(top - up) > 0.05) continue
      for (let long = Math.max(1.5, (up - low) * 0.8); long < (up - low) * 1.6 + 7; long += 0.5) {
        const to = tidy(go(from, out, long)), at = g.floor(...go(to, out, 0.7)), next = g.floor(...go(to, out, 1.6))
        if (at !== null && Math.abs(at - low) < 0.05 && (next === null || Math.abs(next - low) < 0.05 || next < low)) return { kind: 'stairs', from, to, ...(wide === 3 ? {} : { wide }) }
      }
    }
  }
  return null
}

/** the floor in front of a side, where stairs could end */
function below(e: Edge, g: Ground): number | null {
  for (const far of [1.5, 3, 4.5, 6, 8]) {
    const p = go(e.q, e.out, far), h = g.floor(...p), q = h === null ? undefined : g.plates.find((o) => Math.abs(o.h - h) < 0.05 && inside(o.p, ...p))
    if (h !== null && h < e.plate.h - 0.4 && q && leads(q)) return h
  }
  return null
}

/** stairs that lean on the closest side of a higher floor and go down to what lies in front of it. a side that nobody can see comes last */
export function fitStairs(b: Block, near: Pt, g: Ground, reach: number, free: boolean, way?: Pt): Block | null {
  const highs = g.plates.filter((q) => leads(q) && q.h > 0.8), behind = (e: Edge) => (e.out[0] + e.out[1] < -0.2 ? 8 : 0)
  const all = [...edges(near, highs, true), ...edges(near, highs)].filter((e) => e.far < reach).sort((a, c) => a.far + behind(a) - c.far - behind(c))
  for (const e of all) {
    const low = below(e, g), got = (way ? null : straight(b, e, g, free)) ?? (low === null ? null : flight(e, low, g, b.wide ?? 3, way ?? e.out))
    if (got) return { ...b, from: got.from, to: got.to }
  }
  return null
}

/** the floors at both ends of stairs and bridges, by their number */
export function ledTo(links: Block[], g: Ground): Set<number> {
  const out = new Set<number>()
  for (const { kind, from: a, to: z } of links) {
    if (!a || !Array.isArray(z) || kind === 'dock') continue
    const long = Math.hypot(z[0] - a[0], z[1] - a[1]) || 1, d: Pt = [(z[0] - a[0]) / long, (z[1] - a[1]) / long], past = kind === 'stairs' ? 0.7 : 0.5
    for (const p of [go(a, d, -past), go(z, d, past)]) {
      const h = g.floor(...p), q = h === null ? undefined : g.plates.filter((o) => Math.abs(o.h - h) < 0.05 && inside(o.p, ...p)).pop()
      if (q && isLand(q)) out.add(q.b.who)
    }
  }
  return out
}
