import type { Block } from '../plan.ts'
import { LIQUIDS } from '../nature.ts'
import type { Rgb } from './colors.ts'
import { COLORS, DEEP, WATER, Wrong, color, mix } from './colors.ts'
import { far } from './far.ts'
import { FINE, Flat, SPAN, cell } from './flat.ts'
import type { Named } from './ground.ts'
import { outlineOf } from './ground.ts'
import type { Floor } from './joins.ts'
import type { Line, Pt } from './lines.ts'
import { curve, middle } from './lines.ts'
import { cellsOf } from '../art.ts'
import { findOnGround } from '../things/onside.ts'
import { patternOf } from './pattern.ts'
import type { Sheet } from './sheet.ts'
import { FALL, LIP, WALK, WET } from './sheet.ts'
import type { Rect } from './space.ts'
import { PAPER, SIDE, STEP, TOP, atX, atY, both, nothing, wider } from './space.ts'

/** everything about one block that lies on the ground, ready to be painted on any part of the paper */
export interface Lay {
  b: Named
  /** the height of the floor it stays on. a stream runs over all of them */
  h: number
  where: Rect
  on: Flat
  paint(t: Tile): void
  /** it runs down over every edge it reaches, and h is where it starts */
  falls?: boolean
  /** only a warm light on the ground. nobody can click on it */
  glow?: boolean
}

/** one pixel of ground while something gets painted on it */
export interface Tile { s: Sheet; p: number; u: number; v: number; part: number; link: boolean; fine: number; /** how high it lies */ h: number }

function rectOf(p: Line, lo: number, hi: number): Rect {
  const xs = p.map((q) => atX(q[0], q[1])), ys = p.map((q) => atY(q[0], q[1]))
  return wider({ x0: Math.floor(Math.min(...xs)), y0: Math.floor(Math.min(...ys) - hi * STEP), x1: Math.ceil(Math.max(...xs)), y1: Math.ceil(Math.max(...ys) - lo * STEP) }, 9)
}

const dye = (s: Sheet, p: number, c: Rgb) => {
  s.rgb[3 * p] = c[0]
  s.rgb[3 * p + 1] = c[1]
  s.rgb[3 * p + 2] = c[2]
}

/** the height of the floor something lies on. NaN when it runs over all of them */
export function levelOf(b: Named, floor: Floor) {
  if (b.kind === 'stream' || b.kind === 'closed') return NaN
  const p = b.along ? b.along[0] : b.kind === 'line' ? outlineOf(b)[0] : middle(outlineOf(b)), h = b.h ?? floor(p[0], p[1])
  if (h === null) throw new Wrong(`${b.name} starts where there is no ground`)
  return h
}

/** the three colors of what runs or lies here, and the edge round it */
export function liquidOf(b: Block) {
  const q = LIQUIDS[b.of ?? 'water'] ?? LIQUIDS.water, own = b.color ? color(b.color) : null
  const [light, one, dark]: Rgb[] = own ? [mix(own, [255, 250, 230], 0.5), own, mix(own, [40, 40, 80], 0.32)] : b.of === undefined || b.of === 'water' ? [WATER[0], WATER[1], WATER[2]] : q.colors.map((c) => color(c))
  return { light, one, dark, rim: q.rim ? color(q.rim) : null, shines: !!q.shines, still: !!q.still }
}

/** the banks of a river. they come closer and go further apart, never far enough that somebody gets wet feet */
function banks(p: Line, w: number, more = 0): Line {
  const n = p.length, out = p.map((_, i): Pt => { const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)], x = b[1] - a[1], y = a[0] - b[0], long = Math.hypot(x, y) || 1; return [x / long, y / long] })
  const wave = (i: number, k: number) => 1 - Math.min(0.24, 0.5 / w) * (0.5 + 0.5 * Math.sin(p[i][0] * 0.9 * k + p[i][1] * 1.3 + k * 2)), side = (k: 1 | -1) => p.map((q, i): Pt => { const r = (w / 2) * wave(i, k) + more / 2; return [q[0] + out[i][0] * r * k, q[1] + out[i][1] * r * k] })
  return [...side(1), ...side(-1).reverse()]
}

