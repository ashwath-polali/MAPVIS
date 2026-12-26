import { lawnOf, shades, mix } from './colors.ts'
import { FINE, Flat, SPAN } from './flat.ts'
import type { Named, Plate } from './ground.ts'
import type { Line } from './lines.ts'
import { roundTheSameWay } from './lines.ts'
import { biggestOutline } from './outline.ts'
import type { Pen } from './pen.ts'
import { smooth } from './pen.ts'
import { PAPER, SIDE, STEP, SUN, TOP, atX, atY } from './space.ts'

const HALF = 2, STEP_DOWN = 0.25

/** the line inside a shape that is so far from its edge */
export function inner(flat: Flat, far: number, deep = flat.depths): Line {
  const { m, x0, y0 } = flat, w = Math.ceil(m.w / HALF), h = Math.ceil(m.h / HALF), on = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) on[y * w + x] = deep[Math.min(m.h - 1, y * HALF) * m.w + Math.min(m.w - 1, x * HALF)] >= Math.max(far, 0.01) ? 1 : 0
  const p = biggestOutline(on, w, h).map(([x, y]): [number, number] => [(x * HALF + x0 + 0.5) / FINE - SPAN, (y * HALF + y0 + 0.5) / FINE - SPAN])
  return roundTheSameWay(p.filter((_, i) => i % 4 === 0 || i === p.length - 1))
}

/** land with soft sides. every spot is higher the further it is from the edge, so thin parts stay low */
export class Mound {
  low: number
  h: number
  private round: boolean
  private peak: boolean
  /** the straight sides of a mountain. it's how far up the ones that look one way are white */
  private caps: number[] = []
  private flat: Flat
  /** how far in from the edge it reaches its full height */
  private run: number
  private deep: Float32Array

  constructor(b: Named, h: number, low: number, foot: Line, holes: Line[], cuts: Line[] = []) {
    this.low = low
    this.h = h
    this.round = b.side === 'round'
    this.peak = b.side === 'peak'
    this.flat = new Flat(foot, undefined, holes)
    this.deep = this.flat.depths
    let most = 0
    for (const v of this.deep) if (v > most) most = v
    const tip = Math.max(0, Math.min(1, b.tip ?? (this.peak ? 1 : 0))), usual = Math.min((h - low) * (this.round ? 0.95 : this.peak ? 0.34 : 1.3), most * 0.82)
    this.run = Math.max(0.2, usual + (most - usual) * tip)
    const roll = (k: number) => { const v = Math.sin(k * 127.1 + foot.length * 11.7 + 4.2) * 43758.5; return v - Math.floor(v) }
    if (this.peak) this.caps = Array.from({ length: 16 }, (_, k) => 0.55 + 0.9 * roll(k))
    if (cuts.length) {
      // stairs go up in a gap of their own
      this.deep = this.deep.slice()
      for (const c of cuts) for (const [i] of cells(new Flat(c), this.flat)) this.deep[i] = 0
    }
  }

  private at(x: number, y: number) {
    const u = Math.floor((x + SPAN) * FINE) - this.flat.x0, v = Math.floor((y + SPAN) * FINE) - this.flat.y0, { w, h } = this.flat.m
    return u < 0 || v < 0 || u >= w || v >= h ? 0 : this.deep[v * w + u]
  }

  private up(deep: number) {
    const t = Math.min(1, deep / this.run)
    return this.low + (this.h - this.low) * (this.round ? Math.sqrt(1 - (1 - t) ** 2) : this.peak ? 0.72 * t + 0.28 * t * t : t * t * (3 - 2 * t))
  }

  /** how high it is at a spot. nothing beside it */
  high(x: number, y: number) {
    const d = this.at(x, y)
    return d > 0 ? this.up(d) : null
  }

  /** how steep a round side is, and which way it goes up. smooth even right at its foot */
  private slope(x: number, y: number, d: number, e: number): [number, number] {
    const far = 1.1, gx = this.at(x + far, y) - this.at(x - far, y), gy = this.at(x, y + far) - this.at(x, y - far), long = Math.hypot(gx, gy) || 1
    const t = Math.min(1, d / this.run), s = ((this.h - this.low) * (1 - t)) / (this.run * Math.max(0.12, Math.sqrt(1 - (1 - t) ** 2)))
    return [(gx / long) * s * 2 * e, (gy / long) * s * 2 * e]
  }

  /** the line on it that is so far up, 0 at the foot and 1 at the flat top */
  line(k: number): Line { return inner(this.flat, this.run * k, this.deep) }

