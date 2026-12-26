import { curve, oval, strip } from './lines.ts'
import type { Line } from './lines.ts'
import type { Rgb } from './colors.ts'
import type { Named } from './ground.ts'
import { outlineOf } from './ground.ts'
import { liquidOf, outer } from './laid.ts'

/** a light on the ground: where it reaches, how far that is from its middle, its color and how strong it is */
export interface Glow { p: Line; wide: number; warm?: Rgb; much?: number; up: number }
const FIRE: Rgb = [255, 146, 72], LAVA: Rgb = [255, 122, 56]

/** what a block throws on the ground round it when it shines */
export function glowsOf(b: Named): Glow[] {
  if (b.hidden) return []
  if ((b.kind === 'pool' || b.kind === 'stream') && liquidOf(b).shines) return [{ p: b.kind === 'pool' ? outer(outlineOf(b, true), 2) : strip(curve(b.along!, false), (b.wide ?? 1.6) + 4), wide: 2, warm: LAVA, much: 1.1, up: 0 }]
  if (b.kind === 'lamp') return [{ p: oval(b.at![0], b.at![1], 2.6, 2.6, 24), wide: 2.6, up: 0 }]
  if (b.kind === 'fire') return [{ p: oval(b.at![0], b.at![1], 3, 3, 24), wide: 3, warm: FIRE, much: 1.1, up: 0 }]
  if (b.kind === 'lights' && b.from && Array.isArray(b.to)) return [{ p: strip([b.from, b.to], 4), wide: 2, much: 0.7, up: 0 }]
  if (b.kind !== 'model' || !b.at) return []
  const [x, y] = b.at, all = (b.parts ?? []).flatMap((p): { x: number; y: number; r: number; z: number }[] => {
    if (p.bulb) return [{ x: p.bulb[0], y: p.bulb[1], r: 0.4, z: p.bulb[2] }]
    if (!p.lit || !p.at || !p.size) return []
    return [{ x: p.at[0], y: p.at[1], r: Math.max(p.size[0], p.size[1]) / 2, z: p.at[2] }]
  }).filter((q) => q.z < 7).sort((a, z) => z.r - a.r)
  const out: Glow[] = []
  // several lights right next to each other are one
  for (const q of all) if (out.length < 5 && !out.some((o) => Math.hypot(o.p[0][0] - o.wide - x - q.x, o.p[0][1] - y - q.y) < o.wide * 0.7)) { const r = q.r + 2.1; out.push({ p: oval(x + q.x, y + q.y, r, r, 24), wide: r, much: 0.9, up: 0 }) }
  return out
}
