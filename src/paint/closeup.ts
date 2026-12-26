// an island once more, from close up. the painter has one go at a whole island, so stairs, sand and trees come back a little bare.
// the best islands of ours went back to it piece by piece, with everything that stands in a piece by its name. nothing in here knows a browser or a server
import { cutOf, type Box, type Pic } from './piece.ts'

/** the painter takes no side over this */
const SIDE = 256
/** at least this much two squares have in common where the island goes on, and in the middle of it runs the line between them */
const LAP = 40
/** the island gets looked at in steps of this many pixels */
const STEP = 8
/** something in the water smaller than this isn't worth a square of its own */
const SPECK = 160

const blue = (a: Uint8Array, k: number, s: ArrayLike<number>) => {
  const [r, g, b] = [a[k], a[k + 1], a[k + 2]]
  return a[k + 3] < 128 || Math.abs(r - s[0]) + Math.abs(g - s[1]) + Math.abs(b - s[2]) < 46 || (b > 190 && r < 90 && g < 140)
}

/** the squares an island goes to the painter in, from the bottom left to the top right: as few as it takes, whatever shape it has. every part of it is in one of them, and never only at the edge of one while the island goes on there */
export function areas({ w, h, rgba }: Pic): Box[] {
  const side = Math.min(SIDE, w & ~3, h & ~3), sky = rgba.slice(0, 3), cols = Math.ceil(w / STEP), rows = Math.ceil(h / STEP), land = new Uint16Array(cols * rows)
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if (!blue(rgba, i * 4, sky)) land[((y / STEP) | 0) * cols + ((x / STEP) | 0)]++
  // little things that swim somewhere on their own
  const seen = new Uint8Array(land.length)
  for (let i = 0; i < land.length; i++) {
    if (seen[i] || !land[i]) continue
    const group = [i]
    let many = 0
    seen[i] = 1
    for (let n = 0; n < group.length; n++) { const c = group[n], x = c % cols; many += land[c]; for (const [on, o] of [[x > 0, c - 1], [x < cols - 1, c + 1], [true, c - cols], [true, c + cols]] as const) if (on && land[o] && !seen[o]) { seen[o] = 1; group.push(o) } }
    if (many < SPECK) for (const c of group) land[c] = 0
  }
  const all = [...land.keys()].filter((c) => land[c] > 2)
  if (!all.length) return []
  /** how far the island goes on from every spot, to the left, to the right, up and down */
  const run = [1, -1, cols, -cols].map((back) => { const out = new Uint16Array(land.length); for (const c of back > 0 ? all : [...all].reverse()) { const x = c % cols, o = c - back; out[c] = (Math.abs(back) === 1 ? (back > 0 ? x > 0 : x < cols - 1) : o >= 0 && o < land.length) && land[o] > 2 ? out[o] + 1 : 0 } return out })
  const spots = (most: number) => [...new Set([...Array.from({ length: Math.floor(most / STEP) + 1 }, (_, i) => i * STEP), most])]
  const xs = spots(w - side), ys = spots(h - side)
  /** a spot is really in a square when it isn't at its edge, or when the island ends in there */
  const holds = (sx: number, sy: number, c: number) => {
    const x = (c % cols) * STEP, y = ((c / cols) | 0) * STEP, x1 = Math.min(w, x + STEP), y1 = Math.min(h, y + STEP)
    if (x < sx || y < sy || x1 > sx + side || y1 > sy + side) return false
    return ([[x - sx, sx > 0, run[0][c]], [sx + side - x1, sx + side < w, run[1][c]], [y - sy, sy > 0, run[2][c]], [sy + side - y1, sy + side < h, run[3][c]]] as const).every(([room, open, on]) => !open || room >= LAP / 2 || on * STEP <= room - 2)
  }
  const held = new Map<string, number[]>(), inside = (x: number, y: number) => { const key = `${x} ${y}`; let v = held.get(key); if (!v) held.set(key, (v = all.filter((c) => holds(x, y, c)))); return v }
  /** squares until nothing is left. every time one goes over the spot that lies furthest out, and the best few ways to do that go on */
  type Way = { squares: [number, number][]; left: Uint8Array; much: number }
  const cover = (first: (c: number) => number): Way | null => {
    const order = [...all].sort((a, b) => first(a) - first(b)), left = new Uint8Array(land.length)
    for (const c of all) left[c] = 1
    let ways: Way[] = [{ squares: [], left, much: all.length }]
    for (let n = 0; n < 14; n++) {
      const next: Way[] = []
      for (const way of ways) {
        const c = order.find((o) => way.left[o])!, x = (c % cols) * STEP, y = ((c / cols) | 0) * STEP, tries: { x: number; y: number; n: number }[] = []
        for (const sy of ys) if (sy <= y && sy + side >= y + Math.min(STEP, h - y)) for (const sx of xs) if (sx <= x && sx + side >= x + Math.min(STEP, w - x) && holds(sx, sy, c)) { let many = 0; for (const o of inside(sx, sy)) many += way.left[o]; tries.push({ x: sx, y: sy, n: many }) }
        for (const t of tries.sort((a, b) => b.n - a.n).slice(0, 5)) { const l = way.left.slice(); for (const o of inside(t.x, t.y)) l[o] = 0; next.push({ squares: [...way.squares, [t.x, t.y]], left: l, much: way.much - t.n }) }
      }
      if (!next.length) return null
      ways = next.sort((a, b) => a.much - b.much).slice(0, 12)
      if (!ways[0].much) return ways[0]
    }
    return null
  }
  const found = [(c: number) => c, (c: number) => -c, (c: number) => (c % cols) * rows + c / cols, (c: number) => -(c % cols) * rows - c / cols].flatMap((f) => cover(f) ?? []).sort((a, b) => a.squares.length - b.squares.length)[0]?.squares ?? [[0, 0]]
  // every square moves to where it has a lot of the island in it that no other one has, as long as nothing gets left out
  const over = (c: number, [x, y]: [number, number]) => { const a = (c % cols) * STEP, b = ((c / cols) | 0) * STEP; return a >= x && b >= y && a < x + side && b < y + side }
  for (let turn = 0; turn < 3; turn++) found.forEach((at, k) => {
    const rest = found.filter((_, j) => j !== k), others = new Set(rest.flatMap(([x, y]) => inside(x, y))), only = all.filter((c) => !others.has(c)), worth = all.map((c): [number, number] => [c, rest.some((o) => over(c, o)) ? -land[c] / 2 : land[c]])
    const much = (x: number, y: number) => { let n = 0; for (const [c, v] of worth) if (over(c, [x, y])) n += v; return n }
    let best: [number, number, number] = [at[0], at[1], -1]
    for (const y of ys) for (const x of xs) if (Math.abs(x - at[0]) < 97 && Math.abs(y - at[1]) < 97 && only.every((c) => holds(x, y, c))) { const n = much(x, y) - (Math.abs(x - at[0]) + Math.abs(y - at[1])) / 8; if (n > best[2]) best = [x, y, n] }
    found[k] = [best[0], best[1]]
  })
  const low = (y: number) => Math.round((h - y) / 96)
  return found.sort((a, b) => low(a[1]) - low(b[1]) || a[0] - b[0]).map(([x, y]): Box => [x, y, side, side])
}

