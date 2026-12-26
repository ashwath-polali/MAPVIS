import type { Line } from '../draw/lines.ts'
import type { Pen } from '../draw/pen.ts'
import type { Look } from './onside.ts'
import { THING } from '../draw/space.ts'
import type { Color, Solid, Spot3 } from '../plan.ts'
import { HEAD } from './stand.ts'

export const SOLIDS = ['box', 'tube', 'cone', 'dome', 'ball', 'wedge', 'ring']

/** a flat side of a shape. from is a spot inside, so the side knows which way is out */
interface Side { p: Spot3[]; from: Spot3; plain?: boolean; cap?: boolean; stripe?: boolean; /** what somebody who draws on it calls it. none for what stands on the ground */ id?: string }

const AROUND = 24
const turnOf = (i: number, n = AROUND) => ((i + (n === 4 ? 0.5 : 0)) * 2 * Math.PI) / n
const round = (r: number, z: number, i: number, n = AROUND): Spot3 => { const k = n === 4 ? r * Math.SQRT2 : r; return [k * Math.cos(turnOf(i, n)), k * Math.sin(turnOf(i, n)), z] }

/** what goes round: rings of some radius at some height, joined */
function turned(rings: [number, number][], mid: number, n = AROUND): Side[] {
  const out: Side[] = []
  for (let k = 0; k + 1 < rings.length; k++) {
    const [r0, z0] = rings[k], [r1, z1] = rings[k + 1]
    for (let i = 0; i < n; i++) {
      const p = [...(r0 > 1e-3 ? [round(r0, z0, i, n), round(r0, z0, i + 1, n)] : [round(0, z0, i, n)]), ...(r1 > 1e-3 ? [round(r1, z1, i + 1, n), round(r1, z1, i, n)] : [round(0, z1, i, n)])]
      out.push({ p, from: [0, 0, r0 === r1 ? (z0 + z1) / 2 : mid], plain: rings.length > 3 && k % 3 !== 1, stripe: n < 13 ? i % 2 === 0 : i % 3 === 0, id: 'front' })
    }
  }
  return out
}
const lid = (r: number, z: number, from: number, n = AROUND): Side => ({ p: Array.from({ length: n }, (_, i) => round(r, z, i, n)), from: [0, 0, from], cap: from < z, id: from < z ? 'top' : undefined })

/** a side with four corners cut into strips, every other one in the second color */
function strips({ p, ...rest }: Side, many: number): Side[] {
  if (p.length < 4) return [{ p, ...rest }]
  const on = (a: Spot3, z: Spot3, t: number): Spot3 => [a[0] + (z[0] - a[0]) * t, a[1] + (z[1] - a[1]) * t, a[2] + (z[2] - a[2]) * t], [a, b, c, d] = p
  return Array.from({ length: many }, (_, i) => ({ ...rest, stripe: i % 2 === 1, p: [on(a, d, i / many), on(b, c, i / many), on(b, c, (i + 1) / many), on(a, d, (i + 1) / many)] }))
}

/** all its corners in its own size */
export const cornersOf = (s: Solid) => sidesOf(s).flatMap((q) => q.p)

/** its flat sides that have a name */
export const flatsOf = (s: Solid) => sidesOf(s).filter((q) => q.id && q.id !== 'front')

/** every shape is one step wide, deep and high here, and stands on 0, 0 */
function sidesOf(s: Solid): Side[] {
  const top = s.top ?? (s.shape === 'cone' ? 0 : 1), t = top / 2, n = s.corners ? Math.max(3, Math.min(AROUND, Math.round(s.corners))) : AROUND
  if (s.shape === 'tube' || s.shape === 'cone') return [...turned([[0.5, 0], [t, 1]], 0.5, n), lid(0.5, 0, 0.5, n), ...(top > 0.02 ? [lid(t, 1, 0.5, n)] : [])]
  if (s.shape === 'dome') return [...turned(Array.from({ length: 7 }, (_, k) => [0.5 * Math.cos((k * Math.PI) / 12), Math.sin((k * Math.PI) / 12)]), 0, n), lid(0.5, 0, 0.5, n)]
  if (s.shape === 'ball') return turned(Array.from({ length: 11 }, (_, k) => [0.5 * Math.sin((k * Math.PI) / 10), 0.5 - 0.5 * Math.cos((k * Math.PI) / 10)]), 0.5, n)
  if (s.shape === 'ring') {
    const thick = Math.min(0.24, s.size[2] / 2 / Math.max(s.size[0], s.size[1])), n = 8, out: Side[] = []
    const at = (i: number, k: number): Spot3 => round(0.5 - thick + thick * Math.cos((k * 2 * Math.PI) / n), 0.5 + 0.5 * Math.sin((k * 2 * Math.PI) / n), i)
    for (let i = 0; i < AROUND; i++) for (let k = 0; k < n; k++) out.push({ p: [at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)], from: round(0.5 - thick, 0.5, i + 0.5), stripe: i % 6 < 3, id: 'front' })
    return out
  }
  const mid: Spot3 = [0, 0, 0.5], flat = (p: Spot3[], cap = false, id = cap ? 'top' : undefined): Side => ({ p, from: mid, cap, id })
  if (s.shape === 'wedge') {
    const a: Spot3[] = [[-0.5, -0.5, 0], [0.5, -0.5, 0], [0.5, 0.5, 0], [-0.5, 0.5, 0]], b: Spot3[] = [[-0.5, -0.5, 1], [-0.5, 0.5, 1]], from: Spot3 = [-0.2, 0, 0.3]
    return [[a[0], a[1], a[2], a[3]], [a[0], a[3], b[1], b[0]], [a[1], a[2], b[1], b[0]], [a[0], a[1], b[0]], [a[3], a[2], b[1]]].map((p, i) => ({ p, from, id: [undefined, '-x', 'top', '-y', 'y'][i] }))
  }
  const low = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]], up = low.map(([x, y]): Spot3 => [x * top, y * top, 1]), foot = low.map(([x, y]): Spot3 => [x, y, 0])
  return [flat(foot), ...(top > 0.02 ? [flat(up, true)] : []), ...low.map((_, i) => flat(top > 0.02 ? [foot[i], foot[(i + 1) % 4], up[(i + 1) % 4], up[i]] : [foot[i], foot[(i + 1) % 4], up[i]], false, ['-y', 'x', 'y', '-x'][i]))]
}