  draw(pen: Pen, b: Named, foot: Line) {
    const { peak } = this, c = shades(lawnOf(b.top)[1]), stone = shades(b.rock ?? 'rock'), rock = [stone[0], stone[1], mix(stone[2], [74, 62, 92], 0.5)] as const, white = shades(b.cap ?? 'snow'), snow = Math.max(0, Math.min(1, b.snow ?? 0.5)), xs = foot.map((p) => atX(...p)), ys = foot.map((p) => atY(...p)), { h: top, low } = this, from = Math.min(low, -0.6)
    const x0 = Math.floor(Math.min(...xs)), x1 = Math.ceil(Math.max(...xs)), y0 = Math.floor(Math.min(...ys) - top * STEP), y1 = Math.ceil(Math.max(...ys) - from * STEP)
    for (let py = y0; py <= y1; py++)
      for (let px = x0; px <= x1; px++) {
        const a = (px + 0.5 - PAPER.cx) / STEP, v = (py + 0.5 - PAPER.cy) / STEP
        let hit = NaN, last = top
        for (let h = top + 1e-6; h >= from; h -= STEP_DOWN) {
          const d = this.at(v + h + a / 2, v + h - a / 2)
          if (d > 0 && this.up(d) >= h - 1e-6) {
            hit = h
            break
          }
          last = h
        }
        if (Number.isNaN(hit)) continue
        for (let k = 0, lo = hit, hi = last; k < 4 && hi > lo; k++) {
          const h = (lo + hi) / 2, d = this.at(v + h + a / 2, v + h - a / 2)
          if (d > 0 && this.up(d) >= h) hit = lo = h
          else hi = h
        }
        const x = v + hit + a / 2, y = v + hit - a / 2, d = this.at(x, y), near = x + y + hit
        if (d >= this.run) {
          pen.dot(px, py, near, c[1], TOP, true, 1)
          continue
        }
        const up = (u: number, w: number) => this.up(this.at(u, w)), e = peak ? 7 / FINE : 3 / FINE, [gx, gy] = this.round ? this.slope(x, y, d, e) : [up(x + e, y) - up(x - e, y), up(x, y + e) - up(x, y - e)], long = Math.hypot(gx, gy, 2 * e)
        const nz = (2 * e) / long, sun = Math.round(((-gx * SUN[0] - gy * SUN[1]) / long + nz * SUN[2]) * 8) / 8
        if (peak) {
          // every face has a snow line of its own, with a ragged edge, and a dark crack here and there
          const t = (hit - low) / Math.max(0.5, top - low), face = Math.round(((Math.atan2(gy, gx) / Math.PI + 1) / 2) * 16) % 16, rag = 0.035 * (Math.abs((((px * 0.9 + py * 0.25) % 13) + 13) % 13 - 6.5) / 3.2 - 1) + 0.02 * Math.sin(px * 0.41)
          const cap = snow > 0 && t > 1 - snow * this.caps[face] + rag
          pen.dot(px, py, near, pen.tone(cap ? white : rock, Math.min(nz, 0.5), sun), SIDE, false, smooth(-0.05, 0.3, sun))
          continue
        }
        pen.dot(px, py, near, pen.tone(c, nz, sun), SIDE, false, smooth(-0.05, 0.3, sun))
      }
    for (const k of peak ? [0.12, 0.26, 0.4, 0.54, 0.68, 0.8, 0.9, 0.96] : [0.2, 0.6, 1]) {
      const p = this.line(k)
      if (p.length > 2) pen.shadow(p, this.up(this.run * k) - (peak ? 0.5 : 0.15))
    }
  }
}

/** the cells of one flat shape that are also on another one */
function* cells(a: Flat, b: Flat): Generator<[number]> {
  for (let y = 0; y < a.m.h; y++)
    for (let x = 0; x < a.m.w; x++) {
      const u = x + a.x0 - b.x0, v = y + a.y0 - b.y0
      if (a.m.data[y * a.m.w + x] && u >= 0 && v >= 0 && u < b.m.w && v < b.m.h) yield [v * b.m.w + u]
    }
}

/** a floor with soft sides: its flat top is what is left when the sides are taken off */
export function softened(q: Plate, low: number, cuts: Line[]): Plate {
  const mound = new Mound(q.b, q.h, Math.min(low, q.h - 0.5), q.p, q.holes ?? [], cuts)
  return { ...q, p: mound.line(1), foot: q.p, mound }
}
