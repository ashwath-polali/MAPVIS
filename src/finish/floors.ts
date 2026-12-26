// the floor of the game out of two halves: python looks at the painting, and the drawing knows what Thor can walk on. what he walks on in Build is always floor here
import { floorOf } from './wrong.ts'
type Corners = [number, number][]

/** if a piece of the drawing's floor is on the painting too. the painter only took the drawing as a sketch, so there can be a cliff or bushes by now, and those have other colors than the floor python found.
 *  what somebody built over the water or up a wall never looks like the ground around it, so that always counts */
export function alike(rgba: ArrayLike<number>, py: Uint8Array, w: number, e: { whose: Uint16Array; names: { kind: string }[] }): (piece: number[]) => boolean {
  const h = py.length / w, key = (p: number) => ((rgba[p * 4] >> 4) << 8) | ((rgba[p * 4 + 1] >> 4) << 4) | (rgba[p * 4 + 2] >> 4), blue = key(0), sky = (p: number) => rgba[p * 4 + 3] < 128 || (key(p) === blue && !py[0])
  /** how much of the floor has every color, and how much of everything else in a part of the painting. a color counts for the ones next to it as well */
  const colors = (x0: number, y0: number, x1: number, y1: number) => {
    const raw = [new Float32Array(4096), new Float32Array(4096)], n = [0, 0]
    for (let y = Math.max(0, y0); y < Math.min(h, y1); y++) for (let x = Math.max(0, x0); x < Math.min(w, x1); x++) { const p = y * w + x; if (!sky(p)) { const k = py[p] ? 0 : 1; raw[k][key(p)]++; n[k]++ } }
    return { n, wide: raw.map((a, k) => { const out = new Float32Array(4096); for (let c = 0; c < 4096; c++) if (a[c]) for (let r = -1; r < 2; r++) for (let g = -1; g < 2; g++) for (let b = -1; b < 2; b++) { const x = (c >> 8) + r, y = ((c >> 4) & 15) + g, z = (c & 15) + b; if (x >= 0 && y >= 0 && z >= 0 && x < 16 && y < 16 && z < 16) out[(x << 8) | (y << 4) | z] += a[c] / n[k] } return out }) }
  }
  const all = colors(0, 0, w, h)
  if (all.n[0] < 400 || all.n[1] < 400) return () => true
  return (piece) => {
    let built = 0, x0 = w, y0 = h, x1 = 0, y1 = 0
    for (const p of piece) { const x = p % w, y = (p - x) / w; if (BUILT.has(e.names[e.whose[p] - 1]?.kind)) built++; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) }
    if (built > piece.length / 2) return true
    // it has to look like the floor of the island, and like the one right next to it. stones that are a path up there can be water down here
    const near = colors(x0 - 40, y0 - 40, x1 + 41, y1 + 41), dry = piece.filter((p) => !sky(p))
    const like = ({ wide: [is, not] }: typeof all) => dry.reduce((n, p) => { const k = key(p); return n + Math.max(-3, Math.min(3, Math.log((is[k] + 1e-4) / (not[k] + 1e-4)))) }, 0) > 0
    return dry.length > piece.length * 0.6 && like(all) && (near.n[0] < 400 || near.n[1] < 400 || like(near))
  }
}
const BUILT = new Set(['dock', 'pier', 'quay', 'bridge', 'stairs', 'ladder', 'ramp', 'model', 'house', 'tower', 'roof'])

