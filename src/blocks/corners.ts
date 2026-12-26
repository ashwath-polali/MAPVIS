import type { Pt } from './draw/lines.ts'
import type { Rect } from './draw/space.ts'
import { PAPER, around, both, isEmpty, nothing, under } from './draw/space.ts'
import type { Drawing } from './drawing.ts'
import type { Handle } from './handles.ts'
import type { Plan } from './plan.ts'
import { isFloor } from './plan.ts'
import { fine, grown, resized } from './resized.ts'
import { withSpots } from './spots.ts'

/** the box round what can be seen of some blocks */
export function boxOf(d: Drawing, which: number[]): Rect | null {
  const mine = new Set(which.map((i) => d.blocks[i]?.who)), { who, part } = d.sheet, all = [...d.pieces, ...d.floors].reduce((r, p) => (mine.has(p.who) && !isEmpty(p.s) ? around(r, p.s) : r), nothing()), b = both(all, { x0: 0, y0: 0, x1: PAPER.w, y1: PAPER.h })
  if (isEmpty(b)) return null
  const [one] = mine, his = mine.size === 1 ? (i: number) => part[i] !== 0 && who[i] === one : (i: number) => part[i] !== 0 && mine.has(who[i]), first = (y: number, x0: number, x1: number) => { for (let x = x0, i = y * PAPER.w + x0; x < x1; x++, i++) if (his(i)) return x; return -1 }
  let { y0, y1 } = b, x0 = b.x1, x1 = b.x0
  while (y0 < y1 && first(y0, b.x0, b.x1) < 0) y0++
  while (y1 > y0 && first(y1 - 1, b.x0, b.x1) < 0) y1--
  if (y1 <= y0) return null
  // from both sides, and only up to where something was found already
  for (let y = y0; y < y1; y++) {
    const x = first(y, b.x0, x0)
    if (x >= 0) x0 = x
    for (let q = b.x1 - 1; q >= x1; q--) if (his(y * PAPER.w + q)) { x1 = q + 1; break }
  }
  return { x0, y0, x1, y1 }
}

/** the four corners of the chosen things. pulling on one makes all of them bigger or smaller */
export function cornerKnobs(r: Rect | null): Handle[] {
  return r ? [[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]].map(([x, y], i) => ({ id: `k${i}`, look: 'size', x, y })) : []
}

/** what a corner was pulled from: itself, the one across that stays where it is, and how high the ground is there */
export interface Sizing { from: Pt; across: Pt; low: number; /** what gets bigger, and what only goes along because it stands on it */ all: Set<number>; along: Set<number>; spots: Set<string>; floors: number[] }

/** how many times as big it is with the mouse at a pixel */
export function timesAt({ from, across }: Sizing, px: number, py: number, free = false): number {
  const u = from[0] - across[0], v = from[1] - across[1], k = ((px - across[0]) * u + (py - across[1]) * v) / (u * u + v * v), step = free ? 200 : 50
  return Math.max(Math.min(1, 16 / Math.abs(u)), Math.min(4, Math.round(k * step) / step))
}

/** the plan with the chosen things k times as big. with land in it Thor's things keep their size, like in the whole island */
export function sized(plan: Plan, { across, low, all, along, spots, floors }: Sizing, k: number): Plan {
  const about = under(...across, low), land = [...all].some((i) => isFloor(plan.blocks[i])), go = (p: Pt): Pt => [fine(about[0] + (p[0] - about[0]) * k), fine(about[1] + (p[1] - about[1]) * k)]
  const blocks = plan.blocks.map((b, i) => (all.has(i) ? (land ? resized : grown)(b, k, about, floors[i]) : along.has(i) ? resized(b, k, about, floors[i], false) : b))
  return withSpots({ ...plan, blocks }, spots, go)
}
