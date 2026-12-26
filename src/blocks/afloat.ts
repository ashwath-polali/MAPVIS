import type { Pt } from './draw/lines.ts'
import { FALL_X, FALL_Y, HALF_MAP, MAP, U, V, D, reachOf, tone } from './draw/light.ts'
import type { Cast, Light, Sweep } from './draw/light.ts'
import { FALL, WET } from './draw/sheet.ts'
import type { Sheet } from './draw/sheet.ts'
import type { Rect } from './draw/space.ts'
import { AWAY, FINE_SUN, OVER, PAPER, STEP, SUN, TOP, around, both, isEmpty, nothing } from './draw/space.ts'
import type { Piece } from './pieces.ts'

const FACE = Math.fround(1e-3), CARD = Math.fround(-4e-3), W = PAPER.w
const ALL: Rect = { x0: 0, y0: 0, x1: PAPER.w, y1: PAPER.h }

/** the picture without the things that hang on the mouse. one is enough, because there is only one mouse */
let bare: Uint32Array | null = null

/** a piece, and a floor with everything that's painted on it */
export interface Taken { p: Piece; rgb?: Float32Array; flag?: Uint8Array }

interface Paper { sheet: Sheet; ground: Sheet; light: Light; pixels: Uint8ClampedArray }

/** what hangs on the mouse, as one picture with its own light and shadow. laying it down somewhere else takes about a thousandth of a second, however big the island is */
export class Afloat {
  /** the box it had where it was taken, and how far it went since then */
  box: Rect = nothing()
  by: Pt = [0, 0]
  private near = new Float32Array(0)
  private lit = new Uint32Array(0)
  private dark = new Uint32Array(0)
  private u = new Float32Array(0)
  private v = new Float32Array(0)
  private least = new Float32Array(0)
  private how = new Uint8Array(0)
  private cast: Cast = { x0: 0, y0: 0, x1: 0, y1: 0, near: new Float32Array(0), sweep: { ...nothing(), far: 0 } }
  private lies: Rect = nothing()
  private d: Paper

  /** the drawing has to be without these pieces already. `seen` is the ground the way it was with them, for the paths that are painted on it */
  constructor(d: Paper) {
    this.d = d
    const now = new Uint32Array(d.pixels.buffer)
    bare ??= new Uint32Array(now.length)
    bare.set(now)
  }

  /** other pieces, or the same ones after they changed. gives what's different on the paper now */
  take(pieces: Taken[]): Rect {
    for (const s = this.takes(pieces); !s.next().done; );
    return this.to(0, 0, 0)
  }
  /** the same in small steps, and only to() lays it down */
  *takes(pieces: Taken[]): Generator<void, void> {
    const box = pieces.reduce((r, { p }) => (isEmpty(p.s) ? r : around(r, p.s)), nothing()), w = Math.max(0, box.x1 - box.x0), h = Math.max(0, box.y1 - box.y0), n = w * h
    const cast = together(pieces.map(({ p }) => p.cast)), near = new Float32Array(n).fill(-1e6), lit = new Uint32Array(n), dark = new Uint32Array(n), us = new Float32Array(n), vs = new Float32Array(n), least = new Float32Array(n), hows = new Uint8Array(n), whose = new Uint16Array(n)
    const wide = cast.x1 - cast.x0, high = cast.y1 - cast.y0, seen = cast.near, { x0: cx, y0: cy } = cast, [un, ua, ub] = U, [vn, va, vb] = V, [dn, da, db] = D
    let done = 0
    for (let k = 0; k < pieces.length; k++) {
      const { s } = pieces[k].p, { part, near: z, how } = s, sw = s.x1 - s.x0
      for (let y = s.y0, i = 0; y < s.y1; y++) for (let x = s.x0, q = (y - box.y0) * w + s.x0 - box.x0; x < s.x1; x++, i++, q++) {
        if (part[i] === 0 || z[i] <= near[q] + ((how[i] & 2) !== 0 ? CARD : FACE)) continue
        near[q] = z[i]
        whose[q] = k
      }
      if ((done += sw * (s.y1 - s.y0)) > 30000) done = 0, yield
    }
    for (let k = 0; k < pieces.length; k++) {
      const { p, rgb, flag } = pieces[k], { s } = p, { part, sunny, how } = s, z = s.near, c = rgb ?? s.rgb, flags = flag ?? p.flags, floor = !!p.flags
      for (let y = s.y0, i = 0; y < s.y1; y++) {
        const down = (y + 0.5 - PAPER.cy) / STEP, u0 = down * ub + HALF_MAP, v0 = down * vb + HALF_MAP, d0 = down * db
        for (let x = s.x0, q = (y - box.y0) * w + s.x0 - box.x0; x < s.x1; x++, i++, q++) {
          if (part[i] === 0 || whose[q] !== k || near[q] !== z[i]) continue
          const a = (x + 0.5 - PAPER.cx) / STEP, m = z[i], sun = sunny[i], u = m * un + a * ua + u0, v = m * vn + a * va + v0, far = m * dn + a * da + d0 + 0.5 / (sun * sun), r = c[3 * i], g = c[3 * i + 1], b = c[3 * i + 2]
          us[q] = u
          vs[q] = v
          least[q] = far
          hows[q] = how[i] & 2
          const plain = floor ? (flags![i] & (WET | FALL)) !== 0 || (part[i] !== TOP && (how[i] & 1) !== 0) : (how[i] & 1) !== 0, l = pack(r, g, b), d = plain ? l : shaded(r, g, b, sun), cu = (u | 0) - cx, cv = (v | 0) - cy
          lit[q] = d !== l && cu >= 0 && cv >= 0 && cu < wide && cv < high && seen[cv * wide + cu] > far ? d : l
          dark[q] = d
        }
        if ((done += w) > 9000) done = 0, yield
      }
    }
    Object.assign(this, { box, cast, near, lit, dark, u: us, v: vs, least, how: hows })
  }