/** which strand of a wide fall a column of pixels is in: 1 is light and 0 dark. they are five to nine pixels wide */
function strand(x: number) {
  const n = Math.floor((x + 2.2 * Math.sin(x * 0.23)) / 7), v = Math.abs(Math.sin(n * 91.7 + 3.1) * 4375.5)
  return v - Math.floor(v) < 0.56 ? 0.8 : v - Math.floor(v) < 0.86 ? 0.3 : 0.1
}
/** water that comes down over an edge: a few strands next to each other, and foam at its foot. ice hangs in points */
function falling(s: Sheet, p: number, across: number, q: ReturnType<typeof liquidOf>, h: number) {
  const x = p % PAPER.w, low = (k: number) => { const i = p + k * PAPER.w; return i >= s.part.length || s.part[i] !== SIDE }
  const drop = q.still ? 5 + ((x * 7) % 5) : 3 + ((x * 5) % 3)
  let foot = h < 0.5
  for (let k = 1; k <= drop && !foot; k++) foot = low(k)
  dye(s, p, foot ? (q.still ? mix(q.light, [255, 255, 255], 0.5) : mix(q.light, [255, 250, 236], 0.55)) : across > 0.5 ? q.light : across > 0.2 ? q.one : mix(q.one, q.dark, 0.5))
}

/** the light that something throws on the ground round it, in two clear tones */
const WARM: Rgb = [255, 196, 112]
export function glowOf(b: Named, p: Line, h: number, wide: number, warm: Rgb = WARM, much = 1): Lay {
  const m = new Flat(p), one = Math.min(0.5, 0.36 * much), two = Math.min(0.3, 0.18 * much)
  return {
    b, h, where: rectOf(p, h - 0.5, h + 3), on: m, falls: true, glow: true,
    paint: ({ s, p, u, v, part, h: at }) => {
      if (s.flag[p] & (WET | FALL) || at < h - 3 || !m.has(u, v)) return
      const k = m.deep(u, v) > wide * 0.5 ? one : two, l = part === SIDE ? k * 0.9 : k
      dye(s, p, [s.rgb[3 * p] + (warm[0] - s.rgb[3 * p]) * l, s.rgb[3 * p + 1] + (warm[1] - s.rgb[3 * p + 1]) * l, s.rgb[3 * p + 2] + (warm[2] - s.rgb[3 * p + 2]) * l])
    },
  }
}
/** an outline, so many steps further out */
export function outer(p: Line, by: number): Line {
  const n = p.length
  return p.map((q, i) => { const a = p[(i + n - 1) % n], b = p[(i + 1) % n], x = b[1] - a[1], y = a[0] - b[0], long = Math.hypot(x, y) || 1; return [q[0] + (x / long) * by, q[1] + (y / long) * by] })
}

