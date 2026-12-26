import type { Art, Cells } from './art.ts'
import { MOST_CELLS, artOf, cellsOf, fitted, quartered } from './art.ts'
import { color, mix } from './draw/colors.ts'
import type { Rgb } from './draw/colors.ts'
import { PAPER, STEP, TOP, atX, atY } from './draw/space.ts'
import type { Drawing } from './drawing.ts'
import type { Block, Part, Solid } from './plan.ts'
import { FLOORS, isFloor } from './plan.ts'
import { swellOf, isDrawn } from './things/drawn.ts'
import { kindOf, planesOf, sideOf } from './things/looks.ts'
import type { Side } from './things/onside.ts'
import { flatSide, onScreen } from './things/onside.ts'

/** a side somebody can draw on: which block, which part of it, and its name in there */
export interface Spot { block: number; part: number; id: string }
/** a side laid flat, the way somebody draws on it */
export interface Board {
  /** nothing for the ground */
  spot: Spot | null
  name: string
  w: number
  h: number
  /** what it looks like without the drawing. where there's nothing of the side it's see-through */
  back: Uint8ClampedArray<ArrayBuffer>
  cells: Cells
  colors: string[]
  /** where its upper left corner lies on the ground, and how high the ground is */
  ground?: { x: number; y: number; h: number; block: number }
  /** so many quarters it's turned, so what's up on the paper is up here too */
  quarter: number
  side: Side | null
}

/** what people call the side of something, from the way it looks */
export function called([x, y, z]: readonly number[]) {
  const k = Math.hypot(x, y, z) || 1, over = (x - y) / k
  return z / k > 0.75 ? 'top' : over > 0.35 ? 'right side' : over < -0.35 ? 'left side' : 'front'
}

/** how many quarters it has to turn so its right side points right and its top points up */
function upright({ right, up }: Side) {
  const [rx, ry] = onScreen(right), [ux, uy] = onScreen(up), ways = [[rx, ry, ux, uy], [ux, uy, -rx, -ry], [-rx, -ry, -ux, -uy], [-ux, -uy, rx, ry]].map(([a, b, c, d]) => a / Math.hypot(a, b) + (0.05 * b) / Math.hypot(a, b) - d / Math.hypot(c, d))
  return ways.reduce((best, v, i) => (v > ways[best] + 1e-6 ? i : best), 0)
}

const partOf = (b: Block, part: number): Part | undefined => (part < 0 ? undefined : b.parts?.[part])
const artAt = (b: Block, { part, id }: Pick<Spot, 'part' | 'id'>): Art | undefined => (part < 0 ? b.art : partOf(b, part)?.art)?.[id]
type Traced = NonNullable<ReturnType<Drawing['sidesAt']>>

/** the side a face belongs to */
export const spotOfFace = (t: Traced, block: number, face: number): Spot | null => {
  const f = t.faces[face]
  if (!f) return null
  return f.id ? { block, part: f.part, id: f.id } : { block, part: -1, id: kindOf(f.n) }
}
function sideAt(t: Traced, { part, id }: Spot, art?: Art): Side | null {
  if (part >= 0) return sideOf(t.b.parts![part], id, part, ...t.at, t.z, art)
  const plane = planesOf(t.faces).get(id)
  return plane ? flatSide(id, -1, plane) : null
}
/** a drawing on something round still counts when it only turned a bit */
const turned = (p: Part | undefined, art: Art) => (art.turn === undefined ? 0 : Math.abs(((((p?.turn ?? 0) - art.turn) % 360) + 540) % 360 - 180))

/** the side of a block that is under a pixel of the paper, or the one closest to us */
export function spotUnder(d: Drawing, block: number, px?: number, py?: number): Spot | null {
  const t = d.sidesAt(block)
  if (!t) return null
  const { s } = t, w = s.x1 - s.x0, x = Math.floor(px ?? -1) - s.x0, y = Math.floor(py ?? -1) - s.y0, at = (i: number) => (s.part[i] ? spotOfFace(t, block, s.rgb[3 * i]) : null)
  if (x >= 0 && y >= 0 && x < w && y < s.y1 - s.y0) {
    const hit = at(y * w + x)
    if (hit && sideAt(t, hit)) return hit
  }
  return spotsOn(d, block)[0] ?? null
}