/** how far the lowest corner of a leaning shape is under its foot */
export function lowOf(s: Solid): number {
  const [w, d, h] = s.size, tilt = ((s.tilt ?? 0) * Math.PI) / 180, roll = ((s.roll ?? 0) * Math.PI) / 180, top = s.top ?? (s.shape === 'cone' ? 0 : 1), wide = (w * Math.abs(Math.sin(tilt))) / 2, deep = (d * Math.abs(Math.sin(roll)) * Math.abs(Math.cos(tilt))) / 2
  return s.shape === 'ball' ? -h / 2 : Math.min(0, -wide - deep, h * Math.cos(tilt) * Math.cos(roll) - (wide + deep) * top)
}

/** from the shape's own spots to the spots of the island. a tilted one leans over from its foot, and its lowest corner stays on the ground */
export function standing(s: Solid, x: number, y: number, z: number): (p: Spot3) => Spot3 {
  const [w, d, h] = s.size, tilt = ((s.tilt ?? 0) * Math.PI) / 180, roll = ((s.roll ?? 0) * Math.PI) / 180, turn = ((s.turn ?? 0) * Math.PI) / 180, [ct, st, cr, sr, co, so] = [Math.cos(tilt), Math.sin(tilt), Math.cos(turn), Math.sin(turn), Math.cos(roll), Math.sin(roll)]
  const ball = s.shape === 'ball', low = lowOf(s)
  return ([a, b, c]) => {
    const u = a * w, v0 = b * d, k0 = (c - (ball ? 0.5 : 0)) * h, v = v0 * co - k0 * so, k = v0 * so + k0 * co, lean = u * ct + k * st, up = k * ct - u * st
    return [x + s.at[0] + lean * cr - v * sr, y + s.at[1] + lean * sr + v * cr, z + s.at[2] - low + up]
  }
}

/** the ground under a shape that hangs, however high it is. he goes behind it there, and never bumps into it */
export function under(s: Solid, x: number, y: number, z: number): Line {
  const go = standing(s, x, y, z)
  return hull([0, 1].flatMap((c) => [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([a, b]) => go([a, b, c]))).map((v) => [v[0], v[1]]))
}

/** draws a shape and gives where it stops him */
export function solid(pen: Pen, s: Solid, x: number, y: number, z: number, c: Color, more: { cap?: Color; ribs?: Color; lit?: boolean; looks?: Record<string, Look> } = {}): Line {
  const go = standing(s, x, y, z), low: Spot3[] = [], { cap, ribs, lit = false, looks } = more, flat = sidesOf(s)
  // a wedge gets rows like seats, and a box gets stripes that go up
  const sides = !ribs ? flat : s.shape === 'wedge' ? flat.flatMap((q, i) => (i === 2 ? strips(q, 11) : [q])) : s.shape === 'box' ? flat.flatMap((q, i) => (i > 1 && !q.cap ? strips({ ...q, p: [q.p[0], q.p[3], q.p[2], q.p[1]] }, 7) : [q])) : flat
  for (const { p, from, plain, cap: lid, stripe, id } of sides) {
    const q = p.map(go), m = go(from), n = q.length, out = [0, 1, 2].map((k) => q.reduce((a, v) => a + v[k], 0) / n - m[k])
    pen.face(q, stripe && ribs ? ribs : lid && cap ? cap : c, THING, out, { glow: lit, shadow: !plain && !lit, id, look: id ? looks?.[id] : undefined })
    q.forEach((v, i) => {
      const w = q[(i + 1) % n], k = (z + HEAD - v[2]) / (w[2] - v[2])
      if (v[2] < z + HEAD) low.push(v)
      if (k > 0 && k < 1) low.push([v[0] + (w[0] - v[0]) * k, v[1] + (w[1] - v[1]) * k, z + HEAD])
    })
  }
  return hull(low.map((v) => [v[0], v[1]]))
}

/** the line round some spots */
function hull(p: Line): Line {
  const q = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (all: Line) => {
    const out: Line = []
    for (const c of all) {
      while (out.length > 1 && (out[out.length - 1][0] - out[out.length - 2][0]) * (c[1] - out[out.length - 2][1]) - (out[out.length - 1][1] - out[out.length - 2][1]) * (c[0] - out[out.length - 2][0]) <= 0) out.pop()
      out.push(c)
    }
    return out.slice(0, -1)
  }
  return q.length < 3 ? q : [...half(q), ...half(q.reverse())]
}