/** python's floor with every piece of the drawing's floor it has missed as a whole, like a pier over the water, as long as it fits. what it left out along a wall stays out */
export function joined(py: Uint8Array, own: Uint8Array, w: number, h: number, fits: (piece: number[]) => boolean = () => true): Uint8Array {
  if (py.length !== own.length) return py
  const pairs = new Map<number, Map<number, number>>(), far = new Uint8Array(w * h), out = py.slice()
  for (let p = 0; p < py.length; p++) if (py[p] && own[p]) { const m = pairs.get(own[p]) ?? new Map<number, number>(); m.set(py[p], (m.get(py[p]) ?? 0) + 1); pairs.set(own[p], m) }
  const known = [...pairs].map(([v, m]): [number, number] => [v, [...m].reduce((a, b) => (b[1] > a[1] ? b : a))[0]]).sort((a, b) => a[0] - b[0])
  const level = (v: number) => {
    const i = known.findIndex(([k]) => k >= v)
    if (!known.length) return v
    if (i < 0) return known[known.length - 1][1]
    if (known[i][0] === v || i === 0) return known[i][1]
    const [a, b] = [known[i - 1], known[i]]
    return Math.round(a[1] + ((b[1] - a[1]) * (v - a[0])) / (b[0] - a[0]))
  }
  // how far it is to a pixel that isn't missing
  const gone = (p: number) => own[p] > 0 && !py[p]
  for (let p = 0; p < far.length; p++) far[p] = gone(p) ? Math.min(20, 1 + (p % w && p >= w ? Math.min(far[p - 1], far[p - w], far[p - w - 1]) : 0)) : 0
  for (let p = far.length - 1; p >= 0; p--) if (far[p]) far[p] = Math.min(far[p], 1 + (p % w < w - 1 && p < w * (h - 1) ? Math.min(far[p + 1], far[p + w], far[p + w + 1]) : 0))
  // it grows back to its edge, and never on along a thin strip. so many steps from its inside, plus one
  const seen = new Uint8Array(w * h)
  for (let s = 0; s < far.length; s++) {
    if (far[s] < 4 || seen[s]) continue
    const all = [s]
    let deep = 0
    seen[s] = 1
    for (let i = 0; i < all.length; i++) {
      const p = all[i]
      if (far[p] >= 4) deep++
      for (const q of [p - 1, p + 1, p - w, p + w]) if (q >= 0 && q < far.length && far[q] && !seen[q] && (far[q] >= 4 || seen[p] < 5)) { seen[q] = far[q] >= 4 ? 1 : seen[p] + 1; all.push(q) }
    }
    if (deep >= 40 && fits(all)) for (const p of all) out[p] = level(own[p])
  }
  return out
}

/** the height of the floor that's the nearest to a spot */
export function near(levels: Uint8Array, w: number, h: number, x: number, y: number): number {
  for (let r = 1; r < 60; r++)
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) {
      const a = Math.round(x + dx * r), b = Math.round(y + dy * r)
      if (a >= 0 && b >= 0 && a < w && b < h && levels[b * w + a]) return levels[b * w + a]
    }
  return 40
}

/** what lies on top of the floor that python found in the painting: what Thor walks on in Build, the stairs somebody pulled himself, and what he painted */
export interface Over { drawn: { levels: Uint8Array; whose: Uint16Array; names: { kind: string }[]; feet: Uint8Array } | null; paint: ArrayLike<number> | null; stairs: Record<string, Corners>; walk: Uint8Array; block: Uint8Array; start: { x: number; y: number } | null }

/** all of it together, and what somebody painted has the last word. found is what's in the painting without a single stroke, or a wall on some stairs takes everything behind them
 *  away for good. bare is how it is under the stairs he pulled, and ramped are the ones that lead somewhere */
export function whole(found: Uint8Array, w: number, h: number, { drawn, paint, stairs, walk, block, start }: Over): { levels: Uint8Array; bare: Uint8Array; ramped: Record<string, Corners> } {
  const out = drawn ? joined(found, drawn.levels, w, h, paint?.length === w * h * 4 ? alike(paint, found, w, drawn) : undefined) : found.slice(), ramped: Record<string, Corners> = {}
  if (drawn) for (let p = 0; p < out.length; p++) if (drawn.feet[p]) out[p] = 0
  const bare = out.slice()
  for (const [n, q] of Object.entries(stairs)) if (ramp(out, w, h, q)) ramped[n] = q
  for (let p = 0; p < out.length; p++) { if (block[p]) out[p] = 0; else if (walk[p] && !out[p]) out[p] = near(out, w, h, p % w, Math.floor(p / w)) }
  return { levels: swept(plugged(out, w, h, drawn, block), w, h, start, walk), bare, ramped }
}

