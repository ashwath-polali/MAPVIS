import type { Art } from '../art.ts'
import type { Traced } from '../draw/pen.ts'
import type { Part, Solid, Spot3 } from '../plan.ts'
import { boxOf, isDrawn, placeOf } from './drawn.ts'
import type { Look, OnPlane, Plane, Side } from './onside.ts'
import { flatSide, lookOf, mantle, planeOf, seen, sheetOf } from './onside.ts'
import { cornersOf, flatsOf, standing } from './solids.ts'

const UP: Spot3 = [0, 0, 1], NORTH: Spot3 = [0, -1, 0]
const isSolid = (p: Part): p is Part & Solid => !!p.shape && !!p.at && !!p.size

/** one side of a shape that stands at a spot, by its name. `art` is what's on it already */
export function sideOf(p: Part, id: string, part: number, x: number, y: number, z: number, art?: Art): Side | null {
  if (!isSolid(p)) return null
  const go = standing(p, x, y, z), o = go([0, 0, 0]), way = (q: Spot3) => go(q).map((v, i) => v - o[i]) as Spot3
  if (isDrawn(p)) return id === 'front' || id === 'back' ? sheetOf(id, part, placeOf(p, go), boxOf(p).wide, boxOf(p).high) : null
  if (id === 'front') {
    const shape = { s: p as Solid, part, foot: [x, y, z] as Spot3, standing, all: [] as Spot3[] }
    return p.shape === 'tube' || p.shape === 'cone' ? mantle(shape, art) : p.shape === 'box' || p.shape === 'wedge' ? null : seen({ ...shape, all: cornersOf(p) }, art)
  }
  const flat = flatsOf(p).find((q) => q.id === id)
  if (!flat) return null
  const corners = flat.p.map(go), mid = go(flat.from), n = corners.length, out = [0, 1, 2].map((k) => corners.reduce((sum, q) => sum + q[k], 0) / n - mid[k]) as Spot3
  return flatSide(id, part, planeOf(corners, outOf(corners, out), way(id === 'top' && p.shape !== 'wedge' ? NORTH : UP)))
}

/** straight out of some corners, on the side of `out` */
function outOf(p: Spot3[], out: Spot3): Spot3 {
  const n: Spot3 = [0, 0, 0]
  p.forEach((a, i) => { const b = p[(i + 1) % p.length]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]) })
  return n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0 ? [-n[0], -n[1], -n[2]] : n
}

/** everything that's drawn on a shape, ready for the pen */
export function looksOf(p: Part, x: number, y: number, z: number): Record<string, Look> | undefined {
  if (!p.art || !isSolid(p)) return undefined
  const out: Record<string, Look> = {}
  for (const [id, art] of Object.entries(p.art)) {
    const side = sideOf(p, id, 0, x, y, z, art)
    if (side) out[id] = lookOf(side, art)
  }
  return out
}

/** what a face of a house or a sign is called: the way it looks in eighths of a circle, and if it's a wall, a slope or on top. it stays the same when the house gets bigger */
export function kindOf([x, y, z]: readonly number[]): string {
  const way = ((Math.round((Math.atan2(y, x) * 4) / Math.PI) % 8) + 8) % 8
  return z > 0.92 ? 'top' : `${z > 0.2 ? 'slope' : 'wall'}${way}`
}

/** the biggest flat side of every kind that a thing without shapes of its own has. nobody can draw on something tiny */
export function planesOf(trace: Traced[]): Map<string, Plane> {
  const all = new Map<string, { size: number; p: Spot3[]; n: Spot3 }>(), out = new Map<string, Plane>()
  for (const { p, n, id } of trace) {
    if (id || !p.length || n[0] + n[1] + n[2] <= 0.02) continue
    const d = p[0][0] * n[0] + p[0][1] * n[1] + p[0][2] * n[2], key = `${kindOf(n)} ${n.map((v) => Math.round(v * 20)).join()} ${Math.round(d * 12)}`, q = all.get(key) ?? { size: 0, p: [], n }
    q.size += areaOf(p as Spot3[])
    q.p.push(...(p as Spot3[]))
    all.set(key, q)
  }
  const most = new Map<string, number>()
  for (const [key, { size, p, n }] of all) {
    const kind = key.split(' ')[0]
    if (size < 0.4 || size <= (most.get(kind) ?? 0)) continue
    most.set(kind, size)
    out.set(kind, planeOf(p, n, kind === 'top' ? NORTH : UP))
  }
  return out
}
function areaOf(p: Spot3[]) {
  const n = [0, 0, 0]
  p.forEach((a, i) => { const b = p[(i + 1) % p.length]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]) })
  return Math.hypot(...n) / 2
}

/** drawings on the walls of a house or on a sign */
export function onPlanes(art: Record<string, Art>, planes: Map<string, Plane>): OnPlane[] {
  return Object.entries(art).flatMap(([id, a]) => { const plane = planes.get(id); return plane ? [{ plane, look: lookOf(flatSide(id, -1, plane), a) }] : [] })
}
