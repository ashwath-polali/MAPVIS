import type { Pt } from './draw/lines.ts'
import { outlineOf } from './draw/ground.ts'
import { STEP, atX, atY, under } from './draw/space.ts'
import type { Handle } from './handles.ts'
import { scaled, spun } from './pencil/shapes.ts'
import type { Block, Solid, Spot3 } from './plan.ts'
import { isFloor } from './plan.ts'
import { standing } from './things/solids.ts'

const tidy = (v: number) => Math.round(v * 100) / 100 + 0, on = (p: Spot3) => ({ x: atX(p[0], p[1]), y: atY(p[0], p[1], p[2]) })
const single = (b: Block): Solid | null => (b.kind === 'model' && b.parts?.length === 1 && b.parts[0].shape ? (b.parts[0] as Solid) : null)

/** how big a thing out of many shapes is: how far it reaches to the side, and up */
function reach(b: Block): [number, number] {
  let r = 1, h = 1
  for (const p of b.parts ?? []) {
    const at = p.at ?? [0, 0, 0], size = p.size ?? [2, 2, 2], q = p.box ?? (p.cylinder && [0, 0, 0, p.cylinder[4], p.cylinder[4], p.cylinder[3]]) ?? (p.dome && [0, 0, 0, p.dome[3], p.dome[3], p.dome[2] + p.dome[3]])
    r = Math.max(r, q ? Math.max(Math.abs(q[3]), Math.abs(q[4])) : Math.hypot(at[0], at[1]) + Math.max(size[0], size[1]) / 2)
    h = Math.max(h, q ? q[5] : at[2] + size[2])
  }
  return [r, h]
}

/** where a turn knob is on the ground round a thing */
const knob = (b: Block, z: number, r: number, turn: number): Spot3 => [b.at![0] + r * Math.cos(((turn + 45) * Math.PI) / 180), b.at![1] + r * Math.sin(((turn + 45) * Math.PI) / 180), z]
const leaned = (s: Solid, b: Block, z: number, tilt: number): Spot3 => {
  const go = standing({ ...s, tilt }, ...b.at!, z), long = Math.max(...s.size)
  return go([0.35, 0, 1 + 1.6 / long])
}

/** what can be pulled on shapes and on drawn land */
export function gripsOf(b: Block, z: number): Handle[] {
  const out: Handle[] = [], add = (id: string, look: Handle['look'], p: Spot3) => out.push({ id, look, ...on(p) }), s = single(b)
  if (isFloor(b) && (b.shape || b.along)) {
    const front = outlineOf(b, true).reduce((m, p) => (p[0] + p[1] > m[0] + m[1] ? p : m))
    add('tall', 'tall', [...front, b.h ?? 0])
  } else if (s?.painted && b.at) add('glift', 'lift', [b.at[0], b.at[1], z - 0.9])
  else if (s && b.at) {
    const go = standing(s, ...b.at, z), top = s.top ?? (s.shape === 'cone' ? 0 : 1)
    add('gx', 'side', go([0.5, 0, 0.5]))
    add('gy', 'side', go([0, 0.5, 0.5]))
    add('gz', 'tall', go([0, 0, 1]))
    if (['tube', 'cone', 'box'].includes(s.shape)) add('gt', 'wide', go([top / 2, 0, 1]))
    add('gturn', 'turn', knob(b, z, Math.max(s.size[0], s.size[1]) * 0.6 + 1.2, s.turn ?? 0))
    add('gtilt', 'tilt', leaned(s, b, z, s.tilt ?? 0))
    add('glift', 'lift', [b.at[0], b.at[1], z - 0.9])
  } else if (b.kind === 'model' && b.at) {
    const [r, h] = reach(b)
    add('gsize', 'side', [b.at[0] + r, b.at[1], z + h * 0.5])
    if (b.parts!.every((p) => p.shape)) add('gturn', 'turn', knob(b, z, r + 1.2, b.parts![0].turn ?? 0))
    add('glift', 'lift', [b.at[0], b.at[1], z - 0.9])
  }
  return out
}

