import type { Rgb, Shades } from './colors.ts'
import { color, isShades, mix, shades } from './colors.ts'
import type { Look, OnPlane } from '../things/onside.ts'
import type { Line } from './lines.ts'
import { oval, roundTheSameWay } from './lines.ts'
import { mark, mask, slope } from './plane.ts'
import type { Rect } from './space.ts'
import { AWAY, PAPER, STEP, SUN, THING, TOP, atX, atY, nothing } from './space.ts'

export type P3 = readonly number[]
type Paint = string | Rgb | Shades

export interface Sprite extends Rect {
  near: Float32Array
  rgb: Float32Array
  sunny: Float32Array
  part: Uint8Array
  /** 1 keeps out of the shade, 2 may win against something just as close */
  how: Uint8Array
  /** every flat shape that throws a shadow, as x, y, h, x, y, h */
  casts: number[][]
}

export const smooth = (lo: number, hi: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo)))
  return t * t * (3 - 2 * t)
}
/** one flat side of a thing, written down while it gets drawn */
export interface Traced { p: P3[]; n: [number, number, number]; id?: string; part: number }

const plane = [0, 0, 0], box = [0, 0, 0, 0]
const FACE = Math.fround(1e-3), CARD = Math.fround(-4e-3)

/** draws flat shapes on its own sheet, and hands the finished thing over with take() */
export class Pen {
  private near = new Float32Array(PAPER.w * PAPER.h).fill(-1e6)
  private rgb = new Float32Array(PAPER.w * PAPER.h * 3)
  private sunny = new Float32Array(PAPER.w * PAPER.h)
  private part = new Uint8Array(PAPER.w * PAPER.h)
  private how = new Uint8Array(PAPER.w * PAPER.h)
  private used = nothing()
  private casts: number[][] = []
  /** while this is a list, every face goes on it, and a pixel gets the number of its face and not a color */
  trace: Traced[] | null = null
  /** only the sides that look away from us, the way somebody sees them who is inside */
  inside = false
  /** which part of a thing gets drawn right now */
  piece = -1
  /** drawings for everything that lies in one plane */
  looks: OnPlane[] = []
  /** every color the way somebody picked it, without any light on it */
  flat = false
  private number = -1

  /** the next pixels belong to a face with this number */
  counts(face: Traced | null) { this.number = face && this.trace ? this.trace.push(face) - 1 : -1 }

  belongs(face: number) { this.number = face }

  take(): Sprite {
    const { x0, y0, x1, y1 } = this.used.x1 > this.used.x0 ? this.used : { x0: 0, y0: 0, x1: 0, y1: 0 }
    const w = x1 - x0, h = y1 - y0
    const s: Sprite = { x0, y0, x1, y1, near: new Float32Array(w * h), rgb: new Float32Array(w * h * 3), sunny: new Float32Array(w * h), part: new Uint8Array(w * h), how: new Uint8Array(w * h), casts: this.casts }
    for (let y = 0; y < h; y++) {
      const from = (y + y0) * PAPER.w + x0
      s.near.set(this.near.subarray(from, from + w), y * w)
      s.rgb.set(this.rgb.subarray(from * 3, (from + w) * 3), y * w * 3)
      s.sunny.set(this.sunny.subarray(from, from + w), y * w)
      s.part.set(this.part.subarray(from, from + w), y * w)
      s.how.set(this.how.subarray(from, from + w), y * w)
      this.near.fill(-1e6, from, from + w)
      this.part.fill(0, from, from + w)
    }
    this.used = nothing()
    this.casts = []
    return s
  }

