import type { Color } from '../plan.ts'
import type { Shades } from '../draw/colors.ts'
import { GLOW, Wrong, shades } from '../draw/colors.ts'
import type { Rgb } from '../draw/colors.ts'
import type { Line } from '../draw/lines.ts'
import { oval } from '../draw/lines.ts'
import { THING } from '../draw/space.ts'
import { bulb } from './lights.ts'
import type { Draw, Stand } from './stand.ts'
import { hold, holdBox } from './stand.ts'

interface Pane { c?: Rgb; frame?: Rgb | null; door?: boolean; arch?: boolean }

/** a lit window or door on a wall. face is x or y, `at` where that wall is, u its middle along it */
export function pane(t: Stand, face: string, at: number, u: number, z: number, w: number, h: number, o: Pane = {}) {
  const spot = (a: number, k: number) => (face === 'x' ? [at + 0.03, u + a, z + k] : [u + a, at + 0.03, z + k])
  const out = face === 'x' ? [1, 0, 0] : [0, 1, 0], frame = o.frame === undefined ? ([84, 58, 70] as Rgb) : o.frame
  if (frame) {
    const e = 0.16, low = o.door ? 0 : -e
    t.pen.face([spot(-w / 2 - e, low), spot(w / 2 + e, low), spot(w / 2 + e, h + e), spot(-w / 2 - e, h + e)], frame, THING, out, { glow: true, shadow: false })
  }
  const k = h * (o.arch ? 0.72 : 1)
  t.pen.face([spot(-w / 2, 0), spot(w / 2, 0), spot(w / 2, k), ...(o.arch ? [spot(0, h)] : []), spot(-w / 2, k)], o.c ?? GLOW, THING, out, { glow: true, shadow: false, lift: 0.05 })
}

/** how far a roof hangs over the wall, how much lower it is out there, and how far a wall stays under it */
const OVER = 0.55, LOW: Record<string, number> = { gable: 0.35, hip: 0.2 }, ROOM = 0.2

/** how high something may go under a slope before it would come through the tiles. `out` is how far it stands outside of the wall */
function ceiling(roof: string, ridge: string | undefined, top: number, a: number, d: number, rise: number, out = 0) {
  const low = LOW[roof], at = (half: number) => top - low + ((rise + low) * (OVER - out)) / (half + OVER) - ROOM
  if (low === undefined) return top
  return Math.min(top, ...(roof === 'hip' ? [at(a / 2), at(d / 2)] : [at((ridge === 'x' ? d : a) / 2)]))
}

/** only the roof */
function cover(t: Stand, top: number, a: number, d: number, roof: string, wall: Shades, tiles: Shades, rise: number, ribs?: Color) {
  const { pen, x, y } = t, x0 = x - a / 2, y0 = y - d / 2, x1 = x + a / 2, y1 = y + d / 2, o = OVER
  if (roof === 'flat') {
    for (const q of [[x0 - 0.2, y0 - 0.2, x1 + 0.2, y0 + 0.3], [x0 - 0.2, y0 - 0.2, x0 + 0.3, y1 + 0.2], [x1 - 0.3, y0 - 0.2, x1 + 0.2, y1 + 0.2], [x0 - 0.2, y1 - 0.3, x1 + 0.2, y1 + 0.2]])
      pen.box(q[0], q[1], top, q[2], q[3], top + 0.6, wall)
  } else if (roof === 'hip') {
    const c = [[x0 - o, y0 - o], [x1 + o, y0 - o], [x1 + o, y1 + o], [x0 - o, y1 + o]].map((p) => [...p, top - LOW.hip])
    const out = [[0, -1, 0.8], [1, 0, 0.8], [0, 1, 0.8], [-1, 0, 0.8]]
    c.forEach((p, i) => pen.face([p, c[(i + 1) % 4], [x, y, top + rise]], tiles, THING, out[i]))
  } else if (roof === 'dome' || roof === 'cone') {
    const r = Math.min(a, d) / 2 + o * 0.4
    if (roof === 'dome') pen.dome(x, y, top, r, r * 1.1, tiles, ribs)
    else pen.drum(x, y, top - 0.1, top + rise * 1.6, r, tiles, 0, 20)
  } else if (roof === 'gable') {
    const low = top - LOW.gable, up = top + rise, wide = ceiling(roof, t.b.ridge, top, a, d, rise), tip = up - ROOM
    if ((t.b.ridge ?? 'y') === 'y') {
      const r0 = [x, y0 - o, up], r1 = [x, y1 + o, up]
      pen.face([[x0, y1, wide], [x1, y1, wide], [x, y1, tip]], wall, THING, [0, 1, 0])
      pen.face([[x1 + o, y0 - o, low], [x1 + o, y1 + o, low], r1, r0], tiles, THING, [rise, 0, a / 2])
      pen.face([[x0 - o, y0 - o, low], [x0 - o, y1 + o, low], r1, r0], tiles, THING, [-rise, 0, a / 2])
    } else {
      const r0 = [x0 - o, y, up], r1 = [x1 + o, y, up]
      pen.face([[x1, y0, wide], [x1, y1, wide], [x1, y, tip]], wall, THING, [1, 0, 0])
      pen.face([[x0 - o, y0 - o, low], [x1 + o, y0 - o, low], r1, r0], tiles, THING, [0, -rise, d / 2])
      pen.face([[x0 - o, y1 + o, low], [x1 + o, y1 + o, low], r1, r0], tiles, THING, [0, rise, d / 2])
    }
  } else if (roof !== 'none') throw new Wrong(`${t.b.name}: a roof is gable, hip, flat, dome, cone or none`)
}