/** how deep a spot lies in a square. a side of the paper is no edge */
const deep = ([x, y, wide, high]: Box, px: number, py: number, w: number, h: number) => {
  const l = px - x, r = x + wide - 1 - px, t = py - y, b = y + high - 1 - py
  return l < 0 || r < 0 || t < 0 || b < 0 ? 0 : Math.min(x > 0 ? l + 1 : 1e4, x + wide < w ? r + 1 : 1e4, y > 0 ? t + 1 : 1e4, y + high < h ? b + 1 : 1e4)
}
export interface How {
  /** squares next to it that are painted already, and the ones that still have to come. two that are painted meet in the middle of what they share */
  done?: Box[]; later?: Box[]
  /** only this thing on it is really wanted, and the rest is allowed to stay */
  thing?: Box
  /** the piece isn't new from the painter, so its light is right */
  same?: boolean
  /** somebody asked for something new, and it may stand in the water */
  asked?: boolean
}

/** what's still there of something after a pixel came off all around it and went back on. a tree is, a thin line isn't */
function opened(on: Uint8Array, w: number, h: number): Uint8Array {
  const all = (from: Uint8Array, want: number) => from.map((_, i) => { const x = i % w, y = (i / w) | 0; for (let b = Math.max(0, y - 1); b <= Math.min(h - 1, y + 1); b++) for (let a = Math.max(0, x - 1); a <= Math.min(w - 1, x + 1); a++) if (from[b * w + a] === want) return want; return 1 - want })
  return all(all(on, 0), 1)
}