  /** a flat shape on the screen. q are its corners, d how close each corner is */
  lay(q: number[], d: number[], c: Rgb, part: number, plain: boolean, sunny = 1, loose = false, skin?: (px: number, py: number, near: number) => Rgb | null) {
    const W = PAPER.w
    if (this.trace) c = [this.number, 0, 0]
    if (!mark(q, W, PAPER.h, box)) return
    const [x0, y0, x1, y1] = box
    slope(q, d, plane)
    const [a, b, k] = plane
    let least = d[0], most = d[0]
    for (const v of d) {
      if (v < least) least = v
      if (v > most) most = v
    }
    const over = loose ? CARD : FACE, how = (plain ? 1 : 0) + (loose ? 2 : 0), w = x1 - x0, m = mask.data
    const { near, rgb, part: parts, sunny: suns, how: hows, used } = this
    if (x0 < used.x0) used.x0 = x0
    if (y0 < used.y0) used.y0 = y0
    if (x1 > used.x1) used.x1 = x1
    if (y1 > used.y1) used.y1 = y1
    for (let y = y0; y < y1; y++) {
      const row = b * (y + 0.5) + k
      let i = (y - y0) * w, p = y * W + x0
      for (let x = x0; x < x1; x++, i++, p++) {
        if (!m[i]) continue
        const v = a * (x + 0.5) + row
        const deep = Math.fround(v < least ? least : v > most ? most : v)
        if (deep <= Math.fround(near[p] + over)) continue
        const k = skin?.(x, y, v) ?? c
        near[p] = deep
        rgb[3 * p] = k[0]
        rgb[3 * p + 1] = k[1]
        rgb[3 * p + 2] = k[2]
        parts[p] = part
        hows[p] = how
        suns[p] = sunny
      }
    }
  }

  /** one pixel of something that isn't flat */
  dot(px: number, py: number, near: number, c: Rgb, part: number, plain: boolean, sunny: number) {
    if (px < 0 || py < 0 || px >= PAPER.w || py >= PAPER.h) return
    const p = py * PAPER.w + px, { used } = this
    if (near <= this.near[p]) return
    if (this.trace) c = [this.number, 0, 0]
    if (px < used.x0) used.x0 = px
    if (py < used.y0) used.y0 = py
    if (px >= used.x1) used.x1 = px + 1
    if (py >= used.y1) used.y1 = py + 1
    this.near[p] = near
    this.rgb[3 * p] = c[0]
    this.rgb[3 * p + 1] = c[1]
    this.rgb[3 * p + 2] = c[2]
    this.part[p] = part
    this.how[p] = plain ? 1 : 0
    this.sunny[p] = sunny
  }

  /** how many shadows there are so far, and only those again */
  get shadows() { return this.casts.length }
  set shadows(n: number) { this.casts.length = n }

  /** a flat shape that only throws a shadow */
  shadow(p: Line, h: number) { this.casts.push(p.flatMap((a) => [a[0], a[1], h])) }

  /** the same, but it can lean any way */
  cast(p: P3[]) { this.casts.push(p.flatMap((a) => [a[0], a[1], a[2]])) }

  tone(paint: Paint, nz: number, sun: number): Rgb {
    const [top, lit, dim] = isShades(paint) ? paint : shades(paint)
    if (this.flat) return lit
    const k = smooth(-0.16, 0.34, sun), up = Math.max(0, nz) ** 3 * (0.3 + 0.7 * k)
    return mix(mix(dim, lit, k), top, up)
  }

