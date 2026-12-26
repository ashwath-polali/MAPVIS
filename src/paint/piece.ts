// one thing on a painting that isn't right. only a piece with that thing goes to the painter, for one generation, and only what's new about it
// comes back into the painting. the dragon on the rock of Drama Club was made like this. nothing in here knows a browser or a server

import { joined } from './closeup.ts'

/** left, top, width and height on the painting */
export type Box = [x: number, y: number, w: number, h: number]
export interface Pic { w: number; h: number; rgba: Uint8Array }

/** the painter takes no side over 256, and every side has to be a multiple of 4. ours were 128, and so it's never less */
const MOST = 256, LEAST = 128
/** this much of what's round the thing goes along, so the painter sees where it stands */
const ROUND = 24
/** the painter brings everything back a little different. on the three of ours nineteen of twenty pixels that nobody asked about moved less than this */
const SAME = 14
/** what's new belongs to the thing when it comes as close to it as this */
const NEAR = 4

/** the square that goes out, or null when the thing is too big for a small change */
export function around([x, y, w, h]: Box, wide: number, high: number): Box | null {
  const long = Math.max(w, h), side = Math.min(MOST, wide & ~3, high & ~3, Math.max(LEAST, (long + ROUND * 2 + 3) & ~3))
  if (long > side) return null
  const at = (from: number, size: number, all: number) => Math.max(0, Math.min(all - side, Math.round(from + size / 2 - side / 2)))
  return [at(x, w, wide), at(y, h, high), side, side]
}

export function cutOf({ w, rgba }: Pic, [x, y, wide, high]: Box): Pic {
  const out = new Uint8Array(wide * high * 4)
  for (let j = 0; j < high; j++) out.set(rgba.subarray(((y + j) * w + x) * 4, ((y + j) * w + x + wide) * 4), j * wide * 4)
  return { w: wide, h: high, rgba: out }
}

/** the size it was sent in, in case the painter thought of another one */
function sized({ w, h, rgba }: Pic, side: number): Uint8Array {
  if (w === side && h === side) return rgba
  const out = new Uint8Array(side * side * 4)
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) { const i = (Math.floor((y * h) / side) * w + Math.floor((x * w) / side)) * 4; out.set(rgba.subarray(i, i + 4), (y * side + x) * 4) }
  return out
}

/** the blue behind an island, the way the game knows it */
const sky = (r: number, g: number, b: number) => b > 170 && b > r + 90 && b > g + 70

/** the painting with what's new about the thing in it. piece is what came back for the square at, and box is where the thing is */
export function into(old: Pic, piece: Pic, at: Box, box: Box): Pic {
  const [px, py, side] = at, n = side * side, was = cutOf(old, at).rgba, now = sized(piece, side), other = new Uint8Array(n)
  // where the painter left something out it stays the way it was
  for (let i = 0; i < n; i++) { const k = i * 4; if (now[k + 3] > 127) other[i] = Math.max(Math.abs(now[k] - was[k]), Math.abs(now[k + 1] - was[k + 1]), Math.abs(now[k + 2] - was[k + 2])) > SAME ? 1 : 0 }
  // a pixel that changed all alone is noise, and a hole of one pixel gets filled
  const keep = new Uint8Array(n)
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    let many = 0
    for (let j = Math.max(0, y - 1); j <= Math.min(side - 1, y + 1); j++) for (let i = Math.max(0, x - 1); i <= Math.min(side - 1, x + 1); i++) many += other[j * side + i]
    const i = y * side + x
    keep[i] = now[i * 4 + 3] > 127 && (other[i] ? many > 2 : many > 6) ? 1 : 0
  }
  const [bx, by, bw, bh] = [box[0] - px, box[1] - py, box[2], box[3]], inside = (x: number, y: number, more: number) => x >= bx - more && x < bx + bw + more && y >= by - more && y < by + bh + more
  // when the painter did all of it over, it runs into the old one where the two look alike, or somebody sees a square on their island
  let out = 0, all = 0
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) if (!inside(x, y, NEAR)) { all++; out += keep[y * side + x] }
  if (out * 2 > all) return joined(old, { w: side, h: side, rgba: now }, at, { thing: box })
  // everything that hangs together comes in when some of it is at the thing. a lamp that nobody asked for somewhere else stays out
  const rgba = Uint8Array.from(old.rgba), blue = [0, 1, 2].map((c) => old.rgba[c])
  for (let i = 0; i < n; i++) {
    if (!keep[i]) continue
    const group = [i], next = [i]
    let ours = false
    keep[i] = 0
    for (let k = next.pop(); k !== undefined; k = next.pop()) {
      const x = k % side, y = (k - x) / side
      ours ||= inside(x, y, NEAR)
      for (let j = Math.max(0, y - 1); j <= Math.min(side - 1, y + 1); j++) for (let l = Math.max(0, x - 1); l <= Math.min(side - 1, x + 1); l++) if (keep[j * side + l]) { keep[j * side + l] = 0; group.push(j * side + l); next.push(j * side + l) }
    }
    if (ours) for (const k of group) {
      const x = k % side, to = ((py + (k - x) / side) * old.w + px + x) * 4, [r, g, b] = now.subarray(k * 4, k * 4 + 3)
      // where the island gets smaller there's the same blue again as everywhere, so it gets cut out with the rest
      rgba.set(sky(r, g, b) && sky(blue[0], blue[1], blue[2]) ? [...blue, 255] : [r, g, b, 255], to)
    }
  }
  return { w: old.w, h: old.h, rgba }
}
