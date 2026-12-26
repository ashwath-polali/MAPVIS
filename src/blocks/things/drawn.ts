import type { Rgb } from '../draw/colors.ts'
import { color } from '../draw/colors.ts'
import type { Line, Pt } from '../draw/lines.ts'
import type { Pen } from '../draw/pen.ts'
import { smooth } from '../draw/pen.ts'
import { PAPER, STEP, SUN, THING, atX, atY } from '../draw/space.ts'
import type { Color, Solid, Spot3 } from '../plan.ts'
import type { Look } from './onside.ts'
import { standing } from './solids.ts'
import { HEAD } from './stand.ts'
import { Swell, ropeOf } from './swell.ts'

/** what somebody draws with the mouse: a closed line that gets blown up or cut out, or an open one as thick as a rope */
export const isDrawn = (s: Partial<Solid>) => (s.shape === 'drawn' || s.shape === 'rope') && (s.line?.length ?? 0) > 1

const known = new WeakMap<Line, { key: string; swell: Swell }>()
/** wide, high and thick, however it lies */
export const boxOf = (s: Solid) => (s.lies ? { wide: s.size[0], high: s.size[1], thick: s.size[2] } : { wide: s.size[0], high: s.size[2], thick: s.size[1] })
export function swellOf(s: Solid): Swell {
  const { wide, high, thick } = boxOf(s), key = [wide, high, s.shape === 'rope' ? thick : ''].join(), old = known.get(s.line!)
  if (old?.key === key) return old.swell
  const swell = new Swell(s.line!, wide, high, s.shape === 'rope' ? thick / 2 : undefined)
  known.set(s.line!, { key, swell })
  return swell
}

const dot = (a: Spot3, b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], RAY: Spot3 = [1 / 3, 1 / 3, 1 / 3]

/** from the two ways of the drawing and out of it to the island. u and k go from 0 to 1, v is in steps from the middle of it */
export const placeOf = (s: Solid, go: (p: Spot3) => Spot3) => (u: number, k: number, v: number): Spot3 => go(s.lies ? [u - 0.5, 0.5 - k, 0.5 + v / s.size[2]] : [u - 0.5, v / s.size[1], k])

/** draws it pixel by pixel, and gives where it stops him */
export function drawn(pen: Pen, s: Solid, x: number, y: number, z: number, c: Color, more: { cap?: Color; lit?: boolean; looks?: Record<string, Look>; air?: Line[] } = {}): Line[] {
  const go = standing(s, x, y, z), swell = swellOf(s), { wide, high, thick } = boxOf(s), half = thick / 2, flat = !!s.flat && s.shape === 'drawn'
  const at = placeOf(s, go)
  const o = at(0, 0, 0), way = (p: Spot3): Spot3 => [p[0] - o[0], p[1] - o[1], p[2] - o[2]], across = way(at(1, 0, 0)), up = way(at(0, 1, 0)), out = way(at(0, 0, 1))
  const per = [1 / dot(across, across), 1 / dot(up, up), 1], ways = [across, up, out], step = ways.map((w, i) => dot(w, RAY) * per[i]), least = [0, 0, -half], most = [1, 1, half]
  const ends = [0, 1].flatMap((u) => [0, 1].flatMap((k) => [-half, half].map((v) => at(u, k, v)))), xs = ends.map((p) => atX(p[0], p[1])), ys = ends.map((p) => atY(...p))
  const paint = color(c), edge = more.cap ? color(more.cap) : paint, tones: Rgb[] = [], from = [0, 0, 0], jump = Math.min(0.3, Math.max(0.08, half)), e = 0.3, eu = e / wide, ek = e / high
  const [[ax, ay, az], [ux, uy, uz], [ox, oy, oz]] = ways, [s0, s1, s2] = step, x0 = Math.floor(Math.min(...xs)), x1 = Math.max(...xs), y1 = Math.max(...ys)
  const { front, back } = more.looks ?? {}, dyes: Rgb[] = []
  if (pen.trace) (pen.counts({ p: [], n: [0, 0, 0], id: 'front', part: pen.piece }), pen.counts({ p: [], n: [0, 0, 0], id: 'back', part: pen.piece }))
  const base = (pen.trace?.length ?? 0) - 2
  const inside = (n: number) => {
    const f = swell.at(from[0] + n * s0, from[1] + n * s1), v = from[2] + n * s2
    return f > 0 && (flat || v * v <= half * half * f)
  }
  for (let py = Math.floor(Math.min(...ys)); py <= y1; py++)
    for (let px = x0; px <= x1; px++) {
      const a = (px + 0.5 - PAPER.cx) / STEP, b = (py + 0.5 - PAPER.cy) / STEP, p0 = b / 3 + a / 2 - o[0], p1 = b / 3 - a / 2 - o[1], p2 = (-2 * b) / 3 - o[2]
      from[0] = (p0 * ax + p1 * ay + p2 * az) * per[0]
      from[1] = (p0 * ux + p1 * uy + p2 * uz) * per[1]
      from[2] = (p0 * ox + p1 * oy + p2 * oz) * per[2]
      let n0 = -1e6, n1 = 1e6, face = false
      for (let i = 0; i < 3; i++) {
        if (Math.abs(step[i]) < 1e-9) {
          if (from[i] < least[i] || from[i] > most[i]) n1 = -1e6
          continue
        }
        const q = (least[i] - from[i]) / step[i], r = (most[i] - from[i]) / step[i], end = Math.max(q, r)
        n0 = Math.max(n0, Math.min(q, r))
        if (end < n1) (n1 = end), (face = i === 2)
      }
      if (n1 <= n0) continue
      const first = n1 - 1e-4, met = swell.entered(from, step, first, n0, jump, half, flat)
      if (!met) continue
      let [hit, hi] = met
      if (hit !== first) {
        face = false
        for (let k = 0; k < 6; k++) {
          const mid = (hit + hi) / 2
          if (inside(mid)) hit = mid
          else hi = mid
        }
      }
      // which way it looks there
      const u = from[0] + hit * s0, k = from[1] + hit * s1, v = from[2] + hit * s2, plain = face && flat
      const gu = plain ? 0 : (swell.at(u - eu, k) - swell.at(u + eu, k)) / (2 * e), gk = plain ? 0 : (swell.at(u, k - ek) - swell.at(u, k + ek)) / (2 * e), gv = flat ? (face ? Math.sign(s2) : 0) : (2 * v) / (half * half)
      const long = Math.sqrt(gu * gu + gk * gk + gv * gv) || 1, du = gu / (long * wide), dk = gk / (long * high), dv = gv / long
      const nz = Math.round((du * az + dk * uz + dv * oz) * 6), sun = Math.round(((du * ax + dk * ux + dv * ox) * SUN[0] + (du * ay + dk * uy + dv * oy) * SUN[1] + (du * az + dk * uz + dv * oz) * SUN[2]) * 8), dyed = flat && !face
      const key = 2 * (32 * (nz + 16) + sun + 16) + (dyed ? 1 : 0), tone = more.lit ? (dyed ? edge : paint) : (tones[key] ??= pen.tone(dyed ? edge : paint, nz / 6, sun / 8))
      // the picture is on the back too, and the side of a body is calm: one tone in the light and one in the shadow
      const edgy = !flat && s.shape === 'drawn' && !!(front ?? back) && Math.abs(dv) < 0.42, look = dyed || edgy ? undefined : v >= 0 ? front ?? back : back ?? front, c = look?.at(px, py, hit) ?? 0
      if (pen.trace) pen.belongs(dyed ? -1 : base + (v >= 0 ? 0 : 1))
      pen.dot(px, py, hit, c ? (dyes[(c << 12) + key] ??= more.lit ? color(look!.colors[c - 1]) : pen.tone(look!.colors[c - 1], nz / 6, sun / 8)) : tone, THING, !!more.lit, more.lit ? 1 : smooth(-0.05, 0.3, sun / 8))
      if (edgy && !c && !more.lit) pen.dot(px, py, hit, (tones[sun > 0 ? 9001 : 9000] ??= pen.tone(edge, 0.25, sun > 0 ? 0.55 : -0.25)), THING, false, sun > 0 ? 1 : 0)
    }
  if (!more.lit) shadows(pen, s, swell, at, half, flat)
  return feet(s, swell, at, half, flat, z, more.air)
}

