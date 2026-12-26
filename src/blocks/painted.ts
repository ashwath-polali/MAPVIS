import { artOf, cellsOf, MOST_COLORS, type Art } from './art.ts'
import { edgeOf, pieces } from './cutout.ts'
import { color } from './draw/colors.ts'
import type { Line, Pt } from './draw/lines.ts'
import { simpler } from './pencil/figure.ts'
import type { Block, Color, Part } from './plan.ts'
import { FACES_US, footOf, isCard, wideFor, type Card } from './things/card.ts'

// a picture from the painter becomes something that stands on the island. nothing in here knows a browser or a server

interface Seen { w: number; h: number; rgba: ArrayLike<number> }
/** how high it is at first, in steps */
export const HIGH = 8
/** no picture gets more cells than this one way, and it's as fine as what the painter sends */
const MOST = 256
/** something painted that lies loose next to the rest and is smaller than this part of it is only a stain */
const STAIN = 0.002

const fine = (v: number, by = 100) => Math.round(v * by) / by + 0
/** the only part of a block when it's a painted picture */
export const cardOf = (b: Block | undefined): Card | null => (b?.kind === 'model' && b.parts?.length === 1 && isCard(b.parts[0]) ? b.parts[0] : null)

/** every cell gets one of 52 colors. what's rare goes to the color that's closest to it */
function dyed(rgb: Uint8ClampedArray, on: Uint8Array): { cells: Uint8Array; colors: string[] } {
  const many = new Map<number, number>()
  // a picture with thousands of colors loses the ones nobody can tell apart first
  for (const cut of [0, 1, 2, 3, 4]) {
    many.clear()
    for (let i = 0; i < on.length; i++) if (on[i]) { const c = key(rgb, i, cut); many.set(c, (many.get(c) ?? 0) + 1) }
    if (many.size <= 600) { for (let i = 0; cut && i < on.length; i++) if (on[i]) { const c = key(rgb, i, cut); rgb[4 * i] = c >> 16; rgb[4 * i + 1] = (c >> 8) & 255; rgb[4 * i + 2] = c & 255 } break }
  }
  const all = [...many].map(([c, n]) => ({ c, n, to: c })), live = new Set(all), at = new Map(all.map((a) => [a.c, a])), far = (a: number, b: number) => { const r = (a >> 16) - (b >> 16), g = ((a >> 8) & 255) - ((b >> 8) & 255), l = (a & 255) - (b & 255); return 2 * r * r + 4 * g * g + 3 * l * l }
  while (live.size > MOST_COLORS) {
    // the one nobody misses: it's rare, and there's another one that looks nearly the same
    let least = Infinity, pair: [typeof all[number], typeof all[number]] | null = null
    for (const a of live) { let d = Infinity, z: typeof a | null = null; for (const b of live) if (b !== a) { const q = far(a.c, b.c); if (q < d) (d = q), (z = b) } if (z && d * a.n < least) (least = d * a.n), (pair = [a, z]) }
    const [a, z] = pair!
    a.to = z.c
    z.n += a.n
    live.delete(a)
  }
  const end = (c: number): number => { const a = at.get(c)!; return a.to === c ? c : (a.to = end(a.to)) }, colors = [...live].sort((a, b) => b.n - a.n).map((a) => a.c), number = new Map(colors.map((c, i) => [c, i + 1])), cells = new Uint8Array(on.length)
  for (let i = 0; i < on.length; i++) if (on[i]) cells[i] = number.get(end(key(rgb, i, 0)))!
  return { cells, colors: colors.map((c) => `#${c.toString(16).padStart(6, '0')}`) }
}
const key = (rgb: ArrayLike<number>, i: number, cut: number) => { const q = (v: number) => (cut ? Math.min(255, ((v >> cut) << cut) + (1 << (cut - 1))) : v); return (q(rgb[4 * i]) << 16) | (q(rgb[4 * i + 1]) << 8) | q(rgb[4 * i + 2]) }

