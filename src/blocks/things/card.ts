import { cellsOf, type Art } from '../art.ts'
import { color } from '../draw/colors.ts'
import type { Line, Pt } from '../draw/lines.ts'
import type { Pen } from '../draw/pen.ts'
import { STEP, THING, atX, atY } from '../draw/space.ts'
import type { Part, Spot3 } from '../plan.ts'

// a painted picture that stands on the island, the way it came from the painter. it always looks at us, keeps its own light and colors,
// and stands on a round spot of the ground. its size is how wide it is, how deep that spot is, and how high it is

/** it looks at us, so its left and its right side are as far away */
export const FACES_US = 315
const SLANT = Math.SQRT1_2
export type Card = Part & { at: Spot3; size: Spot3; art: Record<string, Art> }
export const isCard = (p: Part | undefined): p is Card => !!p?.painted && !!p.at && !!p.size && !!p.art?.front

/** so many pixels are a step across, because a step to the right of us is one along x and one back along y */
export const ACROSS = STEP * Math.SQRT2
/** how wide something has to be so nobody squeezes its picture */
export const wideFor = (art: { w: number; h: number }, high: number) => (high * art.w) / art.h / Math.SQRT2

const feet = new WeakMap<Art, [number, number]>()
/** from where to where it touches the ground, from 0 on the left to 1 on the right. that's what is left of it far down */
export function footOf(art: Art): [number, number] {
  const old = feet.get(art)
  if (old) return old
  const { w, h } = art, cells = cellsOf(art)
  let x0 = w, x1 = 0
  for (let y = h - Math.max(2, Math.round(h * 0.12)); y < h; y++) for (let x = 0; x < w; x++) if (y >= 0 && cells[y * w + x]) { if (x < x0) x0 = x; if (x >= x1) x1 = x + 1 }
  const out: [number, number] = x1 > x0 ? [x0 / w, x1 / w] : [0, 1]
  feet.set(art, out)
  return out
}

interface Small { rgb: Float32Array; on: Uint8Array }
const smalls = new WeakMap<Art, Map<string, Small>>()
/** the picture in so many pixels. every pixel is the middle of the cells it stands for */
export function smallOf(art: Art, w: number, h: number): Small {
  const all = smalls.get(art) ?? new Map<string, Small>(), key = `${w} ${h}`, old = all.get(key)
  if (old) return old
  smalls.set(art, all)
  const cells = cellsOf(art), dyes = art.colors.map((c) => color(c)), rgb = new Float32Array(w * h * 3), on = new Uint8Array(w * h), many = new Float32Array(w * h), some = new Float32Array(w * h)
  const add = (p: number, c: number) => { many[p]++; if (c) { const d = dyes[c - 1]; some[p]++; rgb[3 * p] += d[0]; rgb[3 * p + 1] += d[1]; rgb[3 * p + 2] += d[2] } }
  // a cell that's smaller than a pixel goes into one of them, and a big one is in all of its pixels
  const xs = w < art.w, ys = h < art.h, nx = xs ? art.w : w, ny = ys ? art.h : h
  for (let j = 0; j < ny; j++) {
    const cy = ys ? j : Math.floor(((j + 0.5) * art.h) / h), py = ys ? Math.min(h - 1, Math.floor(((j + 0.5) * h) / art.h)) : j
    for (let i = 0; i < nx; i++) add(py * w + (xs ? Math.min(w - 1, Math.floor(((i + 0.5) * w) / art.w)) : i), cells[cy * art.w + (xs ? i : Math.floor(((i + 0.5) * art.w) / w))])
  }
  for (let p = 0; p < on.length; p++) if (some[p] * 2 >= many[p] && some[p]) { on[p] = 1; for (let k = 0; k < 3; k++) rgb[3 * p + k] /= some[p] }
  const out = { rgb, on }
  // while somebody pulls on it every size comes by once
  if (all.size > 8) all.clear()
  all.set(key, out)
  return out
}

const AROUND = 20
/** something round on the ground that lies across from us, `wide` and `deep` in steps and `to` the right of the middle */
const ring = (x: number, y: number, to: number, wide: number, deep: number): Line => Array.from({ length: AROUND }, (_, i): Pt => {
  const t = (i / AROUND) * 2 * Math.PI, a = to + (Math.cos(t) * wide) / 2, b = (Math.sin(t) * deep) / 2
  return [x + (a + b) * SLANT, y + (b - a) * SLANT]
})

/** draws it, and gives where it stops him. with `through` the middle third of it is open, like a gate */
export function card(pen: Pen, p: Card, x: number, y: number, z: number, through = false): Line[] {
  const art = p.art.front, [wide, deep, high] = p.size, ax = x + p.at[0], ay = y + p.at[1], az = z + p.at[2]
  const w = Math.max(3, Math.round(wide * ACROSS)), h = Math.max(3, Math.round(high * STEP)), { rgb, on } = smallOf(art, w, h), mid = atY(ax, ay, az), x0 = Math.round(atX(ax, ay) - w / 2), low = Math.round(mid + (deep * ACROSS) / 4), c: [number, number, number] = [0, 0, 0]
  if (pen.trace) { pen.counts({ p: [], n: [0, 0, 0], id: 'front', part: pen.piece }); pen.belongs(pen.trace.length - 1) }
  for (let j = 0; j < h; j++) {
    // it stands up in the middle of its spot, and what's lower than that comes to the front with the ground
    const py = low - h + j, up = (mid - py - 0.5) / STEP, near = ax + ay + az + (up >= 0 ? up : -2 * up) + 0.05
    for (let i = 0, q = j * w; i < w; i++, q++) if (on[q]) { c[0] = rgb[3 * q]; c[1] = rgb[3 * q + 1]; c[2] = rgb[3 * q + 2]; pen.dot(x0 + i, py, near, c, THING, true, 1) }
  }
  // its shadow is the one of something round with the same outline
  const at = (u: number, k: number): Spot3 => { const a = (u - 0.5) * wide; return [ax + a * SLANT, ay - a * SLANT, az + k * high] }
  if (p.line && p.line.length > 2) pen.cast(p.line.map(([u, k]) => at(u, k)))
  for (let k = 0.04; k < 1; k += 0.12) {
    const row = Math.min(h - 1, Math.floor((1 - k) * h)) * w
    let from = w, to = 0
    for (let i = 0; i < w; i++) if (on[row + i]) { if (i < from) from = i; to = i + 1 }
    if (to > from) { const a = ((to - from) / w) * wide; pen.cast(ring(ax, ay, ((from + to) / 2 / w - 0.5) * wide, a, Math.min(deep, a)).map(([q, r]) => [q, r, az + k * high])) }
  }
  const [f0, f1] = footOf(art), foot = (a: number, b: number) => ring(ax, ay, ((a + b) / 2 - 0.5) * wide, (b - a) * wide, deep)
  return through ? [foot(f0, f0 + (f1 - f0) / 3), foot(f1 - (f1 - f0) / 3, f1)] : [foot(f0, f1)]
}
