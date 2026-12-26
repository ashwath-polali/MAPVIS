import type { Art } from '../art.ts'
import { MOST_CELLS, cellsOf } from '../art.ts'
import { PAPER, STEP } from '../draw/space.ts'
import type { Solid, Spot3 } from '../plan.ts'

/** a drawing on its way onto the paper: which of its colors a pixel gets, and 0 is none. near is how close the pixel is */
export interface Look {
  colors: string[]
  at(px: number, py: number, near: number): number
  /** something round only has it where it looked at somebody who drew it */
  faces?(x: number, y: number, z: number): boolean
}
/** a drawing on everything that lies in one plane */
export interface OnPlane { plane: Plane; look: Look }
/** which cell a pixel is in, when a side has w by h of them. with `strict` it's -1 next to the side */
export type Finder = (w: number, h: number, strict?: boolean) => (px: number, py: number, near: number) => number

/** one side of something, as big as it is right now */
export interface Side {
  /** its name in the block. x, y, top, front and so on */
  id: string
  /** which part of the block it's on, or -1 when it's the block's own */
  part: number
  /** so many cells are as fine as the painting */
  w: number
  h: number
  find: Finder
  faces?: Look['faces']
  /** where its right and its upper end point on the island */
  right: Spot3
  up: Spot3
  /** which way it looks */
  out: Spot3
  /** only a flat one has it */
  plane?: Plane
  /** a round one keeps how it was turned */
  turn?: number
  tilt?: number
}

/** a flat side: its middle, across, up and out of it, and how long it is */
export interface Plane { o: Spot3; u: Spot3; v: Spot3; n: Spot3; wide: number; high: number }

const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: readonly number[], b: readonly number[]): Spot3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: readonly number[]): Spot3 => { const k = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / k, a[1] / k, a[2] / k] }
const within = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
/** how many cells something of some length gets */
const many = (n: number) => within(Math.round(n), 1, MOST_CELLS)

/** the spot of the island a pixel shows */
export function spotOf(px: number, py: number, near: number): Spot3 {
  const a = (px + 0.5 - PAPER.cx) / STEP, b = (py + 0.5 - PAPER.cy) / STEP, sum = ((near + b) * 2) / 3
  return [(sum + a) / 2, (sum - a) / 2, near - sum]
}
/** how many pixels right and down a way on the island goes */
export const onScreen = (v: readonly number[]): [number, number] => [(v[0] - v[1]) * STEP, ((v[0] + v[1]) * STEP) / 2 - v[2] * STEP]

/** the plane some corners lie in, with everything they cover. `up` is about where its upper end is */
export function planeOf(corners: Spot3[], out: Spot3, up: Spot3): Plane {
  const n = unit(out), k = dot(up, n), flat = [up[0] - n[0] * k, up[1] - n[1] * k, up[2] - n[2] * k], v = unit(Math.hypot(...flat) < 0.05 ? cross(n, [1, 0, 0]) : flat), u = cross(n, v)
  const us = corners.map((p) => dot(p, u)), vs = corners.map((p) => dot(p, v)), [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)], d = dot(corners[0], n)
  return { n, u, v, wide: u1 - u0, high: v1 - v0, o: [0, 1, 2].map((i) => (u[i] * (u0 + u1)) / 2 + (v[i] * (v0 + v1)) / 2 + n[i] * d) as Spot3 }
}
/** a wall that looks right at us is wider on the paper than one that looks to a side */
const across = (u: Spot3) => STEP * within(Math.abs(u[0] - u[1]), 1, Math.SQRT2)
export const cellsOn = (p: Plane): [number, number] => [many(p.wide * across(p.u)), many(p.high * STEP)]

