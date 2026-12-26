import { mark, mask, slope } from './plane.ts'
import type { Rect } from './space.ts'
import { AWAY, FINE_SUN, OVER, PAPER, STEP, SUN, TOP, atX, atY, both, isEmpty, nothing } from './space.ts'
import type { Sheet } from './sheet.ts'
import { FALL, WET } from './sheet.ts'

const FINE = FINE_SUN, HALF = 420
export const HALF_MAP = HALF
export const MAP = HALF * 2
const over = Math.fround(1e-3), box = [0, 0, 0, 0], plane = [0, 0, 0]

/** the part of the paper something is on, and how far its shadow can fall from there */
export interface Sweep extends Rect { far: number }

/** what one thing looks like from where the sun is */
export interface Cast extends Rect { near: Float32Array; sweep: Sweep }

/** where shadows go on the paper */
export const FALL_X = -(SUN[0] - SUN[1]) * STEP, FALL_Y = (-(SUN[0] + SUN[1]) / 2 + SUN[2]) * STEP

export const reachOf = (s: Sweep): Rect => (isEmpty(s) ? s : { x0: Math.floor(s.x0 + FALL_X * s.far), y0: s.y0, x1: s.x1, y1: Math.ceil(s.y1 + FALL_Y * s.far) })

let work: Float32Array | null = null

export function castOf(shapes: number[][]): Cast {
  const near = (work ??= new Float32Array(MAP * MAP).fill(-1e6)), used = nothing(), sweep: Sweep = { ...nothing(), far: 0 }
  for (const p of shapes) {
    const q: number[] = [], d: number[] = []
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i], y = p[i + 1], h = p[i + 2]
      q.push((x * AWAY[0] + y * AWAY[1] + h * AWAY[2]) * FINE + HALF, -(x * OVER[0] + y * OVER[1] + h * OVER[2]) * FINE + HALF)
      d.push(x * SUN[0] + y * SUN[1] + h * SUN[2])
      const px = atX(x, y), py = atY(x, y, h)
      sweep.x0 = Math.min(sweep.x0, Math.floor(px - 3))
      sweep.x1 = Math.max(sweep.x1, Math.ceil(px + 4))
      sweep.y0 = Math.min(sweep.y0, Math.floor(py - 3))
      sweep.y1 = Math.max(sweep.y1, Math.ceil(py + 4))
      sweep.far = Math.max(sweep.far, (h + 1) / SUN[2])
    }
    if (!mark(q, MAP, MAP, box)) continue
    const [x0, y0, x1, y1] = box
    slope(q, d, plane)
    const [a, b, k] = plane, w = x1 - x0, m = mask.data, least = Math.min(...d), most = Math.max(...d)
    used.x0 = Math.min(used.x0, x0)
    used.y0 = Math.min(used.y0, y0)
    used.x1 = Math.max(used.x1, x1)
    used.y1 = Math.max(used.y1, y1)
    for (let y = y0; y < y1; y++) {
      const row = b * (y + 0.5) + k
      for (let x = x0, i = (y - y0) * w, c = y * MAP + x0; x < x1; x++, i++, c++) {
        if (!m[i]) continue
        const v = a * (x + 0.5) + row, deep = Math.fround(v < least ? least : v > most ? most : v)
        if (deep > Math.fround(near[c] + over)) near[c] = deep
      }
    }
  }
  if (isEmpty(used)) return { x0: 0, y0: 0, x1: 0, y1: 0, near: new Float32Array(0), sweep }
  const w = used.x1 - used.x0, out = new Float32Array(w * (used.y1 - used.y0))
  for (let y = used.y0; y < used.y1; y++) {
    const from = y * MAP + used.x0
    out.set(near.subarray(from, from + w), (y - used.y0) * w)
    near.fill(-1e6, from, from + w)
  }
  return { ...used, near: out, sweep }
}

/** what a pixel is in the light of the sun, out of how close it is, how far right and how far down */
const inSun = (v: number[], times: number): [number, number, number] => {
  const k = (v[0] + v[1]) / 2 - v[2]
  return [((2 / 3) * k + v[2]) * times, ((v[0] - v[1]) / 2) * times, (2 / 3) * k * times]
}
export const U = inSun(AWAY, FINE), V = inSun(OVER, -FINE), D = inSun(SUN, 1)

/** the whole island seen from the sun, and the finished colors that come out of it */
export class Light {
  readonly near = new Float32Array(MAP * MAP).fill(-1e6)
  /** where on that map every pixel of the paper is, and how far from the sun */
  readonly cell = new Int32Array(PAPER.w * PAPER.h)
  readonly deep = new Float32Array(PAPER.w * PAPER.h)
  /** which pixels lie in the shadow */
  readonly dim = new Uint8Array(PAPER.w * PAPER.h)

