import { Mask, fillPoly } from '../draw/fill.ts'
import type { Line } from '../draw/lines.ts'
import { offLine } from '../draw/lines.ts'

const MOST = 96, ROUNDS = 90
/** so many cells of it are one tile. a ray that goes over a tile high enough doesn't have to look at its cells */
const TILE = 6

/** how far something drawn stands out at every spot of it, like a balloon in the shape of the line. a rope is as round everywhere */
export class Swell {
  /** as deep as it is wide, in steps */
  thick: number
  private w: number
  private h: number
  private up: Float32Array
  /** the highest spot of every tile */
  private tops: Float32Array
  private across: number

  constructor(line: Line, wide: number, high: number, rope?: number) {
    const cell = Math.max(0.125, Math.max(wide, high) / MOST), w = (this.w = Math.max(4, Math.round(wide / cell))), h = (this.h = Math.max(4, Math.round(high / cell)))
    this.up = rope === undefined ? blown(line, w, h, wide / w, high / h) : round(line, w, h, wide, high, rope)
    let most = 1e-6
    for (const v of this.up) if (v > most) most = v
    for (let i = 0; i < this.up.length; i++) this.up[i] /= most
    this.thick = 2 * Math.sqrt(most)
    this.across = Math.ceil((w + 2) / TILE)
    this.tops = new Float32Array(this.across * Math.ceil((h + 2) / TILE)).fill(-1)
    // a cell reaches over to the next one, so it counts for the tiles on both sides
    for (let y = 0; y < h + 2; y++) for (let x = 0; x < w + 2; x++) {
      const v = this.up[y * (w + 2) + x]
      for (const j of y % TILE || !y ? [Math.floor(y / TILE)] : [y / TILE, y / TILE - 1]) for (const i of x % TILE || !x ? [Math.floor(x / TILE)] : [x / TILE, x / TILE - 1]) if (v > this.tops[j * this.across + i]) this.tops[j * this.across + i] = v
    }
  }

  /** where a ray gets into it that comes from n1 and goes down to n0 in small jumps: the first spot inside and the last one outside, or null. at n it is at from + n * step, and it's `half` as thick as the thing in the middle */
  entered(from: readonly number[], step: readonly number[], n1: number, n0: number, jump: number, half: number, flat: boolean): [number, number] | null {
    const { w, h, up, tops, across } = this, W = w + 2, x0 = from[0] * w + 0.5, dx = step[0] * w, y0 = from[1] * h + 0.5, dy = step[1] * h, v0 = from[2], dv = step[2]
    let n = n1, last = n1
    for (;;) {
      const x = x0 + n * dx, y = y0 + n * dy, i = Math.floor(x), j = Math.floor(y), v = v0 + n * dv
      let next = n - jump
      if (i >= 0 && j >= 0 && i <= w && j <= h) {
        const a = x - i, b = y - j, p = j * W + i, q = p + W, f = (up[p] * (1 - a) + up[p + 1] * a) * (1 - b) + (up[q] * (1 - a) + up[q + 1] * a) * b
        if (f > 0 && (flat || v * v <= half * half * f)) return [n, last]
        // the end of this tile, or the spot where the ray is as low as its highest one
        const ti = Math.floor(i / TILE), tj = Math.floor(j / TILE), top = tops[tj * across + ti]
        let end = -Infinity
        if (dx > 0) end = (ti * TILE - x0) / dx
        else if (dx < 0) end = ((ti + 1) * TILE - x0) / dx
        if (dy > 0) end = Math.max(end, (tj * TILE - y0) / dy)
        else if (dy < 0) end = Math.max(end, ((tj + 1) * TILE - y0) / dy)
        if (top > 0) {
          const low = half * Math.sqrt(top)
          if (flat || Math.abs(v) <= low) end = n
          else if (v > low ? dv > 0 : dv < 0) end = Math.max(end, ((v > 0 ? low : -low) - v0) / dv)
        }
        if (end < n - jump) next = n - jump * Math.ceil((n - Math.max(end, n0)) / jump - 1e-9)
      }
      if (n <= n0) return null
      last = next + jump
      n = Math.max(n0, next)
    }
  }

  /** the square of how far it stands out. u and k go from 0 to 1, across and up, and less than nothing is outside */
  at(u: number, k: number) {
    const { w, h, up } = this, x = u * w + 0.5, y = k * h + 0.5, i = Math.floor(x), j = Math.floor(y)
    if (i < 0 || j < 0 || i > w || j > h) return -1
    const a = x - i, b = y - j, p = j * (w + 2) + i, q = p + w + 2
    return (up[p] * (1 - a) + up[p + 1] * a) * (1 - b) + (up[q] * (1 - a) + up[q + 1] * a) * b
  }

  /** the parts of it that are inside at one height, from 0 to 1 */
  runs(k: number, n = 48): [number, number][] {
    const out: [number, number][] = []
    let from = -1
    for (let i = 0; i <= n; i++) {
      const on = i < n && this.at((i + 0.5) / n, k) > 0
      if (on && from < 0) from = i
      if (!on && from >= 0) out.push([from / n, i / n]), (from = -1)
    }
    return out
  }
}

/** the skin of a balloon in this shape: soft everywhere, and higher where there is more room */
function blown(line: Line, w: number, h: number, cx: number, cy: number) {
  const W = w + 2, m = new Mask(W, h + 2), up = new Float32Array(W * (h + 2)), ax = 1 / (cx * cx), ay = 1 / (cy * cy), sum = 2 * (ax + ay)
  fillPoly(m, line.flatMap(([u, k]) => [Math.round((u * w + 0.5) * 16), Math.round((k * h + 0.5) * 16)]), 4)
  const on: number[] = []
  for (let y = 1; y <= h; y++) for (let x = 1; x <= w; x++) if (m.data[y * W + x]) on.push(y * W + x)
  for (let n = 0; n < ROUNDS; n++) for (const i of on) up[i] += 1.85 * (((up[i - 1] + up[i + 1]) * ax + (up[i - W] + up[i + W]) * ay + 4) / sum - up[i])
  // less than nothing right outside, so the edge is where the line is
  const out = new Map<number, number>()
  for (const i of on) for (const q of [i - 1, i + 1, i - W, i + W]) if (!m.data[q]) out.set(q, Math.min(out.get(q) ?? 0, -up[i]))
  for (const [i, v] of out) up[i] = v
  return up
}

function round(line: Line, w: number, h: number, wide: number, high: number, r: number) {
  const W = w + 2, up = new Float32Array(W * (h + 2)), p = ropeOf(line, wide, high, r)
  for (let y = 0; y < h + 2; y++) for (let x = 0; x < W; x++) up[y * W + x] = r * r - offLine(p, ((x - 0.5) / w) * wide, ((y - 0.5) / h) * high) ** 2
  return up
}

/** the middle of a rope in steps. it stays as thick as it is when somebody pulls it longer */
export const ropeOf = (line: Line, wide: number, high: number, r: number): Line => line.map(([u, k]) => [r + u * Math.max(0, wide - 2 * r), r + k * Math.max(0, high - 2 * r)])