/** a flat side lies on the paper straight, so three pixels say where all the others are */
export function findOn(p: Plane): Finder {
  const [W, H] = cellsOn(p), k = p.n[0] + p.n[1] + p.n[2], d = dot(p.o, p.n), au = across(p.u)
  const place = (px: number, py: number): [number, number] => {
    const q = spotOf(px, py, 0), t = (d - dot(q, p.n)) / (Math.abs(k) < 1e-6 ? 1e-6 : k), s = [q[0] + t - p.o[0], q[1] + t - p.o[1], q[2] + t - p.o[2]]
    return [dot(s, p.u) * au, -dot(s, p.v) * STEP]
  }
  const [a, b] = place(0, 0), [ax, bx] = place(1, 0), [ay, by] = place(0, 1), dx = ax - a, dy = ay - a, ex = bx - b, ey = by - b
  return (w, h, strict) => {
    const kw = w / W, kh = h / H, half = (n: number) => n - Math.floor(n) >= 0.5
    let u0 = a * kw + w / 2 + 1e-3, v0 = b * kh + h / 2 + 1e-3
    // seen from above every pixel gets a cell of its own when one of the two ways starts half a cell further
    const near = (n: number, to: number) => Math.abs(Math.abs(n) - to) < 1e-6
    if (near(dx * kw, 0.5) && near(ex * kh, 0.5) && near(dy * kw, 1) && near(ey * kh, 1) && half(u0) !== half(v0)) u0 += 0.5
    return (px, py) => {
      const x = Math.floor(u0 + px * dx * kw + py * dy * kw), y = Math.floor(v0 + px * ex * kh + py * ey * kh)
      if (strict && (x < 0 || y < 0 || x >= w || y >= h)) return -1
      return (y < 0 ? 0 : y >= h ? h - 1 : y) * w + (x < 0 ? 0 : x >= w ? w - 1 : x)
    }
  }
}

type Go = (p: Spot3) => Spot3
/** three ways and a start, so a spot can go from one place to another with few sums */
interface Affine { o: Spot3; x: Spot3; y: Spot3; z: Spot3 }
const affine = (go: Go): Affine => { const o = go([0, 0, 0]), way = (p: Spot3) => go(p).map((v, i) => v - o[i]) as Spot3; return { o, x: way([1, 0, 0]), y: way([0, 1, 0]), z: way([0, 0, 1]) } }
/** from the island back to the shape's own spots. its three ways always stand straight on each other */
function back(go: Go): Go {
  const { o, x, y, z } = affine(go), [a, b, c] = [x, y, z].map((w) => dot(w, w) || 1)
  return (p) => { const q = [p[0] - o[0], p[1] - o[1], p[2] - o[2]]; return [dot(q, x) / a, dot(q, y) / b, dot(q, z) / c] }
}

export type Standing = (s: Solid, x: number, y: number, z: number) => Go
interface Shape { s: Solid; part: number; foot: Spot3; standing: Standing; /** spots all over it, in its own size */ all: Spot3[] }

/** the round side of a tube or a cone from the front, so a line that goes straight across goes round it like a ring */
export function mantle({ s, part, foot, standing }: Shape, art?: Art): Side {
  const then = { ...s, at: [0, 0, 0] as Spot3, turn: art?.turn ?? s.turn ?? 0, tilt: art?.tilt ?? s.tilt ?? 0 }, own = back(standing(s, ...foot)), old = affine(standing(then, 0, 0, 0)), axis = unit(old.z), ray = unit([1, 1, 1]), k = dot(ray, axis)
  const front = unit([ray[0] - axis[0] * k, ray[1] - axis[1] * k, ray[2] - axis[2] * k]), right = cross(front, axis), wide = Math.hypot(dot(old.x, right), dot(old.y, right)), [rx, ry] = onScreen(right), [ax, ay] = onScreen(axis), au = within(Math.hypot(rx, ry), 8, 11.32), av = within(Math.hypot(ax, ay), 8, 11.32)
  const W = many(wide * au), H = many(s.size[2] * av), here = affine(standing(s, ...foot)), ways = [here.x, here.y, here.z].map(unit), was = [old.x, old.y, old.z].map(unit)
  return {
    id: 'front', part, w: W, h: H, right: right, up: axis, out: front, turn: then.turn, tilt: then.tilt,
    faces: (x, y, z) => [0, 1, 2].reduce((sum, i) => sum + dot([x, y, z], ways[i]) * dot(was[i], front), 0) > 0.02,
    find: (w, h) => (px, py, near) => {
      const [a, b, c] = own(spotOf(px, py, near)), u = (a * dot(old.x, right) + b * dot(old.y, right)) * au * (w / W) + w / 2, v = (1 - c) * h
      return within(Math.floor(v + 1e-3), 0, h - 1) * w + within(Math.floor(u + 1e-3), 0, w - 1)
    },
  }
}

