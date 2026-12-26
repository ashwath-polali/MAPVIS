import type { Block } from '../plan.ts'
import { NATURAL } from '../plan.ts'
import type { Rgb } from './colors.ts'
import { COLORS, LAWNS, Wrong, cap255, color, lawnOf, mix, shades } from './colors.ts'
import type { Dice } from './dice.ts'
import { Flat, cell } from './flat.ts'
import type { Line, Pt } from './lines.ts'
import { along, curve, inside, offLine, oval, roundTheSameWay, strip } from './lines.ts'
import type { Mound } from './mound.ts'
import type { Pen, Sprite } from './pen.ts'
import { patternOf } from './pattern.ts'
import { LIP, WALK } from './sheet.ts'
import { PAPER, SIDE, STEP, TOP } from './space.ts'

export type Named = Block & { who: number; name: string }

/** the flat top of a floor. foot is where its soft sides end, and high how high they are at a spot */
export interface Plate { p: Line; h: number; b: Named; holes?: Line[]; /** sand lies round every piece of land */ more?: Line[]; foot?: Line; mound?: Mound; /** how far old sand was pushed along with the land */ by?: Pt }

/** is a spot on the flat top */
export const onTop = (q: Plate, x: number, y: number) => (inside(q.p, x, y) || !!q.more?.some((o) => inside(o, x, y))) && !q.holes?.some((o) => inside(o, x, y))
/** how high a floor is at a spot, on its soft sides too */
export const highAt = (q: Plate, x: number, y: number) => (onTop(q, x, y) ? q.h : (q.mound?.high(x, y) ?? null))

/** the outline a block asks for */
export function outlineOf(b: Block, soft = false): Line {
  if (b.box) {
    const [x0, y0, x1, y1] = b.box
    return roundTheSameWay([[x0, y0], [x1, y0], [x1, y1], [x0, y1]])
  }
  if (Array.isArray(b.round)) {
    const [cx, cy, rx, ry] = b.round
    return oval(cx, cy, rx, ry ?? rx)
  }
  if (b.along) return strip(b.soft ?? true ? curve(b.along, false) : b.along, b.wide ?? 2)
  if (b.shape) return roundTheSameWay(b.soft ?? soft ? curve(b.shape) : b.shape)
  throw new Wrong(`${b.name} needs a box, a round, a shape or an along`)
}

/** which way is out at every point of an outline */
function outward(p: Line): Line {
  const n = p.length
  return p.map((_, i) => {
    const a = p[(i + n - 1) % n], b = p[(i + 1) % n], x = b[1] - a[1], y = a[0] - b[0], long = Math.max(Math.hypot(x, y), 1e-6)
    return [x / long, y / long]
  })
}

function rough(p: Line, much: number, dice: Dice): Line {
  const n = p.length, out = outward(p), r = p.map(() => dice.normal())
  return p.map((a, i) => {
    const k = (r[(i + n - 1) % n] + r[i] * 2 + r[(i + 1) % n]) / 2.4
    return [a[0] + out[i][0] * k * much, a[1] + out[i][1] * k * much]
  })
}

/** real rock breaks in big pieces, so a few steps of the edge stand out together and the next few stand back */
function broken(p: Line, dice: Dice): Line {
  const n = p.length, out = outward(p)
  if (n < 14) return p
  const by = new Array<number>(n)
  for (let k = 0, m = 0; k < n; m++) {
    const wide = dice.integer(5, 9), end = n - k - wide < 4 ? n : k + wide, far = dice.uniform(0.12, 0.5) * (m % 2 ? -1 : 1)
    for (let i = k; i < end; i++) by[i] = far
    k = end
  }
  return p.map((a, i): Pt => [a[0] + out[i][0] * by[i], a[1] + out[i][1] * by[i]])
}

export interface Edge { p: Line; holes?: Line[] }

