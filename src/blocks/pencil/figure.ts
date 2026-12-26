import type { Line, Pt } from '../draw/lines.ts'
import { along } from '../draw/lines.ts'
import { STEP, under } from '../draw/space.ts'
import type { Drawing } from '../drawing.ts'
import { inserted } from '../order.ts'
import type { Block, Color, Solid } from '../plan.ts'
import { swellOf } from '../things/drawn.ts'
import type { Made } from './land.ts'
import { calmed, longOf } from './line.ts'
import { seenOf, surfaceAt } from './rest.ts'
import { groundAt } from './water.ts'

/** how thick a rope is at first, and how many pixels of the paper one step is across something that faces us */
export const ROPE = 0.8
const ACROSS = STEP * Math.SQRT2, FACING = 315

/** the line comes back to where it began, so somebody means everything inside it */
export const closes = (p: Line) => {
  const long = longOf(p), a = p[0], z = p[p.length - 1]
  return long > 16 && Math.hypot(a[0] - z[0], a[1] - z[1]) < Math.min(20, long * 0.2)
}

/** the same line with only the points it needs */
export function simpler(p: Line, off: number): Line {
  if (p.length < 3) return p
  const [ax, ay] = p[0], [bx, by] = p[p.length - 1], dx = bx - ax, dy = by - ay, long = Math.hypot(dx, dy)
  let far = 0, at = 0
  for (let i = 1; i < p.length - 1; i++) {
    const d = long < 1e-6 ? Math.hypot(p[i][0] - ax, p[i][1] - ay) : Math.abs(dx * (p[i][1] - ay) - dy * (p[i][0] - ax)) / long
    if (d > far) [far, at] = [d, i]
  }
  return far <= off ? [p[0], p[p.length - 1]] : [...simpler(p.slice(0, at + 1), off).slice(0, -1), ...simpler(p.slice(at), off)]
}

const tidy = (v: number, by = 100) => Math.round(v * by) / by + 0, quarter = (v: number, least: number) => Math.max(least, Math.round(v * 4) / 4)

/** an outline on the screen becomes something round that stands there and faces us, and a line that stays open becomes a rope */
export function drawFigure(d: Drawing, line: Line, look: { color: Color; name?: string; answers?: string }): Made | null {
  if (line.length < 3 || longOf(line) < 10) return null
  const shut = closes(line), even = along(line, 2, shut), soft = calmed(even, shut, 2), p = simpler(shut ? [...soft, soft[0]] : soft, 0.45)
  if (shut) p.pop()
  if (p.length < (shut ? 3 : 2)) return null
  const room = shut ? 0 : (ROPE * STEP) / 2, xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  const wide = tidy((x1 - x0) / ACROSS + 2 * (room / STEP)), high = tidy((y1 - y0) / STEP + 2 * (room / STEP)), flat = (a: number, z: number, v: number) => (z - a < 0.5 ? 0.5 : (v - a) / (z - a))
  if (Math.max(wide, high) < 0.6) return null
  const s: Solid = { shape: shut ? 'drawn' : 'rope', at: [0, 0, 0], size: [Math.max(0.25, wide), ROPE, Math.max(0.25, high)], turn: FACING, line: p.map(([x, y]): Pt => [tidy(flat(x0, x1, x), 1000), tidy(flat(y0, y1, y1 + y0 - y), 1000)]) }
  if (shut) s.size[1] = quarter(Math.min(swellOf(s).thick, Math.min(wide, high) * 0.75), 0.25)
  // it stands on whatever is under its lowest point
  const foot = p[ys.indexOf(y1)], on = surfaceAt(seenOf(d), foot[0], y1 - 0.5), g = groundAt(d, foot[0], y1 - 0.5), h = on.what === 'thing' ? on.h : on.what === 'water' ? 0 : (on.flat ? d.plateAt(g.x, g.y)?.h : undefined) ?? on.h
  const at = under((x0 + x1) / 2, y1 + room, h).map((v) => tidy(v)) as Pt, own = Math.abs((d.floor(...at) ?? 0) - h) > 0.05 || on.what === 'thing' ? { z: tidy(h) } : {}
  const b: Block = { kind: 'model', ...(look.name ? { name: look.name } : {}), ...(look.answers ? { answers: look.answers } : {}), at, ...own, parts: [{ ...s, color: look.color }] }
  return { blocks: inserted(d.plan.blocks, [b]), made: [b] }
}