  clear(r: Rect) {
    for (let y = r.y0; y < r.y1; y++) this.near.fill(-1e6, y * MAP + r.x0, y * MAP + r.x1)
  }

  add(c: Cast, r: Rect) {
    const q = both(c, r), w = c.x1 - c.x0
    for (let y = q.y0; y < q.y1; y++)
      for (let x = q.x0, i = (y - c.y0) * w + q.x0 - c.x0, p = y * MAP + q.x0; x < q.x1; x++, i++, p++) if (c.near[i] > this.near[p]) this.near[p] = c.near[i]
  }

  /** looks up where the pixels of a part of the paper are, after something there changed */
  find(s: Sheet, r: Rect) {
    const { near, part } = s, { cell, deep } = this, [un, ua, ub] = U, [vn, va, vb] = V, [dn, da, db] = D
    for (let py = r.y0; py < r.y1; py++) {
      const b = (py + 0.5 - PAPER.cy) / STEP, u0 = b * ub + HALF, v0 = b * vb + HALF, d0 = b * db
      for (let px = r.x0, p = py * PAPER.w + r.x0; px < r.x1; px++, p++) {
        if (part[p] === 0) {
          cell[p] = -1
          continue
        }
        const a = (px + 0.5 - PAPER.cx) / STEP, n = near[p]
        let u = (n * un + a * ua + u0) | 0, v = (n * vn + a * va + v0) | 0
        if (u < 0) u = 0
        else if (u >= MAP) u = MAP - 1
        if (v < 0) v = 0
        else if (v >= MAP) v = MAP - 1
        cell[p] = v * MAP + u
        deep[p] = n * dn + a * da + d0
      }
    }
  }

  /** the finished colors. in `fresh` something moved, and where the sweeps go only a shadow did. `sun` is what changed on the map of the sun */
  shine(s: Sheet, ground: Sheet, r: Rect, fresh: Rect, sun: Rect, sweeps: Sweep[], out: Uint8ClampedArray) {
    const { near, cell, deep, dim } = this, { rgb, part, how, who, sunny } = s, flats = ground.who, { flag } = ground, first = sun.y0 * MAP, last = sun.y1 * MAP
    for (let y = r.y0; y < r.y1; y++) {
      const here = y >= fresh.y0 && y < fresh.y1
      let from = here ? fresh.x0 : Infinity, to = here ? fresh.x1 : -Infinity
      for (const q of sweeps) {
        if (y < q.y0 || y > q.y1 + FALL_Y * q.far) continue
        from = Math.min(from, q.x0 + FALL_X * Math.min(q.far, Math.max(0, (y - q.y0) / FALL_Y)))
        to = Math.max(to, q.x1 + FALL_X * Math.min(q.far, Math.max(0, (y - q.y1) / FALL_Y)))
      }
      from = Math.max(r.x0, Math.floor(from))
      to = Math.min(r.x1, Math.ceil(to))
      for (let x = from, p = y * PAPER.w + from; x < to; x++, p++) {
        const c = cell[p], moved = here && x >= fresh.x0 && x < fresh.x1
        if (!moved && (c < first || c >= last)) continue
        if (c < 0) {
          dim[p] = out[4 * p + 3] = 0
          continue
        }
        // the flatter the sun falls on a side, the less the map knows how far away it is
        const lit = sunny[p], hid = near[c] > deep[p] + 0.5 / (lit * lit) ? 1 : 0
        if (hid === dim[p] && !moved) continue
        dim[p] = hid
        const a = rgb[3 * p], b = rgb[3 * p + 1], d = rgb[3 * p + 2]
        let dark = 0
        if (hid) {
          const bare = who[p] === flats[p]
          let plain = how[p] & 1
          if (bare && part[p] === TOP) plain = 0
          if (bare && flag[p] & (WET | FALL)) plain = 1
          if (!plain) dark = lit
        }
        if (dark) {
          const l = Math.fround(1 - dark)
          out[4 * p] = tone(Math.fround(a * l) + (a * 0.6 + 4) * dark)
          out[4 * p + 1] = tone(Math.fround(b * l) + (b * 0.6 + 4) * dark)
          out[4 * p + 2] = tone(Math.fround(d * l) + (d * 0.8 + 16) * dark)
        } else {
          out[4 * p] = tone(a)
          out[4 * p + 1] = tone(b)
          out[4 * p + 2] = tone(d)
        }
        out[4 * p + 3] = 255
      }
    }
  }
}

export const tone = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v | 0)
