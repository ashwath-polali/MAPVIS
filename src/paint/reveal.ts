import { blank, type Pix } from './pics.ts'

// how a painting comes in. wide strokes with nothing but its colors go over the drawing first, and narrow ones with everything in them come after that

const dice = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
interface Box { x0: number; y0: number; x1: number; y1: number }
function inked(...all: Pix[]): Box {
  const { width: w, height: h } = all[0], r = { x0: w, y0: h, x1: 0, y1: 0 }
  for (const { data } of all) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > 20) { if (x < r.x0) r.x0 = x; if (x >= r.x1) r.x1 = x + 1; if (y < r.y0) r.y0 = y; if (y >= r.y1) r.y1 = y + 1 }
  return r.x1 > r.x0 ? r : { x0: 0, y0: 0, x1: w, y1: h }
}

/** one pull of a brush. every pixel it touches gets the moment when the brush is there, when that's sooner than what it has. lay is told about every pixel, with the hair that touched it */
function stroke(at: Float32Array, w: number, h: number, x: number, y: number, dx: number, dy: number, long: number, wide: number, start: number, speed: number, bend: number, roll: () => number, lay?: (i: number, x: number, y: number, hair: number) => void) {
  const r = wide / 2, hairs = Array.from({ length: Math.ceil(wide) + 2 }, () => roll()), from = start
  for (let s = 0; s <= long; s += 1.5) {
    const turn = bend * (s / long - 0.5), ux = dx - dy * turn, uy = dy + dx * turn, n = Math.hypot(ux, uy), nx = -uy / n, ny = ux / n
    x += (ux / n) * 1.5
    y += (uy / n) * 1.5
    // it starts and ends round, and every hair has its own end
    const ends = Math.min(1, Math.sqrt(Math.min(s + 2, long - s + 2) / r)), time = from + s / speed
    for (let u = -r * ends; u <= r * ends; u += 0.7) {
      const hair = hairs[Math.round(u + r)] ?? 0.5
      if (Math.abs(u) > r * (0.74 + 0.26 * hair) || s > long * (0.82 + 0.18 * hair)) continue
      const px = Math.round(x + nx * u), py = Math.round(y + ny * u)
      if (px < 0 || py < 0 || px >= w || py >= h) continue
      const i = py * w + px, t = time + hair * 46
      if (t < at[i]) at[i] = t
      lay?.(i, x, y, hair)
    }
  }
}

/** the colors of a painting without what's in it: a small soft copy that a brush can take its color from */
function colors(p: Pix, size = 7) {
  const { width: w, height: h, data } = p, cols = Math.ceil(w / size), rows = Math.ceil(h / size), sum = new Float32Array(cols * rows * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, c = (Math.floor(y / size) * cols + Math.floor(x / size)) * 4
    if (data[i + 3] > 100) { sum[c] += data[i]; sum[c + 1] += data[i + 1]; sum[c + 2] += data[i + 2]; sum[c + 3]++ }
  }
  return (x: number, y: number): [number, number, number] | null => {
    const cx = Math.floor(x / size), cy = Math.floor(y / size)
    let r = 0, g = 0, b = 0, n = 0
    for (let a = -1; a <= 1; a++) for (let e = -1; e <= 1; e++) {
      const k = cx + a, l = cy + e
      if (k < 0 || l < 0 || k >= cols || l >= rows) continue
      const c = (l * cols + k) * 4, much = a || e ? 0.35 : 1
      r += sum[c] * much; g += sum[c + 1] * much; b += sum[c + 2] * much; n += sum[c + 3] * much
    }
    return n > 4 ? [r / n, g / n, b / n] : null
  }
}

/** which way the lines of the painting run at a spot, so a brush can follow them */
function flow(p: Pix, x: number, y: number): [number, number] {
  const { width: w, height: h, data } = p, g = (a: number, b: number) => { const i = (Math.max(0, Math.min(h - 1, b | 0)) * w + Math.max(0, Math.min(w - 1, a | 0))) * 4; return data[i] * 0.3 + data[i + 1] * 0.6 + data[i + 2] * 0.1 }
  let xx = 0, yy = 0, xy = 0
  for (let k = 0; k < 60; k++) { const a = x + ((k * 7) % 25) - 12, b = y + ((k * 11) % 23) - 11, gx = g(a + 2, b) - g(a - 2, b), gy = g(a, b + 2) - g(a, b - 2); xx += gx * gx; yy += gy * gy; xy += gx * gy }
  const t = Math.atan2(2 * xy, xx - yy) / 2 + Math.PI / 2
  return [Math.cos(t), Math.sin(t)]
}

export class Reveal {
  /** how long it takes, in milliseconds */
  readonly long: number
  private first: Float32Array
  private second: Float32Array
  private under: Uint8ClampedArray
  private from: Uint8ClampedArray
  private to: Uint8ClampedArray
  readonly now: Pix