/** every side of a block somebody can see, the biggest one first */
export function spotsOn(d: Drawing, block: number, part?: number): (Spot & { name: string; size: number })[] {
  const t = d.sidesAt(block)
  if (!t) return []
  const many = new Map<number, number>(), sides = new Map<string, Spot & { name: string; size: number }>()
  for (let i = 0; i < t.s.part.length; i++) if (t.s.part[i]) many.set(t.s.rgb[3 * i], (many.get(t.s.rgb[3 * i]) ?? 0) + 1)
  for (const [face, size] of many) {
    const spot = spotOfFace(t, block, face), key = spot && `${spot.part} ${spot.id}`
    if (!spot || (part !== undefined && spot.part !== part)) continue
    const old = sides.get(key!)
    if (old) old.size += size
    else sides.set(key!, { ...spot, name: '', size })
  }
  return [...sides.values()].filter((q) => q.size > 5).sort((a, b) => b.size - a.size).flatMap((q) => { const side = sideAt(t, q); return side ? [{ ...q, name: called(side.out) }] : [] })
}

/** lays a side flat */
export function boardOf(d: Drawing, plan: { blocks: Block[] }, spot: Spot): Board | null {
  const t = d.sidesAt(spot.block), b = plan.blocks[spot.block], own = b && artAt(b, spot), p = partOf(b, spot.part)
  if (!t || !b) return null
  const art = own && turned(p, own) < 60 ? own : undefined, side = sideAt(t, spot, art)
  if (!side) return null
  const { w, h } = side, back = new Uint8ClampedArray(w * h * 4), find = side.find(w, h), wide = t.s.x1 - t.s.x0, bare = d.plainOf(spot.block)
  // every pixel of it that somebody can see says what color its cell has
  for (let i = 0; i < t.s.part.length; i++) {
    const q = t.s.part[i] ? spotOfFace(t, spot.block, t.s.rgb[3 * i]) : null
    if (!q || q.id !== spot.id || q.part !== spot.part) continue
    if (side.plane && spot.part < 0) { const f = t.faces[t.s.rgb[3 * i]], c = f.p[0], { o, n } = side.plane; if (Math.abs((c[0] - o[0]) * n[0] + (c[1] - o[1]) * n[1] + (c[2] - o[2]) * n[2]) > 0.06) continue }
    const c = find((i % wide) + t.s.x0, Math.floor(i / wide) + t.s.y0, t.s.near[i])
    for (let k = 0; k < 3; k++) back[4 * c + k] = bare.rgb[3 * i + k]
    back[4 * c + 3] = 255
  }
  filled(back, w, h, maskOf(t, side, spot, w, h), color(p?.color ?? b.color ?? 'stone'))
  const n = upright(side), grid = art ? fitted(cellsOf(art), art.w, art.h, ...finer(art, w, h)) : new Uint8Array(w * h), [cw, ch] = art ? finer(art, w, h) : [w, h]
  const flat = cw === w && ch === h ? back : stretched(back, w, h, cw, ch)
  return { spot, name: called(side.out), w: n % 2 ? ch : cw, h: n % 2 ? cw : ch, back: turnedBack(flat, cw, ch, n), cells: quartered(grid, cw, ch, n), colors: art ? [...art.colors] : [], quarter: n, side }
}
/** a drawing keeps its cells as long as they are about as fine as the painting */
const finer = (art: Art, w: number, h: number): [number, number] => (Math.max(art.w / w, w / art.w, art.h / h, h / art.h) < 1.34 ? [art.w, art.h] : [w, h])
function turnedBack(back: Uint8ClampedArray<ArrayBuffer>, w: number, h: number, n: number) { return n ? new Uint8ClampedArray(quartered(new Int32Array(back.buffer), w, h, n).buffer as ArrayBuffer) : back }
const stretched = (back: Uint8ClampedArray<ArrayBuffer>, w: number, h: number, W: number, H: number) => {
  const from = new Int32Array(back.buffer), out = new Int32Array(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) out[y * W + x] = from[Math.floor(((y + 0.5) * h) / H) * w + Math.floor(((x + 0.5) * w) / W)]
  return new Uint8ClampedArray(out.buffer as ArrayBuffer)
}