/** the picture without the empty space around it, as cells a plan can keep */
export function artOfPicture({ w, h, rgba }: Seen): Art | null {
  const on = new Uint8Array(w * h)
  for (let i = 0; i < on.length; i++) on[i] = rgba[4 * i + 3] > 127 ? 1 : 0
  const all = pieces(on, w, h), most = all[0]?.length ?? 0
  for (const p of all) if (p.length < most * STAIN) for (const i of p) on[i] = 0
  let x0 = w, x1 = 0, y0 = h, y1 = 0
  for (let i = 0; i < on.length; i++) if (on[i]) { const x = i % w, y = (i - x) / w; if (x < x0) x0 = x; if (x >= x1) x1 = x + 1; if (y < y0) y0 = y; if (y >= y1) y1 = y + 1 }
  if (x1 - x0 < 4 || y1 - y0 < 4) return null
  const k = Math.min(1, MOST / (x1 - x0), MOST / (y1 - y0)), W = Math.max(4, Math.round((x1 - x0) * k)), H = Math.max(4, Math.round((y1 - y0) * k)), rgb = new Uint8ClampedArray(W * H * 4), there = new Uint8Array(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y0 + Math.floor((y + 0.5) / k)) * w + x0 + Math.floor((x + 0.5) / k), q = y * W + x; there[q] = on[i]; for (let c = 0; c < 4; c++) rgb[4 * q + c] = rgba[4 * i + c] }
  const { cells, colors } = dyed(rgb, there)
  return artOf(cells, W, H, colors) ?? null
}

/** its outline in a few points, from 0 to 1 across and up. only its shadow and an older page need that */
export function outlineOf(art: Art): Line {
  const { w, h } = art, cells = cellsOf(art), n = 48 / Math.max(w, h), W = Math.max(3, Math.round(w * n)), H = Math.max(3, Math.round(h * n)), small = new Uint8Array(W * H), many = new Float32Array(W * H), some = new Float32Array(W * H)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const q = Math.min(H - 1, Math.floor((y * H) / h)) * W + Math.min(W - 1, Math.floor((x * W) / w)); many[q]++; if (cells[y * w + x]) some[q]++ }
  for (let q = 0; q < small.length; q++) small[q] = some[q] * 2 >= many[q] && some[q] ? 1 : 0
  const [big] = pieces(small, W, H)
  if (!big) return [[0, 0], [1, 0], [1, 1], [0, 1]]
  const mine = new Set(big), top = Math.min(...big.map((i) => Math.floor(i / W))), left = Math.min(...big.filter((i) => Math.floor(i / W) === top).map((i) => i % W))
  const line = edgeOf((x, y) => x >= 0 && y >= 0 && x < W && y < H && mine.has(y * W + x), left, top), half = line.length >> 1
  // a line that comes back to where it began has no ends to hold on to, so each half gets simpler by itself
  const p = half > 2 ? [...simpler(line.slice(0, half + 1), 0.8).slice(0, -1), ...simpler([...line.slice(half), line[0]], 0.8).slice(0, -1)] : line
  return p.map(([x, y]): Pt => [fine(x / W, 1000), fine(1 - y / H, 1000)])
}

/** as big as it should be: high in steps, as wide as its picture says, and the spot it stands on is a third as deep as it is wide */
export function sized(art: Art, high: number): Card['size'] {
  const wide = wideFor(art, high), [a, b] = footOf(art)
  return [fine(wide), fine(Math.max(1, ((b - a) * wide) / 3)), fine(high)]
}

/** a painted picture as something that stands on the island and looks at us. nothing when there's nothing on it */
export function painted(pic: Seen, name?: string, art = artOfPicture(pic), high = HIGH, /** the words it was painted from */ words?: string): Block | null {
  if (!art) return null
  const part: Part = { shape: 'drawn', painted: words || true, flat: true, at: [0, 0, 0], size: sized(art, high), turn: FACES_US, line: outlineOf(art), color: art.colors[0], art: { front: art } }
  return { kind: 'model', ...(name ? { name } : {}), at: [0, 0], parts: [part] }
}

/** the open part of a gate: what's over the middle third of its foot stops nobody. x and y are a spot on the map */
export function inGate(b: Block, x: number, y: number): boolean {
  const p = b.through ? cardOf(b) : null
  if (!p) return false
  const [f0, f1] = footOf(p.art.front), [bx, by] = b.at as [number, number], u = ((x - bx - p.at[0] - (y - by - p.at[1])) * Math.SQRT1_2) / p.size[0] + 0.5, third = (f1 - f0) / 3
  return u > f0 + third && u < f1 - third
}