/** the outline of a floor, with its ragged edge when it's rock */
export function edgeOf(b: Named, dice: Dice, big = false): Edge {
  const natural = NATURAL.includes(b.kind)
  // a mountain has few big corners, so its sides are flat faces with sharp edges between them
  if (b.side === 'peak') {
    // every other corner goes out and the ones between them go in, so ridges run down from the top
    const q = along(outlineOf(b, natural), Math.max(1.8, Math.min(3.4, (b.h ?? 6) * 0.24))), out = outward(q), much = Math.min(1.3, 0.35 + q.length * 0.05), r = q.map(() => dice.uniform(0.5, 1.2))
    return { p: q.map((a, i): Pt => { const k = (i % 2 ? -0.9 : 0.8) * r[i] * much; return [a[0] + out[i][0] * k, a[1] + out[i][1] * k] }) }
  }
  const edgy = (p: Line) => (natural && (b.rough ?? !b.box) ? rough(along(p, 1.2), typeof b.rough === 'number' ? b.rough : b.side ? 0.1 : 0.3, dice) : p)
  const whole = edgy(outlineOf(b, natural)), p = big && natural && !b.box && !b.round && b.rough === undefined && !b.side && (b.kind === 'land' || b.kind === 'hill') ? broken(whole, dice) : whole
  return b.holes?.length ? { p, holes: b.holes.map((o) => edgy(roundTheSameWay(b.soft ?? natural ? curve(o) : o))) } : { p }
}

export function plateOf(b: Named, edge: Edge): Plate {
  if (b.h === undefined) throw new Wrong(`${b.name} needs an h, how high its top is above the water`)
  return { ...edge, h: b.h, b }
}

const flats = new WeakMap<Line, Flat>()
/** a floor on the flat plan. its shape often stays the same while its height changes */
function flatOf(q: Plate): Flat {
  let f = flats.get(q.p)
  if (!f) flats.set(q.p, (f = new Flat(q.p, undefined, q.holes)))
  return f
}

/** the whole foot of a floor lies on another one, and not at its edge */
export function within(q: Plate, on: Plate): boolean {
  const f = on.foot ? footed(on) : flatOf(on)
  return (q.foot ?? q.p).every(([x, y]) => f.deep(cell(x), cell(y)) > 0.2)
}
const feet = new WeakMap<Line, Flat>()
function footed(q: Plate): Flat {
  let f = feet.get(q.foot!)
  if (!f) feet.set(q.foot!, (f = new Flat(q.foot!)))
  return f
}

/** draws a floor and the sides that hold it up */
/** stairs, a dock or a bridge at the edge of a floor: from where to where, and how much room it needs */
export type Door = [Pt, Pt, number]

export function lift(pen: Pen, p: Line, h: number, b: Named, cuts: Line[], dice: Dice, seams: Line[] = [], low = 0, doors: Door[] = []) {
  // where a floor was only cut in two to get a hole into it there is no wall
  const seam = p.map((a, i) => seams.some((s) => offLine(s, a[0], a[1], true) < 0.01 && offLine(s, p[(i + 1) % p.length][0], p[(i + 1) % p.length][1], true) < 0.01))
  if (NATURAL.includes(b.kind)) {
    cliff(pen, p, h, b, p.map((q) => cuts.some((c) => offLine(c, q[0], q[1], true) < 0.04)), dice, seam, low, doors)
  } else {
    const c = shades(b.wall ?? 'stone'), light = c.map((t) => mix(t, [255, 236, 198], 0.42)) as unknown as typeof c
    p.forEach((a, i) => {
      if (seam[i]) return
      const z = p[(i + 1) % p.length], out = [z[1] - a[1], a[0] - z[0], 0]
      pen.face([[...a, -0.6], [...z, -0.6], [...z, h - 0.5], [...a, h - 0.5]], c, SIDE, out)
      pen.face([[...a, h - 0.5], [...z, h - 0.5], [...z, h], [...a, h]], light, SIDE, out)
    })
  }
  pen.face(p.map((a) => [...a, h]), COLORS.stone, TOP, [0, 0, 1], { glow: true })
}