/** the level that most of the floor next to a line has, on the side somebody walks up from */
function beside(levels: Uint8Array, w: number, h: number, a: number[], b: number[], away: number[]): number {
  const many = new Map<number, number>(), far = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / far, ny = (a[0] - b[0]) / far, side = nx * (away[0] - a[0]) + ny * (away[1] - a[1]) > 0 ? -1 : 1
  for (let k = 0.1; k < 1; k += 0.1) for (let r = 2; r < 18; r++) {
    const x = Math.round(a[0] + (b[0] - a[0]) * k + nx * side * r), y = Math.round(a[1] + (b[1] - a[1]) * k + ny * side * r), v = x >= 0 && y >= 0 && x < w && y < h ? levels[y * w + x] : 0
    if (v) { many.set(v, (many.get(v) ?? 0) + 1); break }
  }
  return [...many].sort((p, q) => q[1] - p[1])[0]?.[0] ?? 0
}
const inside = (q: Corners, x: number, y: number) => q.reduce((on, [a, b], i) => { const [c, d] = q[(i + 3) % 4]; return b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a ? !on : on }, false)

/** stairs that somebody pulled himself: they go from the floor at their top to the one at their bottom. the corners are top left, top right, bottom right and bottom left */
export function ramp(levels: Uint8Array, w: number, h: number, q: Corners): boolean {
  const top = beside(levels, w, h, q[0], q[1], q[3]) || beside(levels, w, h, q[3], q[2], q[0]), low = beside(levels, w, h, q[3], q[2], q[0]) || top
  if (!top) return false
  const off = (x: number, y: number, a: number[], b: number[]) => Math.abs((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1), xs = q.map((p) => p[0]), ys = q.map((p) => p[1])
  for (let y = Math.max(0, Math.floor(Math.min(...ys))); y <= Math.min(h - 1, Math.max(...ys)); y++) for (let x = Math.max(0, Math.floor(Math.min(...xs))); x <= Math.min(w - 1, Math.max(...xs)); x++) {
    if (!inside(q, x + 0.01, y + 0.01)) continue
    const a = off(x, y, q[0], q[1]), b = off(x, y, q[3], q[2])
    levels[y * w + x] = Math.round(top + ((low - top) * a) / (a + b || 1))
  }
  return true
}

/** how the floor looks around here without its corners and teeth: true is floor, false is none, and what stays the same isn't in it */
export function smoother(levels: Uint8Array, w: number, h: number, at: { x: number; y: number }, r: number, may: (p: number) => boolean): Map<number, boolean> {
  const out = new Map<number, boolean>(), is = (p: number) => out.get(p) ?? levels[p] > 0
  for (let n = 0; n < 3; n++) {
    const now: [number, boolean][] = []
    for (let y = Math.max(3, Math.ceil(at.y - r)); y <= Math.min(h - 4, at.y + r); y++) for (let x = Math.max(3, Math.ceil(at.x - r)); x <= Math.min(w - 4, at.x + r); x++) {
      if ((x - at.x) ** 2 + (y - at.y) ** 2 > r * r) continue
      let on = 0
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (is((y + dy) * w + x + dx)) on++
      const p = y * w + x, wants = on > 24
      if (wants !== is(p) && (!wants || may(p))) now.push([p, wants])
    }
    if (!now.length) break
    for (const [p, v] of now) out.set(p, v)
  }
  return out
}

/** one floor up to its edge, from the pixel somebody clicked. a path on it is another floor when its ground is another one */
export function floorFrom(levels: Uint8Array, w: number, h: number, x: number, y: number, ground: ArrayLike<number> = levels): number[] {
  const s = Math.round(y) * w + Math.round(x)
  if (!levels[s]) return []
  const seen = new Uint8Array(w * h), all = [s]
  seen[s] = 1
  for (let i = 0; i < all.length; i++) for (const q of [all[i] % w ? all[i] - 1 : -1, all[i] % w < w - 1 ? all[i] + 1 : -1, all[i] - w, all[i] + w]) if (q >= 0 && q < levels.length && !seen[q] && levels[q] && Math.abs(levels[q] - levels[s]) <= 2 && (ground === levels || ground[q] === ground[s])) { seen[q] = 1; all.push(q) }
  return all
}

/** what he walks on never hides him. a ramp counted as something he can stand behind, and he was gone as soon as he stepped on it */
export function inFront(plane: Uint8Array, e: { levels: Uint8Array; whose: Uint16Array; names: { kind: string }[] } | null): Uint8Array {
  if (!e || e.whose.length !== plane.length) return plane
  const on = e.names.map((n) => n.kind === 'model' || n.kind === 'pier')
  let out = plane
  for (let p = 0; p < plane.length; p++) if (plane[p] && e.levels[p] && on[e.whose[p] - 1]) { if (out === plane) out = plane.slice(); out[p] = 0 }
  return out
}

/** a few pixels that are missing in the middle of the floor. where the two halves meet there's always one, and nobody wants to press on every one of them.
 *  the foot of a thin post is no hole, he walks around it */
export function plugged(out: Uint8Array, w: number, h: number, e: { levels: Uint8Array; whose: Uint16Array } | null, wall: ArrayLike<number | boolean>): Uint8Array {
  if (!e || e.whose.length !== out.length) return out
  const floors = new Set<number>(), seen = new Uint8Array(w * h)
  for (let p = 0; p < out.length; p++) if (e.levels[p]) floors.add(e.whose[p])
  for (let s = w; s < out.length - w; s++) {
    if (out[s] || seen[s]) continue
    const all = [s]
    let ok = true
    seen[s] = 1
    for (let i = 0; i < all.length; i++) {
      const p = all[i], x = p % w
      if (x < 1 || x > w - 2 || p < w || p >= out.length - w) { ok = false; continue }
      if (wall[p] || (e.whose[p] && !floors.has(e.whose[p]))) ok = false
      for (const q of [p - 1, p + 1, p - w, p + w]) if (!out[q] && !seen[q]) { seen[q] = 1; all.push(q) }
    }
    if (!ok || all.length > 14) continue
    for (const p of all) out[p] = Math.max(out[p - 1], out[p + 1], out[p - w], out[p + w])
    // in the middle of a bigger one there was nothing next to it yet
    for (const p of all) if (!out[p]) out[p] = out[all[0]]
  }
  return out
}

/** a small bit of floor that nobody can get to, like the strip between the stairs and the wall next to them. nobody misses it, and what somebody painted himself stays */
export function swept(out: Uint8Array, w: number, h: number, start: { x: number; y: number } | null, own: ArrayLike<number | boolean>): Uint8Array {
  if (!start) return out
  const on = floorOf(out, w, h, [Math.round(start.x), Math.round(start.y)]), seen = new Uint8Array(w * h)
  if (!on.gets(Math.round(start.x), Math.round(start.y))) return out
  for (let s = 0; s < out.length; s++) {
    if (!out[s] || seen[s]) continue
    const all = [s]
    let ok = true
    seen[s] = 1
    for (let i = 0; i < all.length; i++) {
      const p = all[i], x = p % w
      if (own[p] || on.gets(x, (p - x) / w)) ok = false
      for (const q of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < out.length && out[q] && !seen[q] && Math.abs(out[q] - out[p]) <= 10) { seen[q] = 1; all.push(q) }
    }
    if (ok && all.length < 200) for (const p of all) out[p] = 0
  }
  return out
}
