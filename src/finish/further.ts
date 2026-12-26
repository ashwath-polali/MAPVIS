import type { Spot } from '../../server/spots.ts'
import type { Patch, Shape } from './brush.ts'
import type { Place } from './life.ts'
import type { Stairs } from './wrong.ts'

// the paper is only as big as the island on it. so when somebody builds on, or when the painting comes in, the same spot has other numbers than before,
// and everything somebody put there by hand has to go along

type P2 = [number, number]
type Fix = { walk?: Shape[]; block?: Shape[]; stairs?: Stairs } & Record<string, unknown>
export interface Further { p(at: P2): P2; fix<T extends Fix>(f: T): T; life(l: Place[]): Place[]; patches(l: Patch[]): Patch[]; spots(l: Spot[]): Spot[] }

export function further(dx: number, dy: number): Further {
  const p = ([x, y]: P2): P2 => [x + dx, y + dy], box = <T extends number[]>([a, b, c, d]: T) => [a + dx, b + dy, c + dx, d + dy] as unknown as T
  // an oval is its middle and how wide it is
  const shape = (s: Shape): Shape => ({ ...s, ...(s.box && { box: box(s.box) }), ...(s.poly && { poly: s.poly.map(p) }), ...(s.oval && { oval: [s.oval[0] + dx, s.oval[1] + dy, s.oval[2], s.oval[3]] }) })
  return {
    p,
    fix: (f) => ({ ...f, ...(f.walk && { walk: f.walk.map(shape) }), ...(f.block && { block: f.block.map(shape) }), ...(f.stairs && { stairs: Object.fromEntries(Object.entries(f.stairs).map(([n, q]) => [n, q.map(p)])) }) }),
    life: (l) => l.map((q) => ({ ...q, ...(q.x !== undefined && { x: q.x + dx }), ...(q.y !== undefined && { y: q.y + dy }), ...(q.outline && { outline: q.outline.map(p) }), ...(q.flow && { flow: q.flow.map(p) }) })),
    patches: (l) => l.map(([kind, ...n]) => [kind, ...n.map((v, i) => v + (i % 2 ? dy : dx))] as Patch),
    spots: (l) => l.map((s) => ({ ...s, x: s.x + dx, y: s.y + dy, ...(s.rect && { rect: box(s.rect) }), ...(s.poly && { poly: s.poly.map(p) }), ...(s.stand && { stand: p(s.stand) }) })),
  }
}
