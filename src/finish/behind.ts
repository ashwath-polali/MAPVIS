import { biggestOutline } from '../blocks/draw/outline.ts'
import { fewer, type Shape } from './brush.ts'
import type { AliveJson } from './engine/play.js'

// what Thor walks behind, when somebody brushed over it himself. in the plan it's fix.hide, the way the engine has it: an outline, and the row it stands on.
// the game reads it out of occluders.png and the rows in map.json. fix.front is where nothing ever covers him, and only this page knows that one

type P2 = [number, number]
/** its foot, from its left side to its right side */
export type Foot = [P2, P2]
export type Hide = Shape & { name?: string; row?: number | P2[]; pulled?: true } & Record<string, unknown>
export type Brushed = { hide?: Hide[]; front?: Shape[] }
/** one thing somebody brushed. pulled says that he put its foot there himself */
export interface Behind { name: string; on: Uint8Array; foot: Foot; pulled?: true }

const OWN = /^by hand \d+$/
/** a plane is one byte for every pixel, and 0 is nothing */
const MOST = 255
/** how far apart two rows of the same wall are at the most. the game has the same number */
const NEXT = 6

/** the box round it, right and low are still in it */
export function boxOf(on: Uint8Array, w: number): [number, number, number, number] | null {
  let x0 = w, y0 = -1, x1 = -1, y1 = -1
  for (let p = 0; p < on.length; p++) if (on[p]) { const x = p % w; y1 = (p - x) / w; if (y0 < 0) y0 = y1; if (x < x0) x0 = x; if (x > x1) x1 = x }
  return x1 < 0 ? null : [x0, y0, x1, y1]
}

/** outlines and boxes as pixels. an outline goes through the middle of its outer pixels, so they belong to it */
export function pixelsOf(shapes: Shape[], w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h), set = (x: number, y: number) => { if (x >= 0 && y >= 0 && x < w && y < h) out[y * w + x] = 1 }
  for (const { box, poly } of shapes) {
    if (box) for (let y = box[1]; y <= box[3]; y++) for (let x = box[0]; x <= box[2]; x++) set(x, y)
    if (!poly?.length) continue
    const ys = poly.map((p) => p[1])
    for (let y = Math.max(0, Math.ceil(Math.min(...ys))); y <= Math.min(h - 1, Math.max(...ys)); y++) {
      const at: number[] = []
      poly.forEach(([ax, ay], i) => { const [bx, by] = poly[(i + 1) % poly.length]; if (ay > y !== by > y) at.push(ax + ((y - ay) * (bx - ax)) / (by - ay)) })
      at.sort((a, b) => a - b)
      for (let i = 1; i < at.length; i += 2) for (let x = Math.ceil(at[i - 1]); x <= at[i]; x++) set(x, y)
    }
    poly.forEach(([ax, ay], i) => {
      const [bx, by] = poly[(i + 1) % poly.length], n = Math.max(Math.abs(bx - ax), Math.abs(by - ay), 1)
      for (let k = 0; k <= n; k++) set(Math.round(ax + ((bx - ax) * k) / n), Math.round(ay + ((by - ay) * k) / n))
    })
  }
  return out
}

/** everything that hangs together, each as one outline */
function outlines(on: Uint8Array, w: number, h: number): P2[][] {
  const seen = new Uint8Array(on.length), out: P2[][] = []
  for (let s = 0; s < on.length; s++) {
    if (!on[s] || seen[s]) continue
    const all = [s], one = new Uint8Array(on.length)
    seen[s] = 1
    for (let i = 0; i < all.length; i++) {
      const p = all[i], x = p % w
      one[p] = 1
      for (const q of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < on.length && on[q] && !seen[q]) { seen[q] = 1; all.push(q) }
    }
    if (all.length > 5) out.push(fewer(biggestOutline(one, w, h) as P2[], 0))
  }
  return out
}

