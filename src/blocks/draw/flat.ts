import { far } from './far.ts'
import { Mask, fillPoly, thick } from './fill.ts'
import type { Line } from './lines.ts'
import { even } from './lines.ts'

export const FINE = 16, SPAN = 44
const EDGE = SPAN * 2 * FINE - 1, ROOM = 6

/** the cell of the flat plan a spot is in */
export const cell = (v: number) => Math.min(EDGE, Math.max(0, Math.trunc((v + SPAN) * FINE)))

/** a shape on the flat plan, 16 cells to a step */
export class Flat {
  m: Mask
  x0: number
  y0: number
  private away?: Float32Array

  constructor(p: Line, line?: { closed: boolean; wide: number }, holes: Line[] = []) {
    // very small land with round sides has no flat top at all
    const q = (p.length ? p : [[0, 0]]).map((a) => [even((a[0] + SPAN) * FINE), even((a[1] + SPAN) * FINE)])
    const room = ROOM + (line?.wide ?? 0), xs = q.map((a) => a[0]), ys = q.map((a) => a[1])
    this.x0 = Math.min(...xs) - room
    this.y0 = Math.min(...ys) - room
    this.m = new Mask(Math.max(...xs) + room - this.x0 + 1, Math.max(...ys) + room - this.y0 + 1)
    const flat = q.flatMap((a) => [a[0] - this.x0, a[1] - this.y0])
    if (line) thick(this.m, flat, line.closed, line.wide)
    else if (p.length) fillPoly(this.m, flat)
    for (const o of holes) this.clear(o)
  }

  /** takes a shape out again */
  clear(p: Line) {
    const out = new Mask(this.m.w, this.m.h), { data } = this.m
    fillPoly(out, p.flatMap((a) => [even((a[0] + SPAN) * FINE) - this.x0, even((a[1] + SPAN) * FINE) - this.y0]))
    for (let i = 0; i < data.length; i++) if (out.data[i]) data[i] = 0
    this.away = this.around = undefined
  }

  /** the distance to the edge from every cell */
  get depths() { return (this.away ??= far(this.m.data, this.m.w, this.m.h, 1 / FINE)) }

  private at(u: number, v: number) {
    const x = u - this.x0, y = v - this.y0
    return x < 0 || y < 0 || x >= this.m.w || y >= this.m.h ? -1 : y * this.m.w + x
  }

  has(u: number, v: number) {
    const i = this.at(u, v)
    return i >= 0 && this.m.data[i] > 0
  }

  /** how many steps it is to the edge from in here */
  deep(u: number, v: number) {
    const i = this.at(u, v)
    return i < 0 ? 0 : this.depths[i]
  }

  /** in here, or not more than n cells away from it */
  close(u: number, v: number, n: number) {
    const x = u - this.x0, y = v - this.y0, { w, h } = this.m
    if (x < 0 || y < 0 || x >= w || y >= h) return false
    if (this.around?.n !== n) this.around = { n, data: grown(this.m, n) }
    return this.around.data[y * w + x] > 0
  }
  private around?: { n: number; data: Uint8Array }

  /** can a spot be in here or right next to it */
  by(u: number, v: number) { return u >= this.x0 && v >= this.y0 && u < this.x0 + this.m.w && v < this.y0 + this.m.h }
}

/** a mask that is n cells bigger on every side */
function grown({ w, h, data }: Mask, n: number): Uint8Array {
  const wide = new Uint8Array(w * h), out = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0, last = -1e9, i = y * w; x < w + n; x++) {
    if (x < w && data[i + x]) last = x
    if (x >= n && x - n < w && last >= x - 2 * n) wide[i + x - n] = 1
  }
  for (let x = 0; x < w; x++) for (let y = 0, last = -1e9; y < h + n; y++) {
    if (y < h && wide[y * w + x]) last = y
    if (y >= n && y - n < h && last >= y - 2 * n) out[(y - n) * w + x] = 1
  }
  return out
}
