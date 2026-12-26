import type { Floor } from '../draw/joins.ts'
import type { Line, Pt } from '../draw/lines.ts'
import { along } from '../draw/lines.ts'

/** nobody walks behind a fence that is this close to the edge */
export const BEHIND = 1.8

/** the strips of floor between a fence and an edge right next to it */
export function behindFence(p: Line, z: number, floor: Floor): Line[] {
  const out: Line[] = []
  for (let i = 1; i < p.length; i++) {
    const [a, b] = [p[i - 1], p[i]], long = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (long < 0.1) continue
    const spots = along([a, b], 0.5, false)
    for (const s of [1, -1]) {
      const at = ([x, y]: Pt, k: number): Pt => [x - ((b[1] - a[1]) / long) * s * k, y + ((b[0] - a[0]) / long) * s * k]
      const far = spots.map((q) => {
        for (let k = 0.3; k <= BEHIND; k += 0.25) {
          const h = floor(...at(q, k))
          if (h === null || Math.abs(h - z) > 0.6) return k
        }
        return 0
      })
      for (let k = 1; k < spots.length; k++) if (far[k - 1] && far[k]) out.push([spots[k - 1], spots[k], at(spots[k], far[k]), at(spots[k - 1], far[k - 1])])
    }
  }
  return out
}
