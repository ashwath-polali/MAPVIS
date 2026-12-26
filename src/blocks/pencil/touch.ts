import type { Block, Solid, Spot3 } from '../plan.ts'
import { isDrawn, spotIn } from '../things/drawn.ts'
import { standing } from '../things/solids.ts'

const CLOSE = 0.3, GRID = [0, 0.25, 0.5, 0.75, 1]

/** from a spot of the island back to the shape's own spots, where the foot is from -0.5 to 0.5 and the height from 0 to 1 */
function homeOf(s: Solid, x: number, y: number, z: number): (p: Spot3) => Spot3 {
  const go = standing(s, x, y, z), o = go([0, 0, 0]), ways = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as Spot3[]).map((p) => go(p).map((v, i) => v - o[i]))
  return (p) => ways.map((w) => w.reduce((sum, v, i) => sum + v * (p[i] - o[i]), 0) / w.reduce((sum, v) => sum + v * v, 0)) as Spot3
}

/** true when a spot is in a shape or very close to it. a, b and c are the shape's own */
function within(s: Solid, [a, b, c]: Spot3): boolean {
  if (isDrawn(s)) return spotIn(s, a, b, c, CLOSE)
  const [ea, eb, ec] = s.size.map((v) => CLOSE / v)
  if (c < -ec || c > 1 + ec) return false
  const up = Math.max(0, Math.min(1, c)), wide = 0.5 * (1 + ((s.top ?? (s.shape === 'cone' ? 0 : 1)) - 1) * up), round = (ra: number, rb: number) => (a / (ra + ea)) ** 2 + (b / (rb + eb)) ** 2 <= 1
  if (s.shape === 'tube' || s.shape === 'cone') return round(wide, wide)
  if (s.shape === 'dome') return (a / (0.5 + ea)) ** 2 + (b / (0.5 + eb)) ** 2 + (up / (1 + ec)) ** 2 <= 1
  if (s.shape === 'ball') return (a / (0.5 + ea)) ** 2 + (b / (0.5 + eb)) ** 2 + ((c - 0.5) / (0.5 + ec)) ** 2 <= 1
  if (s.shape === 'ring') return round(0.5, 0.5) && Math.hypot(a, b) > 0.32 - ea
  return Math.abs(a) <= wide + ea && Math.abs(b) <= wide + eb
}

/** two shapes that stand somewhere touch each other */
function meet(s: Solid, at: Spot3, o: Solid, there: Spot3): boolean {
  const go = standing(s, ...at), home = homeOf(o, ...there)
  for (const a of GRID) for (const b of GRID) for (const c of GRID) {
    const p: Spot3 = [a - 0.5, b - 0.5, c]
    if (within(s, p) && within(o, home(go(p)))) return true
  }
  return false
}

const solids = (b: Block) => (b.parts ?? []).filter((p) => p.shape && p.at && p.size) as Solid[]

/** two things out of shapes touch each other. za and zb are how high they stand */
export function touches(a: Block, za: number, b: Block, zb: number): boolean {
  if (!a.at || !b.at) return false
  const p: Spot3 = [...a.at, za], q: Spot3 = [...b.at, zb]
  return solids(a).some((s) => solids(b).some((o) => meet(s, p, o, q) || meet(o, q, s, p)))
}