export const house: Draw = (t) => {
  const { pen, b, x, y, z } = t, [a, d] = b.size ?? [6, 5], h = b.h ?? 4, roof = b.roof ?? 'gable'
  const wall = shades(b.color ?? 'cream'), tiles = shades(b.tiles ?? 'roof'), rise = b.rise ?? Math.min(a, d) * 0.42
  const x0 = x - a / 2, y0 = y - d / 2, x1 = x + a / 2, y1 = y + d / 2, top = z + h, door = b.door === undefined ? 'x' : b.door
  pen.box(x0, y0, z - 0.3, x1, y1, ceiling(roof, b.ridge, top, a, d, rise), wall, roof === 'flat' ? tiles : wall)
  holdBox(t, x0, y0, x1, y1)
  cover(t, top, a, d, roof, wall, tiles, rise, b.ribs)
  if (b.windows ?? true)
    for (const [face, long, at, mid] of [['x', d, x1, y], ['y', a, y1, x]] as const) {
      const n = Math.max(1, Math.floor(long / 2.6))
      for (let f = 0; f < Math.max(1, Math.floor(h / 3.6)); f++)
        for (let i = 0; i < n; i++) {
          const u = mid + ((i - (n - 1) / 2) * long) / n
          if (!(door === face && f === 0 && Math.abs(u - mid) < 1.6)) pane(t, face, at, u, z + 1.5 + f * 3.2, 0.9, 1.3)
        }
    }
  if (door) {
    const wide = b.gate ?? 1.5
    pane(t, door, door === 'x' ? x1 : y1, door === 'x' ? y : x, z, wide, Math.min(h - 0.4, wide < 3 ? 2.7 : h * 0.7), { door: true, arch: !!b.arch })
  }
  if (b.chimney) {
    const cx = x - a * 0.28, cy = y - d * 0.2
    pen.box(cx - 0.4, cy - 0.4, top, cx + 0.4, cy + 0.4, top + rise + 1.1, 'brick')
  }
}

export const tower: Draw = (t) => {
  const b = t.b, [a, d] = b.size ?? [2.8, 2.8], h = b.h ?? 12
  house({ ...t, b: { windows: false, door: null, ...b, size: [a, d], h, roof: b.roof ?? 'hip' } })
  pane(t, 'x', t.x + a / 2, t.y, t.z + h - 2.7, 0.9, 1.9)
  pane(t, 'y', t.y + d / 2, t.x, t.z + h - 2.7, 0.9, 1.9)
}

/** a roof on posts. he walks in under it */
export const roof: Draw = (t) => {
  const { pen, b, x, y, z } = t, r = typeof b.round === 'number' ? b.round : 0, h = b.h ?? 6.5
  const [a, d] = r ? [r * 2, r * 2] : b.size ?? [6, 5], kind = b.roof ?? (r ? 'dome' : 'hip')
  const tiles = shades(b.tiles ?? 'roof'), edge = b.color ?? 'wood', n = b.posts ?? (r ? 8 : 4), post = (typeof b.post === 'string' ? b.post : 'dark') as string
  const u = a / 2 - 0.3, v = d / 2 - 0.3
  const spots: Line = r
    ? Array.from({ length: n }, (_, i) => {
        const k = ((i + 0.5) * 2 * Math.PI) / n
        return [x + (r - 0.3) * Math.cos(k), y + (r - 0.3) * Math.sin(k)]
      })
    : ([[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 1], [0, -1], [1, 0], [-1, 0]] as Line).slice(0, n).map(([i, j]) => [x + i * u, y + j * v])
  const top = z + h, rise = b.rise ?? Math.min(a, d) * 0.42, under = (out: number) => (r ? top : ceiling(kind, b.ridge, top, a, d, rise, out))
  for (const p of spots) {
    t.solid.push(oval(p[0], p[1], 0.25, 0.25, 8))
    pen.wire([...p, z], [...p, under(-0.3)], 2.2, post)
  }
  if (r) {
    pen.drum(x, y, z + h - 0.3, z + h + 0.2, r + 0.6, edge, r + 0.6, 32)
    if (kind === 'dome') pen.dome(x, y, z + h + 0.2, r + 0.4, b.rise ?? r * 1.1, tiles, b.ribs)
    else pen.drum(x, y, z + h + 0.2, z + h + (b.rise ?? r), r + 0.4, tiles, kind === 'cone' ? 0 : r + 0.4, 28)
    t.over.push(oval(x, y, r + 0.6, r + 0.6, 32))
  } else {
    if (under(0.2) > top - 0.3) pen.box(x - a / 2 - 0.2, y - d / 2 - 0.2, top - 0.3, x + a / 2 + 0.2, y + d / 2 + 0.2, under(0.2), edge)
    cover(t, top, a, d, kind, shades(edge), tiles, rise, b.ribs)
    const p = a / 2 + 0.5, q = d / 2 + 0.5
    t.over.push([[x - p, y - q], [x + p, y - q], [x + p, y + q], [x - p, y + q]])
  }
  const k = b.lamps ?? 0
  for (let i = 0; i < k; i++) {
    const w = ((i + 0.5) / k) * 1.5 * Math.PI - Math.PI / 2
    const at = r ? [x + (r + 0.6) * Math.cos(w), y + (r + 0.6) * Math.sin(w)] : i % 2 ? [x + a / 2 + 0.3, y + d * ((i + 1) / k - 0.5)] : [x + a * ((i + 1) / k - 0.5), y + d / 2 + 0.3]
    bulb(t, at[0], at[1], z + h - 1)
  }
}

export { hold }