export function layOf(b: Named, h: number): Lay {
  const f = Math.fround
  if (b.kind === 'stream') {
    if (!b.along) throw new Wrong(`${b.name} needs an along, the line the water runs on`)
    const w = b.wide ?? 1.6, p = curve(b.along, false), m = new Flat(banks(p, w)), side = banks(p, w, 0.8), bank = new Flat(side), q = liquidOf(b), edge = q.rim ?? ([164, 124, 104] as Rgb)
    const shore = f(0.22), middle_ = f(w * 0.34), pale = mix(q.one, q.light, 0.45)
    return {
      b, h: NaN, where: rectOf(side, -1, 40), on: bank,
      paint: ({ s, p, u, v, part, link, h, fine }) => {
        if (link || !bank.has(u, v)) return
        const wet = m.has(u, v), deep = wet ? m.deep(u, v) : 0
        if (part === TOP) {
          dye(s, p, wet ? (deep > middle_ ? (q.still && fine > 0.5 ? q.light : pale) : deep < shore ? q.dark : q.one) : edge)
          s.flag[p] = (s.flag[p] & ~WALK) | (wet ? WET : 0)
        } else if (part === SIDE && wet) {
          const k = deep / (w / 2)
          falling(s, p, w > 3.4 ? strand(p % PAPER.w) : k > 0.56 ? 0.8 : k > 0.38 ? 0.3 : k > 0.14 ? 0.7 : 0.1, q, h)
          s.flag[p] |= FALL
        }
      },
    }
  }
  if (b.kind === 'line') {
    const open = b.along ? (b.soft ? curve(b.along, false) : b.along) : null, p = open ?? outlineOf(b)
    const m = new Flat(p, { closed: open ? b.closed ?? false : true, wide: Math.max(2, Math.trunc((b.wide ?? 0.2) * 16)) }), c = color(b.color ?? 'white')
    return { b, h, where: rectOf(p, h, h), on: m, paint: ({ s, p, u, v }) => void (m.has(u, v) && dye(s, p, c)) }
  }
  const p = outlineOf(b, b.kind === 'pool'), m = new Flat(p)
  if (b.kind === 'closed') return { b, h: NaN, where: rectOf(p, -1, 40), on: m, paint: ({ s, p, u, v, part }) => void (part === TOP && m.has(u, v) && (s.flag[p] &= ~WALK)) }
  const where = rectOf(p, h, h)
  if (b.kind === 'path') {
    const c = color(b.color ?? [240, 204, 160]), dark = mix(c, [130, 92, 92], 0.3), edge = f(0.22), walk = b.walk ?? true
    return {
      b, h, where, on: m,
      paint: ({ s, p, u, v }) => {
        if (!m.has(u, v)) return
        dye(s, p, m.deep(u, v) < edge ? dark : c)
        s.flag[p] = (s.flag[p] & ~LIP) | (walk ? WALK : 0)
      },
    }
  }
  if (b.kind === 'patch' && b.box && b.art?.top) {
    // a drawing on the ground. where nobody drew anything the ground stays, and a click goes to what's under it
    const [x0, y0, x1, y1] = b.box, art = b.art.top, cells = cellsOf(art), dyes = art.colors.map((c) => color(c)), base = b.color ? color(b.color) : null, find = findOnGround([Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)], h)(art.w, art.h, true), of = (px: number, py: number) => { const k = find(px, py, 0); return k < 0 ? 0 : cells[k] }
    const on = base ? m : (Object.assign(Object.create(m), { has: (u: number, v: number) => { const x = (u + 0.5) / FINE - SPAN, y = (v + 0.5) / FINE - SPAN; return of(Math.floor(PAPER.cx + (x - y) * STEP), Math.floor(PAPER.cy + ((x + y) * STEP) / 2 - h * STEP)) > 0 } }) as Flat)
    return {
      b, h, where, on,
      paint: ({ s, p, u, v }) => {
        const c = of(p % PAPER.w, Math.floor(p / PAPER.w)), to = c ? dyes[c - 1] : base && m.has(u, v) ? base : null
        if (to) dye(s, p, to)
      },
    }
  }
  if (b.kind === 'patch') {
    const c = color(b.color ?? 'terracotta'), c2 = color(b.color2 ?? 'white'), field = patternOf(b, p)
    return {
      b, h, where, on: m,
      paint: ({ s, p, u, v }) => {
        if (!m.has(u, v)) return
        dye(s, p, field?.((u + 0.5) / FINE - SPAN, (v + 0.5) / FINE - SPAN, m.deep(u, v))[2] ? c2 : c)
        if (b.walk !== undefined) s.flag[p] = (s.flag[p] & ~WALK) | (b.walk ? WALK : 0)
      },
    }
  }
  const q = liquidOf(b), { one, dark, light } = q, rim = q.rim ?? mix(COLORS.stone, [255, 236, 200], 0.3), shore = f(0.3), deepest = f(0.9), k6 = f(q.shines ? 0.35 : 0.6)
  return {
    b, h, where: { ...where, y1: Math.min(PAPER.h, where.y1 + Math.ceil((h + 1) * STEP)) }, on: m, falls: true,
    paint: ({ s, p, u, v, fine, part, h: at }) => {
      if (part === SIDE) {
        if (!m.has(u, v)) return
        falling(s, p, m.deep(u, v) < 0.18 ? 0.1 : strand(p % PAPER.w), q, at)
        s.flag[p] |= FALL
      } else if (m.has(u, v)) {
        const deep = m.deep(u, v)
        dye(s, p, deep > deepest && fine > k6 ? light : deep < shore ? dark : one)
        s.flag[p] = (s.flag[p] & ~WALK) | WET
      } else if (m.close(u, v, 4)) {
        dye(s, p, rim)
        s.flag[p] &= ~WALK
      }
    },
  }
}

