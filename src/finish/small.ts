import type { Box, Place } from './life.ts'

// a cat, a bird, pigeons, sparks, leaves and snow: where they go when somebody clicks or pulls. what comes out is what the engine's life.json has for them,
// so the game plays them without knowing that they're from here

export const SMALL = ['sparks', 'cat', 'bird', 'pigeons', 'leaves', 'snow'] as const
export type Small = (typeof SMALL)[number]
export const isSmall = (way: string): way is Small => (SMALL as readonly string[]).includes(way)
/** these come down over a part of the island, so somebody pulls over it */
export const falls = (way: string) => way === 'leaves' || way === 'snow'
/** there's one where he clicked, and not another one on every crate that looks the same */
export const single = (kind: string) => ['cat', 'perch', 'pigeons', 'leaves', 'snow'].includes(kind)
/** why it can't be there */
export const NOT_HERE: Record<string, string> = { pigeons: 'They only sit on the ground.', leaves: "That's all water." }

/** what's on the island at a pixel */
export interface On {
  w: number
  h: number
  /** there's painting, and no sea */
  solid(x: number, y: number): boolean
  /** which floor it is, and 0 where Thor can't stand */
  floor(x: number, y: number): number
  /** the row on the ground of something he walks behind, and 0 when there's nothing like that */
  row(x: number, y: number): number
  trees: Box[]
}
type P = [number, number]
type New = Omit<Place, 'name'>

const area = ([a, b, c, d]: Box) => Math.max(0, c - a) * Math.max(0, d - b)
const shared = (a: Box, b: Box) => area([Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])])
const middle = ([a, b, c, d]: Box): P => [Math.round((a + c) / 2), Math.round((b + d) / 2)]
/** up on a roof it's drawn in front of the roof. the edge of a roof is a pixel off now and then */
const under = (on: On, x: number, y: number) => Math.max(...[[0, 0], [0, 1], [0, 2], [0, -1], [1, 0], [-1, 0]].map(([a, b]) => on.row(x + a, y + b)))
/** nothing hides it there */
const open = (on: On, x: number, y: number) => on.floor(x, y) > 0 && on.row(x, y) <= y

function bird(on: On, x: number, y: number): New {
  const row = under(on, x, y), up = row > y, ground = !up && open(on, x, y), top = up && on.row(x, y - 4) !== row
  // the game lets out one bird for two spots, so it gets another one right next to this one: on the same edge, the same slope or the same floor
  const like = (a: number, b: number) => (up ? on.row(a, b + 1) === row && (on.row(a, b - 4) !== row) === top : ground ? open(on, a, b) && on.floor(a, b) === on.floor(x, y) : on.solid(a, b) && !on.floor(a, b) && !on.row(a, b))
  const next = [11, -11, 15, -15, 8, -8, 20, -20].flatMap((d) => [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6].map((e): P => [x + d, y + e])).find(([a, b]) => like(a, b)) ?? [x, y]
  return { kind: 'perch', x, y, ...(!ground && { foot: [x, up ? row : y + 1] as P }), next }
}

function pigeons(on: On, x: number, y: number): New | null {
  const near = [0, 4, 8, 12, 16].flatMap((r) => Array.from({ length: r ? 8 : 1 }, (_, i): P => [Math.round(x + r * Math.cos((i * Math.PI) / 4)), Math.round(y + r * 0.7 * Math.sin((i * Math.PI) / 4))])).find(([a, b]) => open(on, a, b))
  if (!near) return null
  const [u, v] = near, spots = [[0, 0], [-13, 5], [12, 4], [-5, -7], [10, -6], [-21, -2], [21, -1], [2, 11], [-11, 13], [16, 11]].map(([a, b]): P => [u + a, v + b]).filter(([a, b]) => open(on, a, b)).slice(0, 5)
  return { kind: 'pigeons', x: u, y: v, spots }
}

function leaves(on: On, box: Box): New | null {
  const [a, b, c, d] = box
  let any = false
  for (let y = b; y <= d && !any; y += 3) for (let x = a; x <= c && !any; x += 3) any = on.solid(x, y)
  if (!any) return null
  const [x, y] = middle(box), far = (t: Box) => { const [u, v] = middle(t); return Math.hypot(u - x, v - y) }
  // they have the colors of the tree they come from: the one he pulled over, or the closest one
  const [of = box] = [...on.trees].sort((s, t) => shared(t, box) - shared(s, box) || far(s) - far(t))
  return { kind: 'leaves', x, y, of, over: [[a, b], [c, b], [c, d], [a, d]], many: Math.max(4, Math.min(12, Math.round(area(box) / 1100))) }
}

/** what somebody clicked, or pulled from one spot to another. null when it can't be there */
export function small(way: Small, from: P, to: P, on: On): New | null {
  const [x, y] = from.map(Math.round), [u, v] = to.map(Math.round), pulled = Math.hypot(u - x, v - y) > 8, in_ = (n: number, most: number) => Math.max(0, Math.min(most - 1, n))
  const part = (half: P): Box => (pulled ? [in_(Math.min(x, u), on.w), in_(Math.min(y, v), on.h), in_(Math.max(x, u), on.w), in_(Math.max(y, v), on.h)] : [in_(x - half[0], on.w), in_(y - half[1], on.h), in_(x + half[0], on.w), in_(y + half[1], on.h)])
  if (way === 'sparks') return { kind: 'embers', x, y, every: 0.9 }
  if (way === 'cat') { const row = under(on, x, y); return { kind: 'cat', x, y, ...(pulled && { to: [u, v] as P }), ...(row > y && { foot: [x, row] as P }) } }
  if (way === 'bird') return bird(on, x, y)
  if (way === 'pigeons') return pigeons(on, x, y)
  if (way === 'leaves') return leaves(on, part([34, 22]))
  // one click, and it snows everywhere
  const box: Box = pulled ? part([0, 0]) : [0, 0, on.w, on.h], [a, b] = middle(box)
  return { kind: 'snow', x: a, y: b, box }
}