  /** one flat side of something. out is about where it faces */
  face(p: P3[], c: Paint, part = THING, out?: P3, opts: { glow?: boolean; shadow?: boolean; lift?: number; look?: Look; id?: string; /** it's one piece of something big that looks this way */ of?: P3 } = {}) {
    const n = p.length
    let nx = 0, ny = 0, nz = 0
    for (let i = 0; i < n; i++) {
      const o = p[(i + n - 1) % n], a = p[i], b = p[(i + 1) % n]
      const ax = a[0] - o[0], ay = a[1] - o[1], az = a[2] - o[2], bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2]
      nx += ay * bz - az * by
      ny += az * bx - ax * bz
      nz += ax * by - ay * bx
    }
    const long = Math.hypot(nx, ny, nz)
    if (long < 1e-6) return
    nx /= long
    ny /= long
    nz /= long
    if (out && nx * out[0] + ny * out[1] + nz * out[2] < 0) [nx, ny, nz] = [-nx, -ny, -nz]
    if (this.inside && out) [nx, ny, nz] = [-nx, -ny, -nz]
    else if (opts.shadow !== false) this.casts.push(p.flatMap((v) => [v[0], v[1], v[2]]))
    if (out && nx + ny + nz <= 0.02) return
    if (!out && nx + ny + nz < 0) [nx, ny, nz] = [-nx, -ny, -nz]
    const q: number[] = [], d: number[] = []
    for (const v of p) {
      q.push(atX(v[0], v[1]), atY(v[0], v[1], v[2]))
      d.push(v[0] + v[1] + v[2] + (opts.lift ?? 0))
    }
    if (opts.of) [nx, ny, nz] = [opts.of[0], opts.of[1], opts.of[2]]
    const sun = nx * SUN[0] + ny * SUN[1] + nz * SUN[2]
    if (this.trace) this.counts({ p, n: [nx, ny, nz], id: opts.id, part: this.piece })
    this.lay(q, d, opts.glow ? color(c as Rgb) : this.tone(c, nz, sun), part, !!opts.glow, smooth(-0.05, 0.3, sun), false, this.skinOf(p, nx, ny, nz, sun, opts))
    this.number = -1
  }

  /** what somebody drew on a face, in the light that face is in */
  private skinOf(p: P3[], nx: number, ny: number, nz: number, sun: number, { glow, look: own, lift = 0 }: { glow?: boolean; look?: Look; lift?: number }) {
    const look = own ?? this.looks.find(({ plane: { n, o } }) => nx * n[0] + ny * n[1] + nz * n[2] > 0.995 && Math.abs((p[0][0] - o[0]) * n[0] + (p[0][1] - o[1]) * n[1] + (p[0][2] - o[2]) * n[2]) < 0.06)?.look, dyed: Rgb[] = []
    if (!look || (look.faces && !look.faces(nx, ny, nz))) return undefined
    return (x: number, y: number, near: number) => {
      const c = look.at(x, y, near - lift)
      return c ? (dyed[c] ??= glow ? color(look.colors[c - 1]) : this.tone(look.colors[c - 1], nz, sun)) : null
    }
  }

  /** a shape pulled up from z0 to z1 */
  prism(outline: Line, z0: number, z1: number, c: Paint, cap?: Paint, part = THING, top = TOP) {
    const p = roundTheSameWay(outline)
    p.forEach((a, i) => {
      const b = p[(i + 1) % p.length]
      this.face([[a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1]], c, part, [b[1] - a[1], a[0] - b[0], 0])
    })
    this.face(p.map((a) => [a[0], a[1], z1]), cap ?? c, top === TOP && part === THING ? part : top, [0, 0, 1])
  }

  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: Paint, cap?: Paint) {
    this.prism([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z0, z1, c, cap)
  }

  /** a cylinder, or a cone when r1 says so */
  drum(x: number, y: number, z0: number, z1: number, r0: number, c: Paint, r1 = r0, n = 20, cap?: Paint) {
    const low = oval(x, y, r0, r0, n), up = oval(x, y, r1, r1, n), lean = (r0 - r1) / Math.max(1e-3, z1 - z0)
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = ((i + 0.5) * 2 * Math.PI) / n
      const side = [[...low[i], z0], [...low[j], z0], [...up[j], z1], [...up[i], z1]]
      this.face(r1 > 0.02 ? side : side.slice(0, 3), c, THING, [Math.cos(a), Math.sin(a), lean])
    }
    if (r1 > 0.02) this.face(up.map((a) => [a[0], a[1], z1]), cap ?? c, THING, [0, 0, 1])
  }

  dome(x: number, y: number, z: number, r: number, h: number, c: Paint, ribs?: string | Rgb, n = 24) {
    for (let k = 0; k < 6; k++) {
      const a = ((k / 6) * Math.PI) / 2, b = (((k + 1) / 6) * Math.PI) / 2
      this.drum(x, y, z + h * Math.sin(a), z + h * Math.sin(b), r * Math.cos(a), c, k < 5 ? r * Math.cos(b) : 0, n)
    }
    for (let i = 0; i < (ribs ? 8 : 0); i++) {
      const t = ((i + 0.5) * Math.PI) / 4
      if (Math.cos(t) + Math.sin(t) <= -0.5) continue
      const at = (k: number) => {
        const a = (k / 8) * (Math.PI / 2)
        return [x + r * Math.cos(t) * Math.cos(a), y + r * Math.sin(t) * Math.cos(a), z + h * Math.sin(a)]
      }
      for (let k = 0; k < 8; k++) this.wire(at(k), at(k + 1), 1.6, ribs!, 0.15)
    }
  }

  /** z is its middle */
  ball(x: number, y: number, z: number, r: number, c: Paint, n = 20) {
    const rings = 10, tall = r * 1.22
    for (let k = 0; k < rings; k++) {
      const a = (k / rings - 0.5) * Math.PI, b = ((k + 1) / rings - 0.5) * Math.PI, m = (a + b) / 2
      const r0 = r * Math.cos(a), r1 = r * Math.cos(b), z0 = z + tall * Math.sin(a), z1 = z + tall * Math.sin(b)
      for (let i = 0; i < n; i++) {
        const t0 = (i * 2 * Math.PI) / n, t1 = ((i + 1) * 2 * Math.PI) / n, t = (t0 + t1) / 2
        const q = [
          [x + r0 * Math.cos(t0), y + r0 * Math.sin(t0), z0], [x + r0 * Math.cos(t1), y + r0 * Math.sin(t1), z0],
          [x + r1 * Math.cos(t1), y + r1 * Math.sin(t1), z1], [x + r1 * Math.cos(t0), y + r1 * Math.sin(t0), z1],
        ]
        this.face(k > 0 && k < rings - 1 ? q : k === 0 ? q.slice(1) : q.slice(0, 3), c, THING, [Math.cos(t) * Math.cos(m), Math.sin(t) * Math.cos(m), Math.sin(m)], { shadow: k === 3 || k === 6 })
      }
    }
  }

  /** a line from one spot to another, so many pixels thick */
  wire(p: P3, q: P3, thick: number, c: string | Rgb, lift = 0.1, part = THING) {
    const ax = atX(p[0], p[1]), ay = atY(p[0], p[1], p[2]), bx = atX(q[0], q[1]), by = atY(q[0], q[1], q[2])
    let dx = bx - ax, dy = by - ay
    const long = Math.hypot(dx, dy)
    if (long < 0.3) return
    const nx = ((-dy / long) * thick) / 2, ny = ((dx / long) * thick) / 2
    dx = (dx / long) * 0.3
    dy = (dy / long) * 0.3
    const s0 = p[0] + p[1] + p[2] + lift, s1 = q[0] + q[1] + q[2] + lift
    this.lay([ax + nx - dx, ay + ny - dy, bx + nx + dx, by + ny + dy, bx - nx + dx, by - ny + dy, ax - nx - dx, ay - ny - dy], [s0, s1, s1, s0], color(c), part, true)
    if (thick > 1.5) {
      const w = thick / STEP / 2.4
      for (const [u, v, k] of [[w, -w, 0], [0, 0, w]])
        this.casts.push([p[0] + u, p[1] + v, p[2] + k, q[0] + u, q[1] + v, q[2] + k, q[0] - u, q[1] - v, q[2] - k, p[0] - u, p[1] - v, p[2] - k])
    }
  }

  /** a cut out that stands at a spot and faces us. pts are pixels from its foot, y down */
  card(pts: Line, foot: P3, c: string | Rgb, lift = 0, part = THING) {
    const fx = atX(foot[0], foot[1]), fy = atY(foot[0], foot[1], foot[2]), s = foot[0] + foot[1] + foot[2] + lift
    const q: number[] = [], d: number[] = []
    for (const p of pts) {
      q.push(p[0] + fx, p[1] + fy)
      d.push(s - p[1] / STEP)
    }
    this.lay(q, d, color(c), part, true, 1, true)
  }

  blot(x: number, y: number, rx: number, ry: number, foot: P3, c: string | Rgb, lift = 0) {
    this.card(oval(x, y, rx, ry, 18), foot, c, lift)
  }

  /** something thin and upright that only throws a shadow. it stands across the sun, so it's never too thin to be seen */
  pole(x: number, y: number, low: number, high: number, w: number) {
    const a = AWAY[0] * w, b = AWAY[1] * w
    this.casts.push([x - a, y - b, low, x + a, y + b, low, x + a, y + b, high, x - a, y - b, high])
  }

  /** something round that only throws a shadow */
  shade(x: number, y: number, z: number, r: number, tall = r) {
    for (const k of [-0.6, 0, 0.6]) {
      const w = r * Math.sqrt(1 - k * k)
      this.casts.push(oval(x, y, w, w, 10).flatMap((p) => [p[0], p[1], z + tall * k]))
    }
  }
}