/** rock sides in a few big faces that each have one calm color, and on some of them a ledge with a bit of the ground on it really sticks out. low is how high the ground in front of it lies */
function cliff(pen: Pen, p: Line, h: number, b: Named, straight: boolean[], dice: Dice, seam: boolean[], low = 0, doors: Door[] = []) {
  const n = p.length, out = outward(p), mass = new Array<number>(n)
  let many = 0
  for (let k = 0; k < n; many++) {
    const wide = dice.integer(5, 9), end = n - k - wide < 4 ? n : k + wide
    for (let i = k; i < end; i++) mass[i] = many
    k = end
  }
  const tall = Math.max(0.5, h - low), reach = Math.min(1.6, 0.3 + tall * 0.16)
  // one stands out and the next one stands back, so there's shade between them
  const far = dice.uniforms(0, 1, many + 1).map((v, i) => (i % 2 ? 0.1 + 0.25 * v : 0.66 + 0.34 * v) * reach), tint = dice.uniforms(0.88, 1.1, many + 1), half = dice.uniforms(0.4, 0.62, many + 1), step = dice.uniforms(0, 1, many + 1), deep = dice.uniforms(0.75, 1.35, many + 1)
  const rock = color(b.rock ?? 'rock'), lawn = lawnOf(b.top), ways = Array.from({ length: many }, (): [number, number] => [0, 0])
  mass.forEach((m, i) => { ways[m][0] += out[i][0]; ways[m][1] += out[i][1] })
  // from its upper end to its foot: how far it stands out, and how high that is. every other face has a ledge, and a high one has two
  const down = Array.from({ length: many }, (_, m): [number, number][] => {
    const ledges = tall < 2.6 ? 0 : tall > 8 ? (step[m] < 0.45 ? 2 : 1) : step[m] < 0.6 ? 1 : 0, line: [number, number][] = [[0, h]]
    let at = 0
    for (let k = 0; k < ledges; k++) {
      const z = h - tall * (ledges === 2 ? [0.3, 0.68][k] + (half[m] - 0.5) * 0.3 : half[m])
      line.push([(at += far[m] * 0.25), z], [(at += deep[m]), z])
    }
    return [...line, [at + far[m] * (ledges ? 0.4 : 1), low - 0.6], [at + far[m] * (ledges ? 0.4 : 1), -0.6]]
  })
  // next to stairs and docks the rock stays back, or it would stand in the way
  const free = p.map(([x, y]) => doors.reduce((n, [a, z, r]) => Math.min(n, Math.max(0.1, (offLine([a, z], x, y) - r) / 2.5)), 1))
  const go = (i: number, k: number): [number, number] => (straight[i] ? [p[i][0], p[i][1]] : [p[i][0] + out[i][0] * k * free[i], p[i][1] + out[i][1] * k * free[i]])
  for (let i = 0; i < n; i++) {
    if (seam[i]) continue
    const j = (i + 1) % n, m = mass[i], long = Math.hypot(...ways[m]) || 1, way = [(ways[m][0] / long) * 0.98, (ways[m][1] / long) * 0.98, 0.18]
    for (let k = 0; k + 1 < down[m].length; k++) {
      const [a, za] = down[m][k], [z, zz] = down[m][k + 1], flat = Math.abs(za - zz) < 0.01, q = [[...go(i, a), za], [...go(j, a), za], [...go(j, z), zz], [...go(i, z), zz]]
      if (flat) { pen.face(q, lawn, SIDE, [0, 0, 1], { of: [0, 0, 1] }); continue }
      const three = shades(cap255(rock.map((v) => v * tint[m] * (k ? 0.96 : 1.03)) as unknown as Rgb)), c = [three[0], three[1], mix(three[2], [74, 62, 92], 0.5)] as const
      for (const tri of [q.slice(0, 3), [q[0], q[2], q[3]]]) pen.face(tri, c, SIDE, [out[i][0], out[i][1], 0.1], { of: way })
    }
    // where two of them meet, the one that stands out further closes the gap to the other
    const o = mass[j]
    if (o === m) continue
    const zs = [...new Set([...down[m], ...down[o]].map((v) => v[1]))].sort((a, b) => b - a), at = (line: [number, number][], z: number, upper: boolean) => {
      let best = 0
      for (let k = 0; k + 1 < line.length; k++) { const [a, za] = line[k], [b, zb] = line[k + 1]; if (za >= z - 1e-6 && zb <= z + 1e-6) { const v = za - zb < 1e-6 ? (upper ? b : a) : a + ((b - a) * (za - z)) / (za - zb); if (!upper) return v; best = v } }
      return best
    }
    for (let k = 0; k + 1 < zs.length; k++) {
      const [z0, z1] = [zs[k], zs[k + 1]], q = [[...go(j, at(down[m], z0, true)), z0], [...go(j, at(down[o], z0, true)), z0], [...go(j, at(down[o], z1, false)), z1], [...go(j, at(down[m], z1, false)), z1]]
      const three = shades(cap255(rock.map((v) => v * tint[m] * 0.9) as unknown as Rgb))
      pen.face(q, [three[0], three[1], mix(three[2], [74, 62, 92], 0.5)], SIDE, undefined, {})
    }
  }
}

