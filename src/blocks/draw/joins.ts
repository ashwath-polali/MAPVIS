import type { Pt } from './lines.ts'
import { along, even, strip } from './lines.ts'
import type { Block } from '../plan.ts'
import { BARK, mix, shades, Wrong } from './colors.ts'
import type { Shades } from './colors.ts'
import type { Named } from './ground.ts'
import type { Pen } from './pen.ts'
import { SIDE, TOP } from './space.ts'

export type Floor = (x: number, y: number) => number | null

export interface Ends { a: Pt; z: Pt; d: Pt; side: Pt; long: number }

/** both ends of something that joins two floors */
export function endsOf(b: Block & { name?: string }): Ends {
  if (!b.from || !Array.isArray(b.to)) throw new Wrong(`${b.name ?? b.kind} needs a from and a to`)
  const a = b.from, z = b.to, long = Math.hypot(z[0] - a[0], z[1] - a[1]), k = Math.max(1e-6, long)
  const d: Pt = [(z[0] - a[0]) / k, (z[1] - a[1]) / k]
  return { a, z, d, side: [-d[1], d[0]], long }
}

const past = (p: Pt, d: Pt, k: number): Pt => [p[0] + d[0] * k, p[1] + d[1] * k]

/** how high the floors are that some stairs join */
export function stairFloors(b: Block, floor: Floor) {
  const { a, z, d } = endsOf(b)
  return { up: floor(...past(a, d, -0.7)), low: floor(...past(z, d, 0.7)) }
}

export function stairs(pen: Pen, b: Named, up: number, low: number) {
  const { a, z, d, side } = endsOf(b), w = (b.wide ?? 3) / 2, c = shades(b.color ?? 'stone')
  // half a step up is one step, and more of them would only be specks
  const tall = Math.abs(up - low), n = tall < 0.8 ? 1 : Math.max(3, even(tall * 2)), foot = Math.min(up, low) - 0.3, way = Math.sign(up - low)
  const riser = c.map((v) => mix(v, [120, 80, 84], 0.3)) as unknown as Shades
  const on = (i: number): Pt => [a[0] + ((z[0] - a[0]) * i) / n, a[1] + ((z[1] - a[1]) * i) / n]
  for (let i = 0; i < n; i++) {
    const p = on(i), q = on(i + 1), h = up + ((low - up) * (i + 0.5)) / n, next = i < n - 1 ? up + ((low - up) * (i + 1.5)) / n : low
    const at = (s: Pt, k: number, v: number) => [...past(s, side, w * k), v]
    pen.face([at(p, 1, h), at(q, 1, h), at(q, -1, h), at(p, -1, h)], c, TOP, [0, 0, 1])
    pen.face([at(q, 1, h), at(q, -1, h), at(q, -1, next), at(q, 1, next)], riser, TOP, [d[0] * way, d[1] * way, 0])
    for (const k of [1, -1]) pen.face([at(p, k, h), at(q, k, h), at(q, k, foot), at(p, k, foot)], c, SIDE, [side[0] * k, side[1] * k, 0])
  }
  const edge = c.map((v) => mix(v, [116, 104, 116], 0.34)) as unknown as Shades, over = Math.min(0.55, tall * 0.3)
  for (const k of [1, -1]) {
    const at = (s: Pt, by: number, v: number) => [...past(s, side, (w + by) * k), v], out = [side[0] * k, side[1] * k, 0]
    pen.face([at(a, 0, up + over), at(z, 0, low + over), at(z, 0.5, low + over), at(a, 0.5, up + over)], edge, TOP, [0, 0, 1])
    pen.face([at(a, 0.5, up + over), at(z, 0.5, low + over), at(z, 0.5, foot), at(a, 0.5, foot)], edge, SIDE, out)
    pen.face([at(a, 0, up + over), at(z, 0, low + over), at(z, 0, low - 0.1), at(a, 0, up - 0.1)], edge, SIDE, [-out[0], -out[1], 0])
    pen.face([at(z, 0, low + over), at(z, 0.5, low + over), at(z, 0.5, foot), at(z, 0, foot)], edge, SIDE, [d[0], d[1], 0])
  }
}

/** how high a bridge is at a part of its way. even a flat one is a bit higher than the water, or nobody would see it */
export const bridgeAt = (b: Block, h0: number, h1: number, t: number) => h0 + (h1 - h0) * t + (typeof b.arch === 'number' ? Math.max(0.15, b.arch) : 0.9) * Math.sin(Math.PI * t)

