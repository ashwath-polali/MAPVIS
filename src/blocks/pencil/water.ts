import type { Line, Pt } from '../draw/lines.ts'
import { PAPER, STEP, under } from '../draw/space.ts'
import type { Drawing } from '../drawing.ts'
import { inserted } from '../order.ts'
import type { Block } from '../plan.ts'
import { watersOf } from '../wet.ts'
import type { Made, Stroke } from './land.ts'
import { shapeOf } from './land.ts'
import { calmed, fewer, longOf } from './line.ts'
import { bridged, bridgesOver } from './over.ts'

/** the spot of the ground at a pixel, on walls too. on the ocean it is the water */
export function groundAt(d: Drawing, px: number, py: number): { x: number; y: number; h: number; part: number; who: number; flag: number } {
  const p = Math.floor(py) * PAPER.w + Math.floor(px), { near, part, who, flag } = d.ground
  if (px < 0 || py < 0 || px >= PAPER.w || py >= PAPER.h || !part[p]) {
    const [x, y] = under(px, py, 0)
    return { x, y, h: 0, part: 0, who: 0, flag: 0 }
  }
  const a = (px - PAPER.cx) / STEP, b = (py - PAPER.cy) / STEP, k = ((near[p] + b) * 2) / 3
  return { x: (k + a) / 2, y: (k - a) / 2, h: near[p] - k, part: part[p], who: who[p], flag: flag[p] }
}

/** water on the island. a path that was there already goes over it on a bridge */
function poured(d: Drawing, b: Block): Made {
  const { blocks } = d.plan, over = blocks.filter((q) => q.kind === 'path').flatMap((q) => bridgesOver(q, watersOf([b]), d.floor)).filter((q) => !bridged(blocks, q))
  return { blocks: inserted(blocks, [b, ...over]), made: [b] }
}

/** nobody draws a river with a ruler, so a straight one bends a little */
function bent(p: Line): Line {
  const a = p[0], z = p[p.length - 1], dx = z[0] - a[0], dy = z[1] - a[1], long = Math.hypot(dx, dy)
  if (long < 8 || p.some((q) => Math.abs((q[0] - a[0]) * dy - (q[1] - a[1]) * dx) / long > 0.7)) return p
  const n = Math.max(3, Math.round(long / 4.5)), by = Math.min(0.95, long * 0.05)
  return Array.from({ length: n + 1 }, (_, i): Pt => { const t = i / n, off = i % n ? (i % 2 ? by : -by) : 0; return [Math.round((a[0] + dx * t - (dy / long) * off) * 100) / 100, Math.round((a[1] + dy * t + (dx / long) * off) * 100) / 100] })
}

/** a closed line is a pond, an open one a river that falls over every edge */
export function drawWater(d: Drawing, s: Stroke, wide: number): Made | null {
  const g = groundAt(d, ...s.line[0]), end = s.line[s.line.length - 1], gap = Math.hypot(end[0] - s.line[0][0], (end[1] - s.line[0][1]) * 2)
  if (s.pen !== 'free' || (gap < 4.5 * STEP && longOf(s.line) > 12 * STEP)) {
    const line = shapeOf(s, g.h), b: Block | null = line && { kind: 'pool', ...line }
    return b && poured(d, b)
  }
  const p: Line = s.line.map(([x, y]) => {
    const q = groundAt(d, x, y)
    return [q.x, q.y]
  })
  const along = bent(fewer(calmed(p, false, 3), false, 0.25, 1.4))
  if (along.length < 2 || longOf(along) < 2) return null
  // over the last edge, so that it falls all the way down
  const [a, z] = [along[along.length - 2], along[along.length - 1]], long = Math.hypot(z[0] - a[0], z[1] - a[1]) || 1, more: Pt = [z[0] + ((z[0] - a[0]) / long) * 2, z[1] + ((z[1] - a[1]) / long) * 2]
  const now = d.floor(...z), then = d.floor(...more)
  if (now !== null && (then === null || then < now - 0.5)) along.push([Math.round(more[0] * 4) / 4, Math.round(more[1] * 4) / 4])
  return poured(d, { kind: 'stream', along, wide })
}