/** something round the way it looks on the paper, so every cell is a pixel of it */
export function seen({ s, part, foot, standing, all }: Shape, art?: Art): Side {
  const then = { ...s, at: [0, 0, 0] as Spot3, turn: art?.turn ?? s.turn ?? 0, tilt: art?.tilt ?? s.tilt ?? 0 }, go = standing(then, 0, 0, 0), own = back(standing(s, ...foot)), spots = all.map((p) => onScreen(go(p)))
  const xs = spots.map((p) => p[0]), ys = spots.map((p) => p[1]), [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], W = within(Math.ceil(x1 - x0), 1, MOST_CELLS), H = within(Math.ceil(y1 - y0), 1, MOST_CELLS)
  const here = affine(standing(s, ...foot)), old = affine(go), ways = [here.x, here.y, here.z].map(unit), was = [old.x, old.y, old.z].map(unit)
  return {
    id: 'front', part, w: W, h: H, right: [1, -1, 0], up: [0, 0, 1], out: unit([1, 1, 1]), turn: then.turn, tilt: then.tilt,
    faces: (x, y, z) => [0, 1, 2].reduce((sum, i) => sum + dot([x, y, z], ways[i]) * (was[i][0] + was[i][1] + was[i][2]), 0) > 0.02,
    find: (w, h) => (px, py, near) => {
      const p = onScreen(go(own(spotOf(px, py, near)))), u = (p[0] - (x0 + x1) / 2) * (w / W) + w / 2, v = (p[1] - (y0 + y1) / 2) * (h / H) + h / 2
      return within(Math.floor(v), 0, h - 1) * w + within(Math.floor(u), 0, w - 1)
    },
  }
}

/** the front or the back of something drawn, as flat as it was on the mouse. at goes from the drawing to the island, from 0 to 1 across and up */
export function sheetOf(id: 'front' | 'back', part: number, at: (u: number, k: number, v: number) => Spot3, wide: number, high: number): Side {
  const o = at(0, 0, 0), way = (p: Spot3) => [p[0] - o[0], p[1] - o[1], p[2] - o[2]] as Spot3, x = way(at(1, 0, 0)), y = way(at(0, 1, 0)), z = way(at(0, 0, 1)), flip = id === 'back' ? -1 : 1, right = unit(x).map((v) => v * flip) as Spot3, up = unit(y)
  const W = many(wide * across(unit(x))), H = many(high * STEP), xx = dot(x, x), yy = dot(y, y)
  return {
    id, part, w: W, h: H, right, up, out: unit(z).map((v) => v * flip) as Spot3,
    find: (w, h) => (px, py, near) => {
      const p = spotOf(px, py, near), q = [p[0] - o[0], p[1] - o[1], p[2] - o[2]], u = dot(q, x) / xx, k = dot(q, y) / yy
      return within(Math.floor((1 - k) * h + 1e-3), 0, h - 1) * w + within(Math.floor((flip < 0 ? 1 - u : u) * w + 1e-3), 0, w - 1)
    },
  }
}

export const flatSide = (id: string, part: number, p: Plane): Side => { const [w, h] = cellsOn(p); return { id, part, w, h, find: findOn(p), right: p.u, up: p.v, out: p.n, plane: p } }

/** what the pen needs to put a drawing on a side */
export function lookOf(side: Side, art: Art): Look {
  const cells = cellsOf(art), find = side.find(art.w, art.h)
  return { colors: art.colors, faces: side.faces, at: (px, py, near) => cells[find(px, py, near)] }
}

/** the outline of a patch on the ground as cells: which one a pixel is in, or -1 outside of it */
export function findOnGround(box: readonly number[], h: number): Finder {
  const [x0, y0, x1, y1] = box, z = h, corners: Spot3[] = [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]]
  return findOn(planeOf(corners, [0, 0, 1], [0, -1, 0]))
}