type Rgb = [number, number, number]
const PLUM: Rgb = [34, 26, 44], CREAM: Rgb = [255, 244, 214], light = ([r, g, b]: Rgb) => 0.3 * r + 0.59 * g + 0.11 * b
/** how strong a color is, and which way it goes round the wheel */
const wheel = ([r, g, b]: Rgb): [strong: number, way: number] => { const most = Math.max(r, g, b), d = most - Math.min(r, g, b); return [d, d ? (60 * (most === r ? ((g - b) / d + 6) % 6 : most === g ? (b - r) / d + 2 : (r - g) / d + 4)) % 360 : 0] }
const apart = (a: number, b: number) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d) }

/** a painted picture in light and dark shades of one color, from dark plum over that color to a bright cream. ropes, nets, windows and lights in it that are clearly another color stay the way they are. null brings its own colors back */
export function dyedCard(p: Card, to: Color | null): Card {
  const art = p.art.front, own = p.own ?? art.colors, { dyed: _d, own: _o, ...rest } = p, back = { ...rest, art: { ...p.art, front: { ...art, colors: own } } } as Card
  if (to === null) return back
  const many = own.map(() => 0)
  for (const c of cellsOf(art)) if (c) many[c - 1]++
  const all = own.map((c, i) => { const rgb = color(c).map(Math.round) as Rgb, [strong, way] = wheel(rgb); return { rgb, n: many[i], l: light(rgb), strong, way } }), mids = all.filter((c) => c.l > 45 && c.l < 215)
  // most of it is one color or a grey one, and that's what gets another one
  const votes = Array.from({ length: 24 }, (_, k) => mids.reduce((n, c) => n + (c.strong > 24 && apart(c.way, k * 15) < 26 ? c.n * Math.min(1, c.strong / 60) : 0), 0)), about = votes.indexOf(Math.max(...votes)) * 15
  // the middle of the ones that voted for it
  const his = mids.filter((c) => c.strong > 24 && apart(c.way, about) < 26), top = (about + his.reduce((n, c) => n + (((c.way - about + 540) % 360) - 180) * c.n, 0) / (his.reduce((n, c) => n + c.n, 0) || 1) + 360) % 360
  const sum = mids.reduce((n, c) => n + c.n, 0), grey = mids.reduce((n, c) => n + (c.strong <= 42 ? c.n : 0), 0) > sum * 0.55
  // a red rope on pale wood isn't far away on the wheel, but it's a lot stronger than the wood
  const usual = mids.reduce((n, c) => n + c.strong * c.n, 0) / (sum || 1)
  const other = (c: (typeof all)[number]) => (grey ? c.strong > 74 && c.l > 38 : c.strong > 58 && c.l > 34 && apart(c.way, top) > (c.strong > 100 && c.strong > usual * 1.8 ? 24 : 48)) || (c.l > 140 && c.strong > 120 && apart(c.way, top) > 28), body = all.filter((c) => !other(c)).sort((a, b) => a.l - b.l), much = body.reduce((n, c) => n + c.n, 0)
  const at = (part: number) => { let n = 0; for (const c of body) if ((n += c.n) >= much * part) return c.l; return 200 }, lo = Math.min(at(0.03), 50), hi = Math.max(at(0.97), lo + 40), main = color(to) as Rgb
  const mix = (a: Rgb, b: Rgb, k: number) => a.map((v, i) => v + (b[i] - v) * k) as Rgb, steps: [number, Rgb][] = [[0, PLUM], [0.22, mix(PLUM, main, 0.24)], [0.45, mix(PLUM, main, 0.58)], [0.72, main], [0.88, mix(main, CREAM, 0.42)], [1, mix(main, CREAM, 0.78)]]
  const shade = (l: number) => { const t = Math.max(0, Math.min(1, (l - lo) / (hi - lo))), k = Math.max(1, steps.findIndex(([s]) => t <= s)), [a, x] = steps[k - 1], [b, y] = steps[k]; return `#${mix(x, y, (t - a) / (b - a)).map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}` }
  return { ...back, own, dyed: to, art: { ...p.art, front: { ...art, colors: all.map((c, i) => (other(c) ? own[i] : shade(c.l))) } } }
}
