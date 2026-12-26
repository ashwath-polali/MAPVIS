import type { Pt } from '../draw/lines.ts'
import { PAPER, STEP, atX, atY, under } from '../draw/space.ts'
import type { Drawing } from '../drawing.ts'
import type { Piece } from '../pieces.ts'
import type { Block } from '../plan.ts'
import { across } from '../sizes.ts'

const near = (v: number, by: number) => Math.round(v / by) * by + 0, tidy = (v: number) => Math.round(v * 100) / 100 + 0

/** the island without some of its things, to ask what is seen where they are */
export interface Seen { d: Drawing; pieces: Piece[] }
export const seenOf = (d: Drawing, without: (who: number) => boolean = () => false, on?: Block): Seen => ({ d, pieces: d.pieces.filter((q) => !d.wild(q.who) && !without(q.who) && (!on || carries(q.b, on))) })

const SOFT = ['flowers', 'bush', 'fence', 'bunting', 'lights', 'flag', 'banner', 'fire']
/** nobody puts something big on a lamp or a bush. a thin post can hold a roof, but nothing giant */
function carries(q: Block, b: Block) {
  const wide = across(b)
  return q.kind === 'model' ? wide < 10 || across(q) * 6 > wide : !SOFT.includes(q.kind) && across(q) * 2 > wide
}

interface Hit { x: number; y: number; h: number; piece: Piece | null }

/** the spot in space that belongs to a pixel and its depth */
function spot(X: number, Y: number, deep: number, piece: Piece | null): Hit {
  const a = (X + 0.5 - PAPER.cx) / STEP, b = (Y + 0.5 - PAPER.cy) / STEP, k = ((deep + b) * 2) / 3
  return { x: (k + a) / 2, y: (k - a) / 2, h: deep - k, piece }
}

/** what is closest to us at a pixel */
export function hitAt({ d, pieces }: Seen, px: number, py: number): Hit | null {
  const X = Math.floor(px), Y = Math.floor(py), p = Y * PAPER.w + X
  if (X < 0 || Y < 0 || X >= PAPER.w || Y >= PAPER.h) return null
  let deep = d.ground.part[p] ? d.ground.near[p] : -Infinity, piece: Piece | null = null
  for (const { front: f, s } of pieces) if (f && X >= s.x0 && X < s.x1 && Y >= s.y0 && Y < s.y1 && X >= f.x0 && X < f.x1 && Y >= f.y0 && Y < f.y1) { const ends = s.near[(Y - s.y0) * (s.x1 - s.x0) + X - s.x0]; if (s.part[(Y - s.y0) * (s.x1 - s.x0) + X - s.x0] && deep > ends && deep <= f.near[(Y - f.y0) * (f.x1 - f.x0) + X - f.x0]) deep = ends }
  for (const q of pieces) {
    if (q.front) continue
    const { s } = q
    if (X < s.x0 || X >= s.x1 || Y < s.y0 || Y >= s.y1) continue
    const i = (Y - s.y0) * (s.x1 - s.x0) + X - s.x0
    if (s.part[i] && s.near[i] > deep) [deep, piece] = [s.near[i], q]
  }
  return deep === -Infinity ? null : spot(X, Y, deep, piece)
}

/** something stands in front of a spot, so nobody sees it */
export function hides(v: Seen, [x, y]: Pt, z: number): boolean {
  const s = hitAt(v, atX(x, y), atY(x, y, z))
  return !!s && s.x + s.y + s.h > x + y + z + 0.6
}

/** the spot of whatever is seen at a pixel. flat when something can stand there, a wall when it goes straight up */
export function surfaceAt(v: Seen, px: number, py: number): { x: number; y: number; h: number; what: 'water' | 'ground' | 'thing'; flat: boolean; wall: boolean; piece: Piece | null } {
  const s = hitAt(v, px, py)
  if (!s) {
    const [x, y] = under(px, py, 0)
    return { x, y, h: 0, what: 'water', flat: true, wall: false, piece: null }
  }
  const high = (x: number, y: number) => hitAt(v, px + x, py + y)?.h ?? 99
  return { ...s, what: s.piece ? 'thing' : 'ground', flat: [[2, 0], [-2, 0], [0, 1], [0, -1]].filter(([x, y]) => Math.abs(high(x, y) - s.h) < 0.12).length > 2, wall: high(0, -2) - high(0, 2) > 0.42 && high(0, -2) < 90 }
}

/** how high a thing is right over a spot, or nothing when it isn't there */
export function topOver({ s }: Piece, x: number, y: number): number | null {
  const X = Math.floor(atX(x, y)), w = s.x1 - s.x0
  if (X < s.x0 || X >= s.x1) return null
  let best: number | null = null
  for (let Y = s.y0; Y < s.y1; Y++) {
    const i = (Y - s.y0) * w + X - s.x0
    if (!s.part[i]) continue
    const q = spot(X, Y, s.near[i], null)
    if (Math.abs(q.x - x) + Math.abs(q.y - y) < 0.4 && (best === null || q.h > best)) best = q.h
  }
  return best
}

/** how high whatever is right under a spot in the air is */
export function below({ d, pieces }: Seen, x: number, y: number, z: number): number {
  let best = d.floor(x, y) ?? 0
  for (const q of pieces) {
    const h = topOver(q, x, y)
    if (h !== null && h <= z + 0.1 && h > best) best = h
  }
  return best
}

/** the middle of a top close to a pixel. things like to stand right in the middle of each other, and small tops are hard to hit */
export function magnet(v: Seen, px: number, py: number, far = 9): { at: Pt; z: number } | null {
  const on = hitAt(v, px, py)
  let best: { at: Pt; z: number } | null = null, least = far
  for (const q of v.pieces)
    for (const p of q.b.at && q.b.kind === 'model' ? (q.b.parts ?? []) : []) {
      if (!p.shape || !p.at || p.shape === 'ring') continue
      const c: Pt = [q.b.at![0] + p.at[0], q.b.at![1] + p.at[1]], X = atX(...c)
      if (Math.abs(X - px) >= least) continue
      const h = topOver(q, ...c), Y = h === null ? NaN : atY(...c, h), off = Math.hypot(X - px, Y - py)
      // somebody who aims at the side of a thing means its side
      if (h === null || !(off < least) || (on?.piece === q && on.h < h - 0.7)) continue
      const seen = hitAt(v, X, Y + 1)
      if (seen?.piece !== q || Math.abs(seen.h - h) > 0.4) continue
      least = off
      best = { at: [tidy(c[0]), tidy(c[1])], z: tidy(h) }
    }
  return best
}

/** where a thing comes down when its foot is put on a pixel: on the floor, on a roof, on another shape or on a wall */
export function restAt(v: Seen, px: number, py: number, [wide, tall]: [number, number], step = 0.5): Pick<Block, 'at' | 'z'> {
  const m = step > 0.1 ? magnet(v, px, py) : null, s = surfaceAt(v, px, py)
  if (m) return m
  if (!s.piece && !s.wall) return { at: [near(s.x, step), near(s.y, step)], z: undefined }
  if (s.wall) return { at: [tidy(s.x), tidy(s.y)], z: Math.max(0, tidy(s.h - tall / 2)) }
  return { at: [near(s.x, step / 2), near(s.y, step / 2)], z: Math.max(0, tidy(s.flat ? s.h : s.h - Math.min(tall / 2, wide * 0.3))) }
}