  /** all of it this far from where it was taken. gives what's different on the paper now */
  to(x: number, y: number, h: number): Rect {
    const { sheet, ground, light, pixels } = this.d, out = new Uint32Array(pixels.buffer), old = this.lies, ox = Math.round((x - y) * STEP), oy = Math.round(((x + y) * STEP) / 2 - h * STEP), closer = x + y + h
    const du = (x * AWAY[0] + y * AWAY[1] + h * AWAY[2]) * FINE_SUN, dv = -(x * OVER[0] + y * OVER[1] + h * OVER[2]) * FINE_SUN, dd = x * SUN[0] + y * SUN[1] + h * SUN[2]
    for (let q = old.y0; q < old.y1; q++) out.set(bare!.subarray(q * W + old.x0, q * W + old.x1), q * W + old.x0)
    this.by = [ox, oy]
    const { box, cast, near, lit, dark, u: us, v: vs, least, how: hows } = this, over = (r: Rect): Rect => (isEmpty(r) ? r : both({ x0: r.x0 + ox, y0: r.y0 + oy, x1: r.x1 + ox, y1: r.y1 + oy }, ALL))
    const sweep: Sweep = { ...cast.sweep, far: Math.max(0, cast.sweep.far + h / SUN[2]) }, falls = isEmpty(sweep) ? nothing() : over(reachOf(sweep)), mine = over(box)
    // its shadow on everything that's still there
    const { cell, deep, dim, near: sun } = light, iu = Math.round(du) + cast.x0, iv = Math.round(dv) + cast.y0, cw = cast.x1 - cast.x0, ch = cast.y1 - cast.y0
    const { sunny, who, how, part, rgb } = sheet, { who: under, flag } = ground, shade = cast.near, first = Math.max(0, iv) * MAP, last = Math.min(MAP, iv + ch) * MAP
    for (let py = falls.y0; py < falls.y1; py++) {
      // a shadow falls to one side only, so most of the box round it is empty
      const down = (py - oy - sweep.y0) / FALL_Y, low = (py - oy - sweep.y1) / FALL_Y, x0 = Math.max(falls.x0, Math.floor(sweep.x0 + ox + FALL_X * Math.min(sweep.far, Math.max(0, down)))), x1 = Math.min(falls.x1, Math.ceil(sweep.x1 + ox + FALL_X * Math.min(sweep.far, Math.max(0, low))))
      for (let px = x0, p = py * W + x0; px < x1; px++, p++) {
        const c = cell[p]
        if (c < first || c >= last || dim[p] !== 0) continue
        const v = (c / MAP) | 0, m = c - v * MAP - iu
        if (m < 0 || m >= cw) continue
        const bright = sunny[p]
        if (shade[(v - iv) * cw + m] + dd <= deep[p] + 0.5 / (bright * bright)) continue
        const flat = (how[p] & 1) !== 0
        if (who[p] === under[p] ? (flag[p] & (WET | FALL)) !== 0 || (flat && part[p] !== TOP) : flat) continue
        out[p] = shaded(rgb[3 * p], rgb[3 * p + 1], rgb[3 * p + 2], bright)
      }
    }
    // and itself, wherever nothing stands in front of it
    const w = box.x1 - box.x0
    for (let py = mine.y0; py < mine.y1; py++) for (let px = mine.x0, p = py * W + px, q = (py - oy - box.y0) * w + px - ox - box.x0; px < mine.x1; px++, p++, q++) {
      const z = near[q]
      if (z === -1e6 || z + closer <= sheet.near[p] + (hows[q] ? CARD : FACE)) continue
      const a = (us[q] + du) | 0, b = (vs[q] + dv) | 0
      out[p] = a >= 0 && b >= 0 && a < MAP && b < MAP && sun[b * MAP + a] > least[q] + dd ? dark[q] : lit[q]
    }
    this.lies = isEmpty(falls) ? mine : isEmpty(mine) ? falls : around(falls, mine)
    return isEmpty(old) ? this.lies : isEmpty(this.lies) ? old : around(old, this.lies)
  }