type At = (u: number, k: number, v: number) => Spot3

/** the middle of it and some slices across, so there is a shadow from every side */
function shadows(pen: Pen, s: Solid, swell: Swell, at: At, half: number, flat: boolean) {
  for (const v of flat ? [-half, half] : [0]) for (const p of pieces(s, half)) pen.cast(p.map(([u, k]) => at(u, k, v)))
  for (let k = 0.08; k < 1; k += 0.14) for (const q of slices(swell, k, half, flat)) pen.cast(q.map(([u, v]) => at(u, k, v)))
}

/** all of it as flat shapes in the drawing: its outline, or a rope one bit after the other */
function pieces(s: Solid, half: number): Line[] {
  if (s.shape !== 'rope') return [s.line!]
  const { wide, high } = boxOf(s), p = ropeOf(s.line!, wide, high, half)
  return p.slice(1).map((b, i) => {
    const a = p[i], long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = (-(b[1] - a[1]) / long) * half, y = ((b[0] - a[0]) / long) * half
    return [[a[0] + x, a[1] + y], [b[0] + x, b[1] + y], [b[0] - x, b[1] - y], [a[0] - x, a[1] - y]].map(([u, k]): Pt => [u / wide, k / high])
  })
}

/** what it looks like cut through at one height, as spots across and out of the drawing */
function slices(swell: Swell, k: number, half: number, flat: boolean): Line[] {
  return swell.runs(k).map(([a, b]) => {
    const n = flat ? 1 : 6, us = Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n), v = (u: number) => (flat ? half : half * Math.sqrt(Math.max(0, swell.at(Math.min(b - 0.01, Math.max(a + 0.01, u)), k))))
    return [...us.map((u): [number, number] => [u, v(u)]), ...us.reverse().map((u): [number, number] => [u, -v(u)])]
  })
}

/** where it stands. a gate has two feet, so somebody can walk through it. air gets the ground under what's over his head */
function feet(s: Solid, swell: Swell, at: At, half: number, flat: boolean, z: number, air?: Line[]): Line[] {
  if (s.lies) return at(0, 0, -half)[2] < z + HEAD ? pieces(s, half).filter((p) => p.length > 2).map((p) => p.map(([u, k]): Pt => [at(u, k, 0)[0], at(u, k, 0)[1]])) : []
  const out: Line[] = []
  for (let k = 0.5 / 24; k < 1; k += 1 / 24)
    for (const q of slices(swell, k, half, flat)) {
      const p = q.map(([u, v]) => at(u, k, v))
      ;(p.some((v) => v[2] < z + HEAD) ? out : air)?.push(p.map(([x, y]) => [x, y]))
    }
  return out
}

/** is a spot in it or very close to it. a, b and c are the shape's own */
export function spotIn(s: Solid, a: number, b: number, c: number, close: number) {
  const { thick } = boxOf(s), [u, k, v] = s.lies ? [a + 0.5, 0.5 - b, (c - 0.5) * thick] : [a + 0.5, c, b * thick], f = swellOf(s).at(u, k)
  return f > 0 && Math.abs(v) <= (s.flat ? thick / 2 : (thick / 2) * Math.sqrt(f)) + close
}