export function bridge(pen: Pen, b: Named, h0: number, h1: number) {
  const { a, z, side } = endsOf(b), w = (b.wide ?? 3) / 2, n = 12, c = shades(b.color ?? 'stone')
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n, hp = bridgeAt(b, h0, h1, t0), hq = bridgeAt(b, h0, h1, t1)
    const p: Pt = [a[0] + (z[0] - a[0]) * t0, a[1] + (z[1] - a[1]) * t0], q: Pt = [a[0] + (z[0] - a[0]) * t1, a[1] + (z[1] - a[1]) * t1]
    const tint = c.map((v) => mix(v, [190, 140, 116], 0.16 * (i % 2))) as unknown as Shades
    pen.face([[...past(p, side, w), hp], [...past(q, side, w), hq], [...past(q, side, -w), hq], [...past(p, side, -w), hp]], tint, TOP, [0, 0, 1])
    for (const k of [1, -1]) {
      const e = past(p, side, w * k), f = past(q, side, w * k)
      pen.face([[...e, hp + 0.55], [...f, hq + 0.55], [...f, hq - 0.7], [...e, hp - 0.7]], c, SIDE, [side[0] * k, side[1] * k, 0])
      pen.wire([...e, hp + 0.55], [...f, hq + 0.55], 2, mix(c[0], [255, 244, 214], 0.4), 0.2, SIDE)
    }
  }
}

/** how a pier goes: its middle line in even steps and both of its edges. a corner is as wide as the rest of it */
export function pierLine(b: Block): { p: Pt[]; left: Pt[]; right: Pt[]; out: Pt[] } {
  const p = along(b.along!, 0.72, false), w = (b.wide ?? 2.6) / 2, n = p.length, left: Pt[] = [], right: Pt[] = [], out: Pt[] = []
  p.forEach((q, i) => {
    const a = p[Math.max(0, i - 1)], z = p[Math.min(n - 1, i + 1)], long = Math.max(1e-6, Math.hypot(z[0] - a[0], z[1] - a[1])), s: Pt = [-(z[1] - a[1]) / long, (z[0] - a[0]) / long]
    out.push(s)
    left.push(past(q, s, w))
    right.push(past(q, s, -w))
  })
  return { p, left, right, out }
}

/** planks on posts along a line. `under` says how deep the water is at a spot, and nothing where there is land */
export function pier(pen: Pen, b: Named, h: number, under: (x: number, y: number) => number | null) {
  const { p, left, right, out } = pierLine(b), c = shades(b.color ?? 'wood'), n = p.length - 1
  for (let i = 0; i < n; i++) {
    const plank = c.map((v) => mix(v, [96, 60, 58], [0, 0.2, 0.07, 0.16][i % 4])) as unknown as Shades
    pen.face([[...left[i], h], [...left[i + 1], h], [...right[i + 1], h], [...right[i], h]], plank, TOP, [0, 0, 1])
    for (const [e, k] of [[left, 1], [right, -1]] as const) pen.face([[...e[i], h], [...e[i + 1], h], [...e[i + 1], h - 0.4], [...e[i], h - 0.4]], c, SIDE, [out[i][0] * k, out[i][1] * k, 0])
  }
  for (const [i, way] of [[0, -1], [n, 1]] as const) pen.face([[...left[i], h], [...right[i], h], [...right[i], h - 0.4], [...left[i], h - 0.4]], c, SIDE, [out[i][1] * way, -out[i][0] * way, 0])
  const every = Math.max(2, Math.round(2.9 / 0.72))
  for (let i = 0; i <= n; i++) {
    if (i % every && i !== n) continue
    if (i === n && n % every && n % every < 2) continue
    for (const e of [left, right]) {
      const deep = under(...e[i])
      if (deep === null) continue
      pen.wire([...e[i], h + 0.55], [...e[i], deep], 3, BARK[1], 0.1, SIDE)
      pen.wire([...e[i], h + 0.75], [...e[i], h + 0.5], 3, mix(BARK[0], [255, 236, 200], 0.3), 0.12, SIDE)
    }
  }
}

export const deckOf = (b: Block) => strip([b.from!, b.to as Pt], b.wide ?? 2.4)

export function dock(pen: Pen, b: Named, h: number, floor: Floor) {
  const { a, z, d, side, long } = endsOf(b), w = (b.wide ?? 2.4) / 2, c = shades('wood')
  const n = Math.max(4, even(long * 1.4))
  const on = (i: number): Pt => [a[0] + ((z[0] - a[0]) * i) / n, a[1] + ((z[1] - a[1]) * i) / n]
  const at = (s: Pt, k: number, v: number) => [...past(s, side, w * k), v]
  for (let i = 0; i < n; i++) {
    const plank = c.map((v) => mix(v, [96, 60, 58], 0.2 * (i % 2))) as unknown as Shades
    pen.face([at(on(i), 1, h), at(on(i + 1), 1, h), at(on(i + 1), -1, h), at(on(i), -1, h)], plank, TOP, [0, 0, 1])
  }
  for (const k of [1, -1]) pen.face([at(a, k, h), at(z, k, h), at(z, k, h - 0.4), at(a, k, h - 0.4)], c, SIDE, [side[0] * k, side[1] * k, 0])
  pen.face([at(z, 1, h), at(z, -1, h), at(z, -1, h - 0.4), at(z, 1, h - 0.4)], c, SIDE, [d[0], d[1], 0])
  for (let i = 0; i < Math.floor(long / 3) + 1; i++) {
    const p = past(z, d, -(0.15 + i * 3))
    for (const k of [1, -1]) {
      const q = past(p, side, w * k * 0.98)
      if (floor(...q) === null) pen.wire([...q, h + 0.2], [...q, -1.2], 3, BARK[1], 0.1, SIDE)
    }
  }
}