/** the island with a new piece in it. where it runs into the old one the line between them goes through what looks the same in both, so nobody sees a square */
export function joined(old: Pic, piece: Pic, at: Box, { done = [], later = [], thing, same, asked }: How = {}): Pic {
  const [px, py, side, high] = at, was = cutOf(old, at).rgba, now = piece.rgba, n = side * high, sky = old.rgba.slice(0, 3)
  if (piece.w !== side || piece.h !== high) throw new Error('This piece has another size than the hole it goes into.')
  // a piece that comes back darker or yellower than it went out gets its old light back, or the island has spots
  const sum = [0, 0, 0], dry = new Uint8Array(n), next: number[] = []
  let many = 0
  const land = Uint8Array.from({ length: n }, (_, i) => (blue(now, i * 4, sky) ? 0 : 1)), thick = asked || same ? land : opened(land, side, high)
  for (let i = 0; i < n; i++) { const k = i * 4, water = blue(was, k, sky); if (!land[i] || (water && !thick[i])) continue; dry[i] = 1; if (water) continue; next.push(i); many++; for (const c of [0, 1, 2]) sum[c] += was[k + c] - now[k + c] }
  // what the painter put into the open water all by itself stays out
  const real = asked || same ? dry : new Uint8Array(n)
  if (real !== dry) { for (const i of next) real[i] = 1; for (let i = next.pop(); i !== undefined; i = next.pop()) { const x = i % side, y = (i / side) | 0; for (let b = Math.max(0, y - 1); b <= Math.min(high - 1, y + 1); b++) for (let a = Math.max(0, x - 1); a <= Math.min(side - 1, x + 1); a++) { const o = b * side + a; if (dry[o] && !real[o]) { real[o] = 1; next.push(o) } } } }
  const off = sum.map((s) => (many && !same ? (s / many) * 0.8 : 0)), fresh = new Uint8Array(n * 4)
  for (let i = 0; i < n; i++) {
    const k = i * 4
    if (now[k + 3] < 128) fresh.set(was.subarray(k, k + 4), k)
    else if (!real[i]) fresh.set([sky[0], sky[1], sky[2], 255], k)
    else for (const c of [0, 1, 2, 3]) fresh[k + c] = c === 3 ? 255 : Math.max(0, Math.min(255, Math.round(now[k + c] + off[c])))
  }
  // 1 comes in, 0 stays, and with 2 it doesn't matter, so the line goes through there
  const is = new Uint8Array(n), mine = (d: number, o: number) => (o ? (d - o) / (d + o) : 1), most = (all: Box[], x: number, y: number) => all.reduce((v, b) => Math.max(v, deep(b, x, y, old.w, old.h)), 0)
  for (let i = 0; i < n; i++) {
    const x = px + (i % side), y = py + ((i / side) | 0), d = deep(at, x, y, old.w, old.h)
    if (d <= 1) continue
    if (thing) { is[i] = x >= thing[0] - 4 && y >= thing[1] - 4 && x < thing[0] + thing[2] + 4 && y < thing[1] + thing[3] + 4 ? 1 : 2; continue }
    const a = mine(d, most(done, x, y)), b = mine(d, most(later, x, y))
    is[i] = a <= -0.5 ? 0 : a < 0.5 || b < -0.5 ? 2 : 1
  }
  // where the two look the most different it's decided first, so what's left for the line is where they look alike
  const other = (i: number) => { let d = 0; for (const o of [i, i % side < side - 1 ? i + 1 : i, i + side < n ? i + side : i]) for (const c of [0, 1, 2]) d += Math.abs(fresh[o * 4 + c] - was[o * 4 + c]); return Math.min(255, (d / 9) | 0) }
  const wait: number[][] = Array.from({ length: 256 }, () => []), out = is.slice()
  let top = 0
  const round = (i: number) => { const x = i % side; for (const [on, o] of [[x > 0, i - 1], [x < side - 1, i + 1], [i >= side, i - side], [i + side < n, i + side]] as const) if (on && out[o] === 2) { const d = other(o); wait[d].push(o * 2 + out[i]); if (d > top) top = d } }
  for (let i = 0; i < n; i++) if (is[i] !== 2) round(i)
  while (top >= 0) {
    const o = wait[top].pop()
    if (o === undefined) { top--; continue }
    if (out[o >> 1] !== 2) continue
    out[o >> 1] = o & 1
    round(o >> 1)
  }
  const rgba = Uint8Array.from(old.rgba)
  for (let i = 0; i < n; i++) if (out[i] === 1) rgba.set(fresh.subarray(i * 4, i * 4 + 4), ((py + ((i / side) | 0)) * old.w + px + (i % side)) * 4)
  return { w: old.w, h: old.h, rgba }
}