/** how far along a direction the mouse is, seen from a spot */
function along(from: Spot3, way: Spot3, px: number, py: number) {
  const a = on(from), sx = (way[0] - way[1]) * STEP, sy = ((way[0] + way[1]) / 2 - way[2]) * STEP
  return ((px - a.x) * sx + (py - a.y) * sy) / Math.max(1e-6, sx * sx + sy * sy)
}

/** the angle that brings a knob closest to the mouse */
function best(of: (a: number) => Spot3, px: number, py: number, step: number) {
  let angle = 0, far = Infinity
  for (let a = -180; a < 180; a += step) {
    const p = on(of(a)), d = Math.hypot(p.x - px, p.y - py)
    if (d < far) [angle, far] = [a, d]
  }
  return angle
}

/** a block after one of its grips was pulled to a pixel. z is how high it stood when that began */
export function gripped(b: Block, id: string, px: number, py: number, z: number, free = false): Block {
  const s = single(b), step = free ? 0.05 : 0.25, snap = (v: number, least = 0.25) => Math.max(least, tidy(Math.round(v / step) * step)), angle = free ? 3 : 15
  if (id === 'glift') {
    const up = snap(z - 0.9 + (atY(...b.at!, z - 0.9) - py) / STEP + 0.9, 0)
    return b.z !== undefined ? { ...b, z: up } : { ...b, on: tidy((b.on ?? 0) + up - z) || undefined }
  }
  if (!s) {
    const [r] = reach(b)
    if (id === 'gturn') return { ...b, parts: spun(b.parts!, best((a) => knob(b, z, r + 1.2, a), px, py, angle) - (b.parts![0].turn ?? 0)) }
    const x = under(px, py, z + reach(b)[1] * 0.5)[0]
    return { ...b, parts: scaled(b.parts!, Math.max(0.2, Math.round(((x - b.at![0]) / r) * 20) / 20)) }
  }
  const put = (more: Partial<Solid>, by: Spot3 = [0, 0, 0]): Block => {
    const at: Pt = [tidy(b.at![0] + by[0]), tidy(b.at![1] + by[1])]
    return { ...b, at, ...(Math.abs(by[2]) > 0.01 ? (b.z !== undefined ? { z: tidy(b.z + by[2]) } : { on: tidy((b.on ?? 0) + by[2]) }) : {}), parts: [{ ...s, ...more }] }
  }
  if (id === 'gturn') return put({ turn: best((a) => knob(b, z, Math.max(s.size[0], s.size[1]) * 0.6 + 1.2, a), px, py, angle) || undefined })
  if (id === 'gtilt') return put({ tilt: best((a) => leaned(s, b, z, a), px, py, angle) || undefined })
  const go = standing(s, ...b.at!, z), mid = go([0, 0, 0.5]), way = (p: Spot3): Spot3 => {
    const q = go(p), v = [q[0] - mid[0], q[1] - mid[1], q[2] - mid[2]], long = Math.hypot(...v) || 1
    return [v[0] / long, v[1] / long, v[2] / long]
  }
  const [w, d, h] = s.size
  if (id === 'gt') return put({ top: Math.max(0, tidy(Math.round(((2 * along(go([0, 0, 1]), way([0.5, 0, 0.5]), px, py)) / w) * 10) / 10)) })
  const k = id === 'gx' ? 0 : id === 'gy' ? 1 : 2, u = way(k === 0 ? [0.5, 0, 0.5] : k === 1 ? [0, 0.5, 0.5] : [0, 0, 1]), old = [w, d, h][k], now = snap(along(mid, u, px, py) + old / 2), by = (now - old) / 2
  const size: Spot3 = [w, d, h]
  size[k] = now
  // the other side stays where it is
  return put({ size }, k === 2 ? [0, 0, 0] : [u[0] * by, u[1] * by, s.tilt ? 0 : u[2] * by])
}
