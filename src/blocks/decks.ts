import type { Named, Plate } from './draw/ground.ts'
import type { Line, Pt } from './draw/lines.ts'
import { oval, roundTheSameWay } from './draw/lines.ts'
import type { Part } from './plan.ts'
import { isThing } from './plan.ts'

/** the flat top of a shape, seen from above. nothing when it leans or ends in a point */
function topOf(p: Part): Line | null {
  if (!p.size || p.tilt || p.roll || p.lies) return null
  const round = p.shape === 'tube', pull = p.top ?? 1
  if ((p.shape !== 'box' && !round) || pull < 0.5) return null
  const [w, d] = [(p.size[0] / 2) * pull, (p.size[1] / 2) * pull], a = ((p.turn ?? 0) * Math.PI) / 180, [x, y] = p.at ?? [0, 0]
  const flat: Line = round ? oval(0, 0, w, d, 20) : [[-w, -d], [w, -d], [w, d], [-w, d]]
  return roundTheSameWay(flat.map(([u, v]): Pt => [x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a)]))
}

/** the tops of everything he can walk on, as floors */
export function decksOf(blocks: Named[], floor: (x: number, y: number) => number | null, keep: (b: Named, on: number, f: () => Plate[]) => Plate[]): Plate[] {
  return blocks.flatMap((b) => {
    if (!b.walk || !b.at || !b.parts || !isThing(b)) return []
    const on = b.z ?? (floor(...b.at) ?? 0) + (b.on ?? 0)
    return keep(b, on, () => b.parts!.flatMap((p) => {
      const flat = topOf(p)
      return flat ? [{ p: flat.map(([x, y]): Pt => [x + b.at![0], y + b.at![1]]), h: on + (p.at?.[2] ?? 0) + p.size![2], b: { ...b, kind: 'plaza', walk: true } }] : []
    }))
  })
}