/** which cells of a side are really there */
function maskOf(t: Traced, side: Side, { part, id }: Spot, w: number, h: number): ((x: number, y: number) => boolean) | null {
  const p = partOf(t.b, part)
  if (p && isDrawn(p)) { const swell = swellOf(p as Solid); return (x, y) => swell.at(id === 'back' ? 1 - (x + 0.5) / w : (x + 0.5) / w, 1 - (y + 0.5) / h) > 0 }
  const { plane } = side
  if (id === 'front' && (p?.shape === 'tube' || p?.shape === 'cone')) { const top = p.top ?? (p.shape === 'cone' ? 0 : 1); return (x, y) => Math.abs((x + 0.5) / w - 0.5) <= 0.5 * (1 + (top - 1) * (1 - (y + 0.5) / h)) }
  if (!plane) return null
  const { o, u, v, n } = plane, dot = (a: readonly number[], q: readonly number[]) => (a[0] - o[0]) * q[0] + (a[1] - o[1]) * q[1] + (a[2] - o[2]) * q[2]
  const all = t.faces.filter((f) => f.p.length && (part < 0 ? !f.id && kindOf(f.n) === id && Math.abs(dot(f.p[0], n)) < 0.06 : f.part === part && f.id === id)).map((f) => f.p.map((q) => [(dot(q, u) / plane.wide + 0.5) * w, (0.5 - dot(q, v) / plane.high) * h]))
  return (x, y) => all.some((q) => inside(q, x + 0.5, y + 0.5))
}
function inside(p: number[][], x: number, y: number) {
  let on = false
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > y !== p[j][1] > y && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) on = !on
  return on
}

/** closes the holes that are left, and takes away what's next to the side */
function filled(back: Uint8ClampedArray, w: number, h: number, mask: ReturnType<typeof maskOf>, base: Rgb) {
  for (let y = 0; y < h; y++) {
    let lo = w, hi = -1
    for (let x = 0; x < w; x++) if (back[4 * (y * w + x) + 3]) (lo = Math.min(lo, x)), (hi = x)
    let last = -1
    for (let x = 0; x < w; x++) {
      const i = 4 * (y * w + x), on = mask ? mask(x, y) : x >= lo && x <= hi
      if (!on) { back[i + 3] = 0; continue }
      if (back[i + 3]) { last = i; continue }
      const from = last >= 0 && i - last < 16 ? last : -1
      for (let k = 0; k < 3; k++) back[i + k] = from < 0 ? base[k] : back[from + k]
      back[i + 3] = 255
    }
  }
}

/** the block with a new drawing on that side. an empty one takes it away */
export function withBoard(b: Block, { spot, side, quarter, w, h }: Board, cells: Cells, colors: string[]): Block {
  const flat = quartered(cells, w, h, -quarter), [W, H] = quarter % 2 ? [h, w] : [w, h], art = artOf(flat, W, H, colors, side?.turn === undefined ? {} : { turn: side.turn, ...(side.tilt ? { tilt: side.tilt } : {}) }), { part, id } = spot!
  const put = <T extends Block | Part>(q: T): T => { const { art: was, ...rest } = q, { [id]: _old, ...others } = was ?? {}, now = art ? { ...others, [id]: art } : others; return (Object.keys(now).length ? { ...rest, art: now } : rest) as T }
  return part < 0 ? put(b) : { ...b, parts: b.parts!.map((p, i) => (i === part ? put(p) : p)) }
}

// the ground

