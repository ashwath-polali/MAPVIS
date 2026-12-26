import type { Floor } from '../draw/joins.ts'
import type { Line, Pt } from '../draw/lines.ts'
import { along, curve } from '../draw/lines.ts'
import type { Block } from '../plan.ts'
import type { Water } from '../wet.ts'
import { BANK, offWater } from '../wet.ts'

/** the bridge of a path. its rail covers some of it, so it's wider than the path and he gets over from everywhere on it */
export const bridgeOf = (path: number, a: Pt, z: Pt): Block => ({ kind: 'bridge', from: tidy(a), to: tidy(z), wide: Math.max(3.5, Math.min(7, path + 2.5)) })

/** a bridge starts this far from the water, and is never shorter than SHORT. a path goes around a pond wider than POND */
const ROOM = 0.7, SHORT = 3.5, POND = 12
const tidy = ([x, y]: Pt): Pt => [Math.round(x * 4) / 4 + 0, Math.round(y * 4) / 4 + 0], far = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** which side of a line a spot is on, 1 or -1 */
function sideOf(p: Line, [x, y]: Pt) {
  let best = Infinity, side = 1
  for (let i = 1; i < p.length; i++) {
    const [ax, ay] = p[i - 1], dx = p[i][0] - ax, dy = p[i][1] - ay, t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / Math.max(1e-9, dx * dx + dy * dy))), d = Math.hypot(x - ax - dx * t, y - ay - dy * t)
    if (d < best) [best, side] = [d, Math.sign(dx * (y - ay) - dy * (x - ax)) || 1]
  }
  return side
}

/** a bridge for every place where a path goes over water, with both ends on dry ground on the path */
export function bridgesOver(path: Block, waters: Water[], floor: Floor): Block[] {
  if (!path.along || !waters.length) return []
  const p = along(curve(path.along, false), 0.25, false), last = p.length - 1, off = p.map((q) => Math.min(...waters.map((w) => offWater(w, ...q)))), out: Block[] = []
  for (let i = 0; i <= last; i++) {
    if (off[i] >= BANK) continue
    const start = i
    while (i < last && off[i + 1] < BANK) i++
    let a = start - 1, z = i + 1
    const wet = p.slice(start, z), goesOver = (w: Water) => wet.some((q) => offWater(w, ...q) < 0) && (w.line ? sideOf(w.line, p[a]) !== sideOf(w.line, p[z]) : wet.length * 0.25 < POND)
    if (a < 0 || z > last || !waters.some(goesOver)) continue
    while (a > 0 && off[a] < BANK + ROOM) a--
    while (z < last && off[z] < BANK + ROOM) z++
    while (far(p[a], p[z]) < SHORT && (a > 0 || z < last)) [a, z] = [Math.max(0, a - 1), Math.min(last, z + 1)]
    if (floor(...p[a]) !== null && floor(...p[z]) !== null) out.push(bridgeOf(path.wide ?? 2, p[a], p[z]))
  }
  return out
}

/** is there a bridge already where this one would be */
export const bridged = (blocks: Block[], b: Block) => {
  const mid = (q: Block): Pt => [(q.from![0] + (q.to as Pt)[0]) / 2, (q.from![1] + (q.to as Pt)[1]) / 2]
  return blocks.some((q) => q.kind === 'bridge' && q.from && Array.isArray(q.to) && far(mid(q), mid(b)) < 3)
}
