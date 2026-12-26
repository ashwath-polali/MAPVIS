import { artOf, cellsOf, MOST_COLORS, type Art } from './art.ts'
import { edgeOf, pieces } from './cutout.ts'
import type { Line, Pt } from './draw/lines.ts'
import { simpler } from './pencil/figure.ts'
import type { Block, Part } from './plan.ts'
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