  /** takes it off again, so the paper is what the light knows about. gives where it was */
  off(): Rect {
    const r = this.lies, out = new Uint32Array(this.d.pixels.buffer)
    for (let q = r.y0; q < r.y1; q++) out.set(bare!.subarray(q * W + r.x0, q * W + r.x1), q * W + r.x0)
    this.lies = nothing()
    return r
  }

  /** the pixels round it, where it was taken. they lie `by` further now */
  edge(): number[] {
    // it can be gone by now, and then there's nothing to draw a line around
    if (isEmpty(this.box)) return []
    const { box, near } = this, w = box.x1 - box.x0, h = box.y1 - box.y0, out: number[] = [], ww = w + 2, on = new Uint8Array(ww * (h + 2))
    for (let y = 0, i = 0; y < h; y++) for (let x = 0, k = (y + 1) * ww + 1; x < w; x++, i++, k++) if (near[i] !== -1e6) on[k] = 1
    for (let y = 0, k = 0; y < h + 2; y++) for (let x = 0; x < ww; x++, k++) if (!on[k] && ((x > 0 && on[k - 1]) || (x < ww - 1 && on[k + 1]) || (y > 0 && on[k - ww]) || on[k + ww])) out.push((y - 1 + box.y0) * W + x - 1 + box.x0)
    return out
  }
}

const pack = (r: number, g: number, b: number) => (0xff000000 | (tone(b) << 16) | (tone(g) << 8) | tone(r)) >>> 0
/** a color where the sun doesn't get to, the same sum as in the light */
function shaded(r: number, g: number, b: number, dark: number) {
  const l = 1 - dark
  return pack(r * l + (r * 0.6 + 4) * dark, g * l + (g * 0.6 + 4) * dark, b * l + (b * 0.8 + 16) * dark)
}

/** the shadows of some things as one */
function together(all: Cast[]): Cast {
  const some = all.filter((c) => !isEmpty(c)), r = some.reduce((q, c) => around(q, c), nothing()), sweep: Sweep = { ...nothing(), far: 0 }
  for (const { sweep: q } of all) if (!isEmpty(q)) Object.assign(sweep, around(sweep, q), { far: Math.max(sweep.far, q.far) })
  if (isEmpty(r)) return { x0: 0, y0: 0, x1: 0, y1: 0, near: new Float32Array(0), sweep }
  const w = r.x1 - r.x0, near = new Float32Array(w * (r.y1 - r.y0)).fill(-1e6)
  for (const c of some) for (let y = c.y0, i = 0; y < c.y1; y++) for (let x = c.x0, p = (y - r.y0) * w + c.x0 - r.x0; x < c.x1; x++, i++, p++) if (c.near[i] > near[p]) near[p] = c.near[i]
  return { ...r, near, sweep }
}