/** the ones somebody brushed, out of the plan. the ones that came with an island from a script are python's */
export function brushed(fix: Brushed | undefined, w: number, h: number): Behind[] {
  const by = new Map<string, Hide[]>()
  for (const q of fix?.hide ?? []) if (OWN.test(q.name ?? '')) by.set(q.name!, [...(by.get(q.name!) ?? []), q])
  return [...by].flatMap(([name, all]) => {
    const on = pixelsOf(all, w, h), box = boxOf(on, w), { row = 0, pulled } = all[0]
    if (!box) return []
    const [a, b] = typeof row === 'number' ? [[box[0], row], [box[2], row]] : [row[0], row[row.length - 1]]
    return [{ name, on, foot: [a, b] as Foot, ...(pulled && { pulled }) }]
  })
}
/** and back. what isn't his stays the way it is */
export function hidesOf(was: Hide[] | undefined, all: Behind[], w: number, h: number): Hide[] {
  return [...(was ?? []).filter((q) => !OWN.test(q.name ?? '')), ...all.flatMap(({ name, on, foot: [a, b], pulled }) => outlines(on, w, h).map((poly): Hide => ({ name, poly, row: a[1] === b[1] ? a[1] : [a, b], ...(pulled && { pulled }) })))]
}
/** the plan for python. it only gets what it made itself, and the page lays his own over that */
export function forPython<T extends Record<string, unknown>>(fix: T): T {
  const { front: _, hide, ...rest } = fix as T & Brushed, all = hide?.filter((q) => !OWN.test(q.name ?? ''))
  return { ...rest, ...(all?.length && { hide: all }) } as unknown as T
}
export function nameFor(all: Behind[]): string {
  let n = 1
  while (all.some((q) => q.name === `by hand ${n}`)) n++
  return `by hand ${n}`
}

/** how far down it stands in this column */
const rowAt = ([a, b]: Foot, x: number) => (b[0] === a[0] ? a[1] : a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, (x - a[0]) / (b[0] - a[0]))))

/** python's plane and its rows, and what he brushed has the last word. python's own numbers stay what they are, because whatever sways knows them */
export function laidOver(plane: Uint8Array, rows: number[], all: Behind[], front: Uint8Array | null, w: number): [Uint8Array, number[]] {
  const off = front?.some(Boolean)
  if (!all.length && !off) return [plane, rows]
  const out = plane.slice(), feet = [...rows], flat = ({ foot: [a, b] }: Behind) => Math.abs(a[1] - b[1]) < 3
  const things = all.map((q) => ({ q, box: boxOf(q.on, w) })).filter((t) => t.box).sort((a, b) => rowAt(a.q.foot, (a.box![0] + a.box![2]) / 2) - rowAt(b.q.foot, (b.box![0] + b.box![2]) / 2))
  // something that stands there at an angle is cut into upright strips, like python does it
  let wide = 5
  while (wide < w && things.reduce((n, { q, box }) => n + (flat(q) ? 1 : Math.ceil((box![2] - box![0] + 1) / wide)), 0) > MOST - rows.length) wide++
  const number = (row: number) => {
    if (feet.length < MOST) return feet.push(row)
    return feet.reduce((best, v, i) => (Math.abs(v - row) < Math.abs(feet[best] - row) ? i : best), 0) + 1
  }
  for (const { q, box } of things) {
    const [x0, y0, x1, y1] = box!, step = flat(q) ? w : wide
    for (let x = x0; x <= x1; x += step) {
      const end = Math.min(x1, x + step - 1), id = number(Math.round(rowAt(q.foot, (x + end) / 2)) + 1)
      for (let y = y0; y <= y1; y++) for (let k = x; k <= end; k++) if (q.on[y * w + k]) out[y * w + k] = id
    }
  }
  if (off) for (let p = 0; p < out.length; p++) if (front![p]) out[p] = 0
  return [out, feet]
}
/** and without his. python's are the first ones */
export function takenOff(plane: Uint8Array, rows: number[], first: number): [Uint8Array, number[]] {
  return rows.length <= first ? [plane, rows] : [plane.map((v) => (v > first ? 0 : v)), rows.slice(0, first)]
}

/** which numbers are the same wall: next to each other, one after the other, and almost on the same row */
function walls(plane: Uint8Array, rows: number[], w: number): Uint8Array {
  const of = Uint8Array.from({ length: 256 }, (_, i) => i)
  for (let p = 0; p < plane.length - 1; p++) {
    const a = plane[p], b = plane[p + 1]
    if (!a || !b || Math.abs(a - b) !== 1 || of[a] === of[b] || p % w === w - 1 || Math.abs(rows[a - 1] - rows[b - 1]) > NEXT) continue
    const from = Math.max(of[a], of[b]), to = Math.min(of[a], of[b])
    for (let i = 0; i < 256; i++) if (of[i] === from) of[i] = to
  }
  return of
}
/** the line that goes best through some points, and how far they are away from it */
function through(pts: P2[]): { at(x: number): number; lean: number; off: number } {
  const n = pts.length, mx = pts.reduce((s, p) => s + p[0], 0) / n, my = pts.reduce((s, p) => s + p[1], 0) / n
  const wide = pts.reduce((s, p) => s + (p[0] - mx) ** 2, 0), lean = wide ? pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / wide : 0, at = (x: number) => my + lean * (x - mx)
  return { at, lean, off: pts.reduce((s, p) => s + Math.abs(p[1] - at(p[0])), 0) / n }
}