/** the same number for the same spot every time */
const roll = (a: number, b: number) => { let h = Math.imul(a + 101, 374761393) ^ Math.imul(b + 211, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }

/** what hangs over the edge of a cliff: a bit of the lawn, snow with icicles, or cracks that glow. a wall that somebody built gets its bricks. it goes right onto the picture of the floor, so everybody sees the same one */
export function dressed(s: Sprite, plate: Plate, edge: Hangs) {
  const { b } = plate, natural = NATURAL.includes(b.kind), w = s.x1 - s.x0, h = s.y1 - s.y0
  if (b.kind === 'beach' || (natural && plate.mound && b.side !== 'soft' && b.side !== 'round' && b.side !== 'peak')) return
  if (natural && plate.mound) return
  const lawn = lawnOf(b.top), set = (q: number, c: Rgb) => put(s, q, c), times = (q: number, k: number) => { for (let z = 0; z < 3; z++) s.rgb[3 * q + z] = Math.min(255, s.rgb[3 * q + z] * k) }
  for (let i = 0; i < w; i++) {
    const px = i + s.x0
    let rim = -1
    for (let j = 1; j < h; j++) {
      const q = j * w + i
      if (s.part[q] !== SIDE) { if (s.part[q] === TOP) rim = -1; continue }
      if (s.part[q - w] === TOP) rim = j
      if (rim < 0) continue
      const t = j - rim, lit = s.sunny[q]
      if (!natural) {
        const row = Math.floor((t - 3) / 7)
        if (t < 2) times(q, 1.08)
        else if ((t - 3) % 7 === 0 || (px + (row & 1) * 7) % 14 === 0) times(q, 0.84)
        continue
      }
      // bunches that are longer in the middle
      const n = Math.floor(px / 7), u = (px - n * 7 - 3) / 4, long = edge === 'none' ? 1 : (edge === 'ice' ? 2.4 : 2) + (1 - u * u) * 5 * roll(n, 5) * (edge === 'glow' ? 0.4 : 1)
      if (t < long) { const c = mix(lawn[2], lawn[1], lit); set(q, t > long - 1.4 ? mix(c, [52, 48, 78], 0.34) : c); continue }
      if (edge === 'ice') {
        const drop = roll(px, 9) < 0.2 ? long + 3 + 6 * roll(px, 11) : 0
        if (t < drop) set(q, t > drop - 2 ? [196, 222, 236] : [232, 244, 250])
      } else if (edge === 'glow') {
        const n = Math.floor(px / 34), from = 5 + 14 * roll(n, 21), at = n * 34 + 6 + 20 * roll(n, 22) + 2.4 * Math.sin(t * 0.42 + n) + (t - from) * (roll(n, 23) - 0.5) * 0.7
        if (roll(n, 24) < 0.62 && t > from && t < from + 12 + 22 * roll(n, 25) && Math.abs(px - at) < 0.8) set(q, t % 5 === 0 ? [214, 84, 52] : [255, 150, 66])
      }
    }
  }
  if (natural) aged(s, plate, edge, lawn)
}

/** what hangs over the edge of a cliff */
export type Hangs = 'lawn' | 'ice' | 'glow' | 'ivy' | 'layers' | 'none'

/** what years do to a cliff: cracks run down it, roots and vines hang from its edge, and there's one dark cave where it stands in the water */
function aged(s: Sprite, plate: Plate, edge: Hangs, lawn: ReturnType<typeof lawnOf>) {
  const w = s.x1 - s.x0, h = s.y1 - s.y0, rim = new Int32Array(w).fill(-1), foot = new Int32Array(w)
  const times = (q: number, k: number) => { for (let z = 0; z < 3; z++) s.rgb[3 * q + z] = Math.min(255, s.rgb[3 * q + z] * k) }
  // the lowest wall in every column is the one that somebody sees from the front
  for (let i = 0; i < w; i++) {
    let j = h - 1
    while (j >= 0 && s.part[j * w + i] !== SIDE) j--
    foot[i] = j
    while (j >= 0 && s.part[j * w + i] === SIDE) j--
    rim[i] = j + 1
  }
  const tall = (i: number) => (i < 0 || i >= w ? 0 : foot[i] - rim[i])
  const dot = (x: number, y: number, k: number) => { if (x >= 0 && x < w && y > rim[x] && y <= foot[x] && s.part[y * w + x] === SIDE) times(y * w + x, k) }
  if (edge === 'layers') for (let i = 0; i < w; i++) for (let j = rim[i] + 4; j <= foot[i]; j++) {
    // sandstone lies in layers
    const t = (foot[i] - j + 2 * Math.sin((i + s.x0) / 19)) % 17
    if (t < 1) dot(i, j, 0.8); else if (t < 5) dot(i, j, 0.93)
  }
  for (let n = Math.floor(s.x0 / 43); n * 43 < s.x1; n++) {
    // a crack starts anywhere, runs down in a few bends and gets thinner
    let x = n * 43 + Math.floor(40 * roll(n, 41)) - s.x0
    const t = tall(x)
    if (t < 26 || roll(n, 42) > 0.74) continue
    const from = rim[x] + 8 + Math.floor(t * 0.4 * roll(n, 43)), long = 9 + Math.floor(24 * roll(n, 44)), lean = roll(n, 45) - 0.5
    for (let k = 0; k < long; k++) {
      if (roll(n * 57 + k, 46) < 0.34) x += lean > 0 ? 1 : -1
      dot(x, from + k, 0.62)
      if (k < long * 0.5) dot(x + 1, from + k, 0.78)
      dot(x - 1, from + k, 1.12)
      if (k === Math.floor(long * 0.45)) for (let z = 1; z < 6; z++) dot(x + (lean > 0 ? -z : z), from + k + z, 0.68)
    }
  }
  if (edge === 'lawn' || edge === 'ivy') for (let n = Math.floor(s.x0 / 17); n * 17 < s.x1; n++) {
    const x0 = n * 17 + 2 + Math.floor(12 * roll(n, 51)) - s.x0, t = tall(x0), root = edge === 'lawn' && roll(n, 52) < 0.36
    if (t < 20 || roll(n, 53) > 0.62) continue
    const long = Math.min(t - 6, (edge === 'ivy' ? 14 : 10) + Math.floor(17 * roll(n, 54)))
    for (let k = 1; k < long; k++) {
      const x = x0 + Math.round(1.5 * Math.sin(k * 0.3 + n)), y = rim[x0] + k, q = y * w + x
      if (x < 1 || x >= w - 2 || s.part[q] !== SIDE) continue
      const lit = s.sunny[q]
      if (root) { put(s, q, mix([88, 62, 58], [150, 108, 78], lit)); if (k < long * 0.55 && s.part[q + 1] === SIDE) put(s, q + 1, [70, 50, 58]); continue }
      put(s, q, mix(lawn[2], [40, 44, 66], 0.3))
      const side = k % 6 < 3 ? -1 : 1, leaf = mix(lawn[2], lawn[k % 4 ? 1 : 0], 0.35 + 0.65 * lit)
      if (k % 3 !== 2) for (const z of k % 3 ? [1] : [1, 2]) if (s.part[q + side * z] === SIDE) put(s, q + side * z, leaf)
    }
  }
  if (plate.b.kind !== 'land' || plate.h < 5) return
  // the cave: where the wall stands high over the water and is quite straight, on the left so the dock never hides it
  const half = 11 + Math.floor(4 * roll(w, 61)), high = Math.min(27, 17 + Math.floor(plate.h * 0.9)), want = w * (0.2 + 0.24 * roll(w, 62))
  let mid = -1
  for (let i = half + 5; i < w * 0.62; i++) if (Math.abs(i - want) < Math.abs(mid - want) && tall(i) > high + 18 && tall(i - half - 4) > high + 8 && tall(i + half + 4) > high + 8 && Math.abs(foot[i + half] - foot[i - half]) < half) mid = i
  if (mid < 0) return
  const dark: Rgb = edge === 'glow' ? [74, 34, 44] : edge === 'ice' ? [58, 70, 116] : [38, 34, 56], low: Rgb = edge === 'glow' ? [255, 150, 66] : edge === 'ice' ? [150, 196, 226] : [44, 74, 92]
  for (let x = -half - 3; x <= half + 3; x++) {
    const i = mid + x, top = (r: number, u: number) => (Math.abs(x + 0.6 * Math.sin(u)) > r ? -1 : u * Math.pow(1 - Math.pow(Math.abs(x) / r, 2.2), 0.62)), inner = top(half, high), rough = top(half + 3, high + 4) + (roll(Math.floor(i / 4), 63) - 0.5) * 2
    for (let y = -2; y < high + 6; y++) {
      const q = (foot[i] - 6 - y) * w + i
      if (s.part[q] !== SIDE) continue
      if (y < inner) put(s, q, mix(low, dark, Math.min(1, Math.max(0, (y + 1) / (high * 0.45)))))
      else if (y < rough) times(q, x < 0 ? 1.16 : 0.72)
    }
  }
}

export interface Noise { wide: Float32Array; fine: Float32Array }

/** what grows or lies on top of a floor. gives the flags of its pixels, where he walks and where the edge is */
export function cover(s: Sprite, plate: Plate, noise: Noise): Uint8Array {
  const { b } = plate, w = s.x1 - s.x0, h = s.y1 - s.y0, flags = new Uint8Array(w * h), flat = flatOf(plate), f = Math.fround
  const paved = b.kind === 'plaza' || b.kind === 'quay', wood = b.top === 'wood' && !b.pattern
  const walk = b.walk ?? ['land', 'ledge', 'plaza', 'quay'].includes(b.kind) ? WALK : 0
  const lawn = paved ? LAWNS.grass : lawnOf(b.top)
  const base = typeof b.top === 'string' && b.top in LAWNS ? LAWNS[b.top][1] : color(b.top ?? 'cream')
  const stones = (c: Rgb) => [0, 0.1, 0.06, 0.16, 0].map((k, v) => mix(c, v === 1 || v === 3 ? [255, 236, 200] : [150, 110, 110], k)), slabs = stones(base), others = stones(color(b.color2 ?? 'dark')), field = paved ? patternOf(b, plate.p, b.rim ?? 0.6) : null
  const joint = mix(base, [120, 84, 92], 0.28), rim = f(b.rim ?? 0.6), curb = mix(color(b.wall ?? 'stone'), [255, 240, 206], 0.5)
  const big = b.slab ?? 3, inner = f((b.rim ?? 0.6) + 0.14), edge = f(0.34), up = f(0.45), down = f(-0.95), k8 = f(0.8), k35 = f(0.35)
  for (let j = 0; j < h; j++) {
    const v = (j + s.y0 + 0.5 - PAPER.cy) / STEP
    for (let i = 0; i < w; i++) {
      const q = j * w + i
      if (s.part[q] !== TOP && !(plate.mound && s.part[q] === SIDE)) continue
      const a = (i + s.x0 + 0.5 - PAPER.cx) / STEP, t = ((s.near[q] + v) * 2) / 3, x = (t + a) / 2, y = (t - a) / 2
      const cu = cell(x), cv = cell(y), deep = b.kind === 'beach' ? 1 : flat.deep(cu, cv)
      let c: Rgb, flag = walk
      if (paved && wood) {
        // planks of a pier
        const row = Math.floor(y / 0.62), end = Math.floor(x / 7 + (((row * 5) % 7) + 7) / 7)
        c = y / 0.62 - row < 0.16 ? joint : slabs[(((row * 3 + end) % 5) + 5) % 5]
        if (deep < Math.min(rim, 0.6)) flag |= LIP
        put(s, q, c)
      } else if (paved) {
        const sx = x / big + 0.5, sy = y / big + 0.5, [n, m, second] = field ? field(x, y, deep) : [Math.floor(sx), Math.floor(sy), false]
        const k = (((n * 7 + m * 13 + n * m) % 5) + 5) % 5
        c = !field && (Math.abs(sx - Math.round(sx)) * big < 0.07 || Math.abs(sy - Math.round(sy)) * big < 0.07) ? joint : (second ? others : slabs)[k]
        // nobody walks right at the edge, but a wide rim is floor like the rest
        if (deep < Math.min(rim, 0.6)) flag |= LIP
        if (deep < rim) c = curb
        put(s, q, c)
        if (deep >= rim && deep < inner) for (let z = 0; z < 3; z++) s.rgb[3 * q + z] *= f(0.82)
      } else {
        const at = (Math.floor(cv / 3) % 512) * 512 + (Math.floor(cu / 3) % 512)
        const k = f(f(noise.wide[at] * k8) + f(noise.fine[at] * k35))
        c = k > up ? lawn[0] : k < down ? lawn[2] : lawn[1]
        if (s.part[q] === SIDE) {
          if (b.side === 'peak') continue
          for (let z = 0; z < 3; z++) s.rgb[3 * q + z] *= c[z] / lawn[1][z]
          continue
        }
        if (b.kind !== 'beach' && deep < edge && !plate.mound) {
          flag |= LIP
          c = lawn[0]
        }
        put(s, q, c)
      }
      flags[q] = flag
    }
  }
  return flags
}

function put(s: Sprite, q: number, c: Rgb) {
  s.rgb[3 * q] = c[0]
  s.rgb[3 * q + 1] = c[1]
  s.rgb[3 * q + 2] = c[2]
}