  /** focus is the spot that gets done last, the middle of the giant thing */
  constructor(from: Pix, to: Pix, focus?: [number, number], pace = 1, seed = 11) {
    const { width: w, height: h } = to, roll = dice(seed), box = inked(from, to), wide = box.x1 - box.x0, high = box.y1 - box.y0
    this.from = from.data
    this.to = to.data
    this.now = blank(w, h)
    this.under = new Uint8ClampedArray(w * h * 4)
    this.first = new Float32Array(w * h).fill(Infinity)
    this.second = new Float32Array(w * h).fill(Infinity)

    // the first ones are wide, with one color each, and go over it from the back to the front. a pixel that was missed gets the color of its neighbors
    const color = colors(to), { under } = this, wash: { x: number; y: number; when: number }[] = []
    for (let i = 0; i < w * h; i++) if (to.data[i * 4 + 3] > 100) { const c = color(i % w, Math.floor(i / w)); if (c) under.set([...c, 255], i * 4) }
    for (let y = box.y0 - 6; y < box.y1 + 12; y += 19) for (let x = box.x0 - 6; x < box.x1 + 12; x += 27) wash.push({ x: x + roll() * 20, y: y + roll() * 14, when: (y - box.y0) / high * 0.86 + roll() * 0.14 + Math.abs(x - (box.x0 + wide / 2)) / wide * 0.1 })
    for (const s of wash.sort((a, b) => a.when - b.when)) {
      const [dx, dy] = flow(to, s.x, s.y), turn = roll() < 0.5 ? 1 : -1, long = 46 + roll() * 64, one = color(s.x, s.y), light = 0.93 + roll() * 0.16
      stroke(this.first, w, h, s.x - dx * turn * long * 0.5, s.y - dy * turn * long * 0.5, dx * turn, dy * turn, long, 24 + roll() * 13, s.when * 2500 * pace, 0.34 / pace, (roll() - 0.5) * 1.1, roll, (i, x, y, hair) => {
        if (to.data[i * 4 + 3] <= 100) return
        // most of the color is from where the brush was put down, and a little from where it is
        const c = color(x, y) ?? one, f = one ?? c, k = light * (0.92 + hair * 0.17)
        if (c && f) under.set([(f[0] * 0.6 + c[0] * 0.4) * k, (f[1] * 0.6 + c[1] * 0.4) * k, (f[2] * 0.6 + c[2] * 0.4) * k, 255], i * 4)
      })
    }
    // then the fine ones, a corner of the island after the other, and the giant thing at the end
    const [fx, fy] = focus ?? [box.x0 + wide / 2, box.y0 + high * 0.45], spots: { x: number; y: number; when: number }[] = [], near = Math.min(wide, high) * 0.24
    for (let y = box.y0; y < box.y1 + 8; y += 15) for (let x = box.x0; x < box.x1 + 8; x += 17) {
      const px = x + roll() * 13, py = y + roll() * 11, a = (Math.atan2(py - fy, px - fx) / (Math.PI * 2) + 1.3) % 1, close = Math.hypot(px - fx, (py - fy) * 1.1) < near
      spots.push({ x: px, y: py, when: close ? 0.86 + roll() * 0.14 : a * 0.8 + roll() * 0.1 })
    }
    for (const s of spots) {
      const [dx, dy] = flow(to, s.x, s.y), turn = roll() < 0.5 ? 1 : -1, long = 34 + roll() * 46
      stroke(this.second, w, h, s.x - dx * turn * long * 0.5, s.y - dy * turn * long * 0.5, dx * turn, dy * turn, long, 17 + roll() * 9, (2100 + s.when * 4500) * pace, 0.42 / pace, (roll() - 0.5) * 0.9, roll)
    }
    let last = 0
    for (let i = 0; i < w * h; i++) {
      if (this.second[i] === Infinity) this.second[i] = this.first[i] === Infinity ? 6000 * pace : this.first[i] + 3000 * pace
      if (this.first[i] > this.second[i]) this.first[i] = this.second[i]
      if (this.second[i] > last) last = this.second[i]
    }
    this.long = last + 260
  }

  /** what it looks like after that many milliseconds */
  at(t: number): Pix {
    const { first, second, under, from, to, now: { data } } = this, WET = 210
    for (let i = 0, p = 0; i < first.length; i++, p += 4) {
      const late = second[i], early = first[i], what = t >= late ? to : t >= early ? under : from, since = t >= late ? t - late : t - early
      data[p] = what[p]; data[p + 1] = what[p + 1]; data[p + 2] = what[p + 2]; data[p + 3] = what[p + 3]
      if (what !== from && since < WET && what[p + 3]) {
        const k = (1 - since / WET) * (what === to ? 0.5 : 0.34)
        data[p] += (255 - data[p]) * k; data[p + 1] += (240 - data[p + 1]) * k; data[p + 2] += (206 - data[p + 2]) * k
      }
    }
    return this.now
  }
}

/** while the painter works, soft light goes over the drawing the way a brush would */
export class Waiting {
  readonly now: Pix
  private at: Float32Array
  private from: Uint8ClampedArray
  private long = 7600
  constructor(from: Pix, seed = 5) {
    const { width: w, height: h } = from, roll = dice(seed), box = inked(from)
    this.from = from.data
    this.now = blank(w, h)
    this.at = new Float32Array(w * h).fill(Infinity)
    for (let i = 0; i < 46; i++) {
      const turn = roll() < 0.5 ? 1 : -1, x = box.x0 + roll() * (box.x1 - box.x0), y = box.y0 + roll() * (box.y1 - box.y0)
      stroke(this.at, w, h, x - turn * 60, y - 20, turn, 0.42, 110 + roll() * 60, 28 + roll() * 14, i * 150 + roll() * 200, 0.2, (roll() - 0.5) * 0.8, roll)
    }
  }
  after(t: number): Pix {
    const { at, from, now: { data }, long } = this, now = t % long
    for (let i = 0, p = 0; i < at.length; i++, p += 4) {
      const since = now - at[i], k = since > 0 && since < 1100 ? (1 - since / 1100) * 0.46 : 0
      data[p] = from[p] * 0.82 + (255 - from[p] * 0.82) * k; data[p + 1] = from[p + 1] * 0.84 + (238 - from[p + 1] * 0.84) * k; data[p + 2] = from[p + 2] * 0.9 + (200 - from[p + 2] * 0.9) * k; data[p + 3] = from[p + 3]
    }
    return this.now
  }
}