/** so many cells of ground are a step */
const PER = 8
/** the ground laid flat around a spot, big enough for all of the floor somebody clicked on. `block` is a drawing that's there already */
export function groundOf(d: Drawing, x: number, y: number, h: number, block = -1): Board {
  const b = d.plan.blocks[block], old = b?.box && [Math.min(b.box[0], b.box[2]), Math.min(b.box[1], b.box[3]), Math.max(b.box[0], b.box[2]), Math.max(b.box[1], b.box[3])], floors = d.plates.filter((q) => Math.abs(q.h - h) < 0.3 && FLOORS.includes(q.b.kind)), here = floors.length ? floors : d.plates
  const all = here.flatMap((q) => q.p), big = MOST_CELLS / PER, lo = (k: 0 | 1, at: number) => Math.floor(Math.max(Math.min(...all.map((p) => p[k]), old ? old[k] : Infinity), at - big / 2)), x0 = lo(0, x), y0 = lo(1, y)
  const x1 = Math.min(x0 + big, Math.ceil(Math.max(...all.map((p) => p[0]), old ? old[2] : -Infinity))), y1 = Math.min(y0 + big, Math.ceil(Math.max(...all.map((p) => p[1]), old ? old[3] : -Infinity))), w = Math.max(1, Math.round((x1 - x0) * PER)), h_ = Math.max(1, Math.round((y1 - y0) * PER))
  const back = new Uint8ClampedArray(w * h_ * 4), cells = new Uint8Array(w * h_), { ground } = d, dark: Rgb = [40, 44, 60]
  for (let j = 0; j < h_; j++)
    for (let i = 0; i < w; i++) {
      const gx = x0 + (i + 0.5) / PER, gy = y0 + (j + 0.5) / PER, px = Math.floor(atX(gx, gy)), py = Math.floor(atY(gx, gy, h)), p = py * PAPER.w + px
      if (px < 0 || py < 0 || px >= PAPER.w || py >= PAPER.h || ground.part[p] !== TOP) continue
      const v = (py + 0.5 - PAPER.cy) / STEP, high = ground.near[p] - ((ground.near[p] + v) * 2) / 3
      if (Math.abs(high - h) > 0.3) continue
      const c = [ground.rgb[3 * p], ground.rgb[3 * p + 1], ground.rgb[3 * p + 2]] as Rgb, q = standsOn(d, gx, gy) ? mix(c, dark, 0.45) : c, k = 4 * (j * w + i)
      back[k] = q[0]; back[k + 1] = q[1]; back[k + 2] = q[2]; back[k + 3] = 255
    }
  const art = b?.art?.top
  if (old && art) {
    const ox = Math.round((old[0] - x0) * PER), oy = Math.round((old[1] - y0) * PER), ow = Math.max(1, Math.round((old[2] - old[0]) * PER)), oh = Math.max(1, Math.round((old[3] - old[1]) * PER)), was = fitted(cellsOf(art), art.w, art.h, ow, oh)
    for (let j = 0; j < oh; j++) for (let i = 0; i < ow; i++) { const X = i + ox, Y = j + oy; if (X >= 0 && Y >= 0 && X < w && Y < h_) cells[Y * w + X] = was[j * ow + i] }
  }
  return { spot: null, name: 'ground', w, h: h_, back, cells, colors: art ? [...art.colors] : [], ground: { x: x0, y: y0, h, block }, quarter: 0, side: null }
}
/** something stands on this spot of the ground */
const standsOn = (d: Drawing, x: number, y: number) => d.pieces.some((p) => p.who !== -1 && p.solid.some((q) => q.length > 2 && inside(q, x, y)))

/** what was drawn on the ground as a block, or null when there's nothing left. it's as small as the drawing */
export function onGround({ ground, w }: Board, cells: Cells, colors: string[], was?: Block): Block | null {
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1
  for (let i = 0; i < cells.length; i++) if (cells[i]) { const x = i % w, y = (i - x) / w; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
  if (x1 < 0) return null
  const W = x1 - x0 + 1, H = y1 - y0 + 1, small = new Uint8Array(W * H), { x, y } = ground!
  for (let j = 0; j < H; j++) small.set(cells.subarray((j + y0) * w + x0, (j + y0) * w + x0 + W), j * W)
  const art = artOf(small, W, H, colors)
  return art ? { ...(was ?? { kind: 'patch' }), kind: 'patch', box: [x + x0 / PER, y + y0 / PER, x + (x1 + 1) / PER, y + (y1 + 1) / PER], art: { top: art } } : null
}

/** every color the island has, the ones it uses most first */
export function colorsIn(blocks: Block[]): string[] {
  const many = new Map<string, number>(), hex = (c: unknown) => { try { const [r, g, b] = color(c as string); return `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}` } catch { return null } }
  const add = (c: unknown, n = 1) => { const q = c ? hex(c) : null; if (q) many.set(q, (many.get(q) ?? 0) + n) }
  for (const b of blocks) {
    for (const c of [b.color, b.color2, b.wall, isFloor(b) ? undefined : b.top, ...(b.colors ?? [])]) add(c)
    for (const a of Object.values(b.art ?? {})) for (const c of a.colors) add(c, 2)
    for (const p of b.parts ?? []) { for (const c of [p.color, p.cap, p.ribs]) add(c); for (const a of Object.values(p.art ?? {})) for (const c of a.colors) add(c, 2) }
  }
  return [...many].sort((a, b) => b[1] - a[1]).map(([c]) => c)
}