/** paints what lies on the ground, and the dark line where rock and water meet */
export function layAll(s: Sheet, r: Rect, lays: Lay[], links: Set<number>, fine: Float32Array, sand = -1) {
  const t: Tile = { s, p: 0, u: 0, v: 0, part: 0, link: false, fine: 0, h: 0 }
  for (const lay of lays) {
    const q = both(r, lay.where), all = Number.isNaN(lay.h)
    for (let y = q.y0; y < q.y1; y++) {
      const down = (y + 0.5 - PAPER.cy) / STEP
      for (let x = q.x0; x < q.x1; x++) {
        const p = y * PAPER.w + x, part = s.part[p]
        if (part !== TOP && !((all || lay.falls) && part === SIDE && s.who[p] !== sand)) continue
        const near = s.near[p], k = ((near + down) * 2) / 3, h = near - k
        if (!all && (part === SIDE ? h > lay.h + (lay.glow ? 3 : 0.3) : Math.abs(h - lay.h) >= 0.3)) continue
        const a = (x + 0.5 - PAPER.cx) / STEP, u = cell((k + a) / 2), v = cell((k - a) / 2)
        if (!lay.on.by(u, v)) continue
        t.p = p
        t.h = h
        t.part = part
        t.u = u
        t.v = v
        t.link = links.has(s.who[p])
        t.fine = fine[(Math.floor(t.v / 3) % 512) * 512 + (Math.floor(t.u / 3) % 512)]
        lay.paint(t)
      }
    }
  }
}

export function waterline(s: Sheet, r: Rect) {
  const dim = Math.fround(0.8), low: number[] = []
  let q = nothing()
  for (let y = r.y0; y < r.y1; y++) {
    const v = (y + 0.5 - PAPER.cy) / STEP
    for (let x = r.x0, p = y * PAPER.w + x; x < r.x1; x++, p++) {
      const part = s.part[p]
      if (part !== SIDE && part !== TOP) continue
      const h = s.near[p] - ((s.near[p] + v) * 2) / 3
      if (part === SIDE) {
        if (h < 0.5 && !(s.flag[p] & FALL)) dye(s, p, DEEP)
      } else if (h < 0.4) {
        low.push(p)
        q = { x0: Math.min(q.x0, x), y0: Math.min(q.y0, y), x1: Math.max(q.x1, x + 1), y1: y + 1 }
      }
    }
  }
  if (!low.length) return
  // only sand can be this low, so the rest doesn't have to know how far the water is
  q = wider(q, 8)
  const w = q.x1 - q.x0, h = q.y1 - q.y0, on = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) on[y * w + x] = s.part[(y + q.y0) * PAPER.w + x + q.x0] ? 1 : 0
  const off = far(on, w, h)
  for (const p of low) if (off[(Math.floor(p / PAPER.w) - q.y0) * w + (p % PAPER.w) - q.x0] < 5) for (let z = 0; z < 3; z++) s.rgb[3 * p + z] *= dim
}
