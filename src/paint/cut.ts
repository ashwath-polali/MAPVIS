// what npm run paint does with a picture before it goes into the game: cut out, hard edges, no holes. it's the same as scripts/paint/pictures.py in the engine
import { blank, type Pix } from './pics.ts'

const at4 = (i: number, w: number, h: number) => { const x = i % w; return [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i >= w ? i - w : -1, i < w * (h - 1) ? i + w : -1] }
const at8 = (i: number, w: number, h: number) => { const x = i % w, l = x > 0, r = x < w - 1, u = i >= w, d = i < w * (h - 1); return [l ? i - 1 : -1, r ? i + 1 : -1, u ? i - w : -1, d ? i + w : -1, l && u ? i - w - 1 : -1, r && u ? i - w + 1 : -1, l && d ? i + w - 1 : -1, r && d ? i + w + 1 : -1] }

/** patches that hang together, as lists of pixels */
function patches(on: (i: number) => boolean, w: number, h: number, near = at4): number[][] {
  const seen = new Uint8Array(w * h), out: number[][] = []
  for (let s = 0; s < w * h; s++) {
    if (seen[s] || !on(s)) continue
    const all = [s]
    seen[s] = 1
    for (let k = 0; k < all.length; k++) for (const j of near(all[k], w, h)) if (j >= 0 && !seen[j] && on(j)) { seen[j] = 1; all.push(j) }
    out.push(all)
  }
  return out
}
const edges = (w: number, h: number) => { const out: number[] = []; for (let x = 0; x < w; x++) out.push(x, (h - 1) * w + x); for (let y = 0; y < h; y++) out.push(y * w, y * w + w - 1); return out }
const middle = (all: number[]) => { const s = [...all].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
const touches = (all: number[], w: number, h: number) => all.some((i) => i % w === 0 || i % w === w - 1 || i < w || i >= w * (h - 1))

/** a picture somebody can't use, with what to do about it */
export class Bad extends Error {}

export function hard(p: Pix, from = 127): Pix {
  const out = new ImageData(new Uint8ClampedArray(p.data), p.width, p.height), d = out.data
  for (let i = 3; i < d.length; i += 4) d[i] = d[i] > from ? 255 : 0
  return out
}

/** one thing on its own: hard edges, nothing behind it, and no holes where the painter's scissors ate something light */
export function cleaned(p: Pix): Pix {
  const { width: w, height: h } = p, d = new Uint8ClampedArray(p.data), rim = edges(w, h)
  if (rim.filter((i) => d[i * 4 + 3] > 90).length / rim.length > 0.9) {
    const back = [0, 1, 2].map((c) => middle(rim.map((i) => d[i * 4 + c]))), behind = (i: number) => Math.abs(d[i * 4] - back[0]) + Math.abs(d[i * 4 + 1] - back[1]) + Math.abs(d[i * 4 + 2] - back[2]) < 48
    for (const spot of patches(behind, w, h)) if (touches(spot, w, h)) for (const i of spot) d.fill(0, i * 4, i * 4 + 4)
  }
  let any = false
  for (let i = 0; i < w * h; i++) { d[i * 4 + 3] = d[i * 4 + 3] > 90 ? 255 : 0; any ||= d[i * 4 + 3] > 0 }
  if (!any) throw new Bad("There's nothing on this one. Try it again.")
  const solid = Uint8Array.from({ length: w * h }, (_, i) => (d[i * 4 + 3] ? 1 : 0)), light = (i: number) => d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11
  // a hole that belongs there has a dark line around it. one that was eaten has light color around it and gets that color back
  for (const hole of patches((i) => !solid[i], w, h)) {
    if (touches(hole, w, h)) continue
    const round = new Set(hole.flatMap((i) => at4(i, w, h).filter((j) => j >= 0 && solid[j])))
    if (!round.size || middle([...round].map(light)) <= 110) continue
    const border = [...round]
    for (const i of hole) {
      const x = i % w, y = (i / w) | 0
      let best = border[0], least = Infinity
      for (const j of border) { const far = (j % w - x) ** 2 + (((j / w) | 0) - y) ** 2; if (far < least || (far === least && j < best)) { least = far; best = j } }
      for (let c = 0; c < 4; c++) d[i * 4 + c] = p.data[best * 4 + c]
      d[i * 4 + 3] = 255
    }
  }
  // the painter sometimes puts a little sun next to a thing, and leaves single pixels behind
  const parts = patches((i) => d[i * 4 + 3] > 0, w, h, at8), big = parts.reduce((a, b) => (b.length > a.length ? b : a))
  for (const part of parts) {
    if (part === big) continue
    const mean = (f: (i: number) => number) => part.reduce((n, i) => n + f(i), 0) / part.length
    const sun = mean((i) => d[i * 4]) > 225 && mean((i) => d[i * 4 + 1]) > 195 && mean((i) => d[i * 4 + 2]) > 120 && mean((i) => i % w) > w * 0.6 && mean((i) => (i / w) | 0) < h * 0.4
    if (part.length < 4 || sun) for (const i of part) d.fill(0, i * 4, i * 4 + 4)
  }
  return new ImageData(d, w, h)
}

function box(p: Pix, from = 0) {
  const { width: w, height: h, data: d } = p, r = { x0: w, y0: h, x1: 0, y1: 0 }
  for (let y = 0, i = 3; y < h; y++) for (let x = 0; x < w; x++, i += 4) if (d[i] > from) { if (x < r.x0) r.x0 = x; if (x >= r.x1) r.x1 = x + 1; if (y < r.y0) r.y0 = y; if (y >= r.y1) r.y1 = y + 1 }
  return r
}
/** a piece of a picture. what's outside of it is empty */
export function piece(p: Pix, x0: number, y0: number, w: number, h: number): Pix {
  const out = blank(w, h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = x + x0, b = y + y0
    if (a >= 0 && b >= 0 && a < p.width && b < p.height) out.data.set(p.data.subarray((b * p.width + a) * 4, (b * p.width + a) * 4 + 4), (y * w + x) * 4)
  }
  return out
}
/** the same picture the other way round, left for right */
export function flipped(p: Pix): Pix {
  const { width: w, height: h } = p, out = new ImageData(w, h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; out.data.set(p.data.subarray(i, i + 4), (y * w + w - 1 - x) * 4) }
  return out
}
export function tight(p: Pix): Pix {
  const r = box(p)
  return r.x1 > r.x0 ? piece(p, r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0) : p
}

/** the thing on a picture without what's around it. a picture from edge to edge stays the way it is, and without anybody who says so that's one that's big and full */
export function alone(p: Pix, whole = Math.max(p.width, p.height) > 100 && edges(p.width, p.height).every((i) => p.data[i * 4 + 3] > 90)): Pix { return whole ? p : tight(cleaned(p)) }

/** pictures of somebody on a canvas that grew, cut back to the size everybody else has. the feet stay together */
export function framed(rows: Pix[], side = 80): Pix[] {
  const { width: w, height: h } = rows[0]
  if (w === side && h === side) return rows
  const all = rows.map((r) => box(r, 90)), x0 = Math.min(...all.map((r) => r.x0)), y0 = Math.min(...all.map((r) => r.y0)), x1 = Math.max(...all.map((r) => r.x1)) - 1, y1 = Math.max(...all.map((r) => r.y1)) - 1
  if (x1 - x0 >= side || y1 - y0 >= side) throw new Bad("This one is too big for the game. Try it again.")
  const clip = (n: number, a: number, b: number) => Math.min(Math.max(n, a), b), x = clip(Math.floor((x0 + x1 + 1 - side) / 2), x1 + 1 - side, x0), y = clip(y1 + 6 - side, y1 + 1 - side, y0)
  return rows.map((r) => piece(r, x, y, side, side))
}

/** a painting that fills the screen. the quick painter is four rows short, so its first and last ones get mirrored */
export function whole(p: Pix, w = 688, h = 384): Pix {
  if (p.width !== w || p.height > h || p.height < h - 8) throw new Bad("This one has another size than the game needs. Try it again.")
  const top = (h - p.height) >> 1, out = blank(w, h), row = (y: number) => (y < 0 ? -1 - y : y >= p.height ? 2 * p.height - 1 - y : y)
  for (let y = 0; y < h; y++) out.data.set(p.data.subarray(row(y - top) * w * 4, (row(y - top) + 1) * w * 4), y * w * 4)
  for (let i = 3; i < out.data.length; i += 4) out.data[i] = 255
  return out
}