/** where something stands that somebody brushed over. most of the time that's its lowest pixel. a roof or a treetop stands where the rest of it does, when that's known already, and a long table goes along its lower edge */
export function footOf(on: Uint8Array, plane: Uint8Array, rows: number[], w: number): Foot {
  const [x0, y0, x1, y1] = boxOf(on, w)!, under: P2[] = [], hits = new Map<number, P2[]>(), wall = walls(plane, rows, w), flat = (y: number): Foot => [[x0, Math.round(y)], [x1, Math.round(y)]]
  const ends = (at: (x: number) => number): Foot => (Math.abs(at(x0) - at(x1)) < 3 ? flat((at(x0) + at(x1)) / 2) : [[x0, Math.round(at(x0))], [x1, Math.round(at(x1))]])
  for (let x = x0; x <= x1; x++) {
    let y = y1
    while (y >= y0 && !on[y * w + x]) y--
    if (y < y0) continue
    under.push([x, y])
    // what goes on right under it
    for (let k = 0; k < 4; k++) { const id = plane[(y + k) * w + x]; if (id) { hits.set(wall[id], [...(hits.get(wall[id]) ?? []), [x, rows[id - 1] - 1]]); break } }
  }
  const same = [...hits.values()].sort((a, b) => b.length - a.length)[0]
  if (same && same.length >= under.length * 0.4) {
    const l = through(same), lean = Math.max(-1, Math.min(1, l.lean)), mid = same.reduce((s, p) => s + p[0], 0) / same.length, at = (x: number) => l.at(mid) + (same.length > 9 ? lean * (x - mid) : 0)
    if (at((x0 + x1) / 2) >= y1 - (Math.abs(lean) * (x1 - x0)) / 2 - 4) return ends(at)
  }
  // both ends of a brush are round, so they don't say anything about how it lies there
  const cut = Math.floor(under.length * 0.12), inner = under.slice(cut, under.length - cut)
  if (inner.length > 16) { const l = through(inner); if (l.off < 2.5 && Math.abs(l.lean) > 0.25 && Math.abs(l.lean) < 1) return ends(l.at) }
  return flat(y1)
}

/** a treetop that sways is a picture of its own. it goes behind or in front of him right away as a whole, until python has cut it along the brush */
export function swaying(full: AliveJson, plane: Uint8Array, rows: number[], first: number, front: Uint8Array, w: number): AliveJson {
  const { cells } = full
  const one = <T extends { cells: number[]; z?: number; plate?: number }>(part: T): T => {
    const k = part.cells.find((n) => n >= 0)
    if (k === undefined) return part
    const [cw, ch, x, y] = cells.slice(k * 6 + 2, k * 6 + 6), many = new Map<number, number>()
    let off = 0
    for (let b = Math.max(0, y); b < Math.min(plane.length / w, y + ch); b++) for (let a = Math.max(0, x); a < Math.min(w, x + cw); a++) { const p = b * w + a, id = plane[p]; if (front[p]) off++; else if (id > first) many.set(id, (many.get(id) ?? 0) + 1) }
    // a crown is round, and its picture isn't
    const all = cw * ch * 0.78, on = [...many.values()].reduce((a, b) => a + b, 0)
    if (off > all * 0.45) { const { z: _z, plate: _p, ...rest } = part; return rest as T }
    if (on < all * 0.45) return part
    const [plate] = [...many].sort((a, b) => b[1] - a[1])[0]
    return { ...part, z: rows[plate - 1], plate }
  }
  return { ...full, sways: full.sways.map((s) => ({ ...s, parts: s.parts.map(one) })), flows: full.flows.map((f) => (f.flag ? { ...f, parts: f.parts.map(one) } : f)) }
}
