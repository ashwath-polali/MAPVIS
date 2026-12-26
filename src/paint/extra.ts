// what the painter put where nobody drew anything. a tree or a rock comes back a little bigger and that's fine, but the first whale got a second tail
// with four ribs in the empty corner of the paper. a page can't know which of the two it is, so nothing goes away by itself: somebody gets asked.
// nothing in here knows a browser
import type { Box } from './piece.ts'

interface Pic { width: number; height: number; data: Uint8ClampedArray }
/** something nobody drew. mask is everything that goes with it, and rim is the blue shade the painter puts round things */
export interface Extra { box: Box; n: number; mask: Uint8Array; rim: number[] }
/** what somebody said about them, for every painting. where it is says which one it was */
export type Said = Record<string, { box: Box; out: boolean }[]>

/** nothing on the paper comes back exactly where it was, so this close to the drawing it's the drawn thing, or the edge of it */
const EDGE = 6, DEEP = 3
/** what's painted has to get this far away from everything drawn and be this big. on our 41 islands only the biggest trees and rocks do */
const FAR = 40, MUCH = 1500
const MOST = 3
/** the crumbs round it, and the shade of blue the painter puts round everything */
const CRUMBS = 16, SHADE = 10
/** how much a pixel far out pulls to the extra thing and a drawn one to the real one, next to the 1 to 15 two pixels hold on to each other with */
const OUT = 0.16, BACK = 1, LEAST = 1e-3

/** how far every pixel is from the next one that's set, up to the most somebody wants to know. with only it's just for some of them, and that's a lot quicker */
export function away(set: Uint8Array, w: number, h: number, most: number, only?: Uint8Array): Float32Array {
  const up = new Float32Array(w * h), out = new Float32Array(w * h).fill(most)
  for (let i = 0; i < w * h; i++) up[i] = set[i] ? 0 : i < w ? most : Math.min(most, up[i - w] + 1)
  for (let i = w * (h - 1) - 1; i >= 0; i--) up[i] = Math.min(up[i], up[i + w] + 1)
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    if (only && !only[i]) continue
    let best = up[i] * up[i]
    for (let k = 1; k * k < best; k++) {
      const l = k <= x ? up[i - k] : most, r = x + k < w ? up[i + k] : most, n = k * k + Math.min(l * l, r * r)
      if (n < best) best = n
    }
    out[i] = Math.sqrt(best)
  }
  return out
}

/** the pixels round one */
function round(i: number, w: number, h: number, corners = false): number[] {
  const x = i % w, l = x > 0, r = x < w - 1, u = i >= w, o = i < w * (h - 1), all: number[] = []
  if (l) all.push(i - 1); if (r) all.push(i + 1); if (u) all.push(i - w); if (o) all.push(i + w)
  if (corners) { if (l && u) all.push(i - w - 1); if (r && u) all.push(i - w + 1); if (l && o) all.push(i + w - 1); if (r && o) all.push(i + w + 1) }
  return all
}
/** everything that hangs together with some pixels. seen remembers it, and corners is when two that only touch there count too */
function hangs(from: number[], w: number, h: number, seen: Uint8Array, ok: (i: number) => boolean, corners = false): number[] {
  const one = [...from]
  for (const i of one) seen[i] = 1
  for (let k = 0; k < one.length; k++) for (const j of round(one[k], w, h, corners)) if (!seen[j] && ok(j)) { seen[j] = 1; one.push(j) }
  return one
}

/** everything on a drawing that isn't the flat blue round it. a hole the drawing goes all the way round belongs to it */
function drawnOn({ width: w, height: h, data: d }: Pic): Uint8Array {
  const sea = new Uint8Array(w * h), blue = d[3] >= 128
  const ok = (i: number) => (blue ? Math.abs(d[i * 4] - d[0]) + Math.abs(d[i * 4 + 1] - d[1]) + Math.abs(d[i * 4 + 2] - d[2]) < 24 : d[i * 4 + 3] < 128)
  hangs(Array.from({ length: w * h }, (_, i) => i).filter((i) => (i < w || i >= w * (h - 1) || i % w === 0 || i % w === w - 1) && ok(i)), w, h, sea, ok)
  return sea.map((v) => 1 - v)
}

/**
 * where two things on a painting touch, this finds the shortest line between them that goes along the edges somebody can see. extra is what surely belongs
 * to one of them and real what surely belongs to the other, and what comes back is everything on the side of the first one. far is how far a pixel is from
 * the drawing: a little on the edge is nothing, and the further out it is the less it belongs to the real thing.
 * it's the smallest cut through a net: every pixel holds on to the ones next to it, and the more they look alike the stronger
 */
function parted(d: Uint8ClampedArray, w: number, h: number, extra: number[], real: Uint8Array, land: Uint8Array, far: Float32Array): Uint8Array {
  const all = w * h, by = [-1, 1, -w, w], holds = by.map(() => new Float32Array(all)), out = new Float32Array(all), back = new Float32Array(all), level = new Int16Array(all), at = new Uint8Array(all)
  const some = hangs(extra, w, h, new Uint8Array(all), (i) => !!land[i] && !real[i]), light = (i: number) => d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]
  for (const i of some) {
    if (far[i] > 0) out[i] = OUT * Math.min(1, far[i] / FAR); else back[i] = BACK
    for (let k = 0; k < 4; k++) {
      const j = i + by[k]
      if ((k === 0 && i % w === 0) || (k === 1 && i % w === w - 1) || j < 0 || j >= all || !land[j]) continue
      const hold = 1 + 9 * Math.exp(-(Math.abs(d[i * 4] - d[j * 4]) + Math.abs(d[i * 4 + 1] - d[j * 4 + 1]) + Math.abs(d[i * 4 + 2] - d[j * 4 + 2])) / 50)
      // the dark line between them is the edge of the real thing, and without it that would look frayed
      holds[k][i] = light(j) < light(i) ? hold : hold * 1.5
    }
  }
  for (const i of extra) out[i] = Infinity
  const pull = (i: number, most: number): number => {
    if (real[i]) return most
    if (back[i] > LEAST) { const got = Math.min(most, back[i]); back[i] -= got; return got }
    for (; at[i] < 4; at[i]++) {
      const k = at[i], j = i + by[k]
      if (holds[k][i] <= LEAST || level[j] !== level[i] + 1) continue
      const got = pull(j, Math.min(most, holds[k][i]))
      if (got) { holds[k][i] -= got; if (!real[j]) holds[k ^ 1][j] += got; return got }
    }
    return 0
  }
  for (;;) {
    const from = some.filter((i) => out[i] > LEAST)
    let next = from, there = false
    level.fill(-1); at.fill(0)
    for (const i of from) level[i] = 0
    for (let n = 1; next.length && !there; n++) {
      const more: number[] = []
      for (const i of next) for (let k = 0; k < 4; k++) { const j = i + by[k]; if (holds[k][i] > LEAST && level[j] < 0) { level[j] = n; if (real[j] || back[j] > LEAST) there = true; else more.push(j) } }
      next = more
    }
    if (!there) break
    for (const i of from) for (let got = pull(i, out[i]); got; got = out[i] > LEAST ? pull(i, out[i]) : 0) out[i] -= got
  }
  // what still holds on to the real thing stays
  const mine = new Uint8Array(all), stays: number[] = []
  for (const i of some) mine[i] = 1
  const stay = (i: number) => { if (mine[i]) { mine[i] = 0; stays.push(i) } }
  for (const i of some) if (back[i] > LEAST || by.some((b, k) => holds[k][i] > LEAST && real[i + b])) stay(i)
  for (let i = stays.pop(); i !== undefined; i = stays.pop()) for (let k = 0; k < 4; k++) { const j = i - by[k]; if (j >= 0 && j < all && mine[j] && holds[k][j] > LEAST) stay(j) }
  return mine
}

/** the biggest things on a painting that nobody drew, three at most. the painting comes without the sea round it, and the drawing is the one it was painted from */
export function extras(cut: Pic, drawing: Pic): Extra[] {
  const { width: w, height: h, data: d } = cut, all = w * h
  if (drawing.width !== w || drawing.height !== h) return []
  const drawn = drawnOn(drawing)
  if (!drawn.includes(1)) return []
  const land = Uint8Array.from(drawn, (_, i) => (d[i * 4 + 3] >= 128 ? 1 : 0)), far = away(drawn, w, h, 128, land), seen = new Uint8Array(all), found: number[][] = []
  for (let i = 0; i < all; i++) if (land[i] && far[i] > EDGE && !seen[i]) { const one = hangs([i], w, h, seen, (j) => !!land[j] && far[j] > EDGE); if (one.length >= MUCH && one.some((j) => far[j] >= FAR)) found.push(one) }
  if (!found.length) return []

  // the inside of what's drawn is the real thing. the edge of it can be a few pixels off, and a rope or a post is nothing but edge
  const deep = away(drawn.map((v) => 1 - v), w, h, DEEP + 1, drawn), core = Uint8Array.from(drawn, (v, i) => (v && deep[i] > DEEP ? 1 : 0)), thin = away(core, w, h, DEEP + 3, drawn)
  const real = Uint8Array.from(drawn, (v, i) => (v && (core[i] || thin[i] > DEEP + 1.5) ? 1 : 0))
  // things that are drawn grow too, right next to it. only what's far out is surely extra, and where the two touch the line between them decides
  const surely = found.sort((a, b) => b.length - a.length).map((one) => { const most = one.reduce((n, i) => Math.max(n, far[i]), 0); return one.filter((i) => far[i] > Math.max(2 * EDGE, Math.min(FAR, most * 0.4))) })
  return surely.flatMap((one): Extra[] => {
    const others = Uint8Array.from(real)
    for (const o of surely) if (o !== one) for (const i of o) others[i] = 1
    const mask = parted(d, w, h, one, others, land, far)
    // no single pixels that stick out where it was cut
    for (let n = 0; n < 2; n++) { const close = away(mask, w, h, 4, land); for (let i = 0; i < all; i++) if (land[i] && !mask[i] && !drawn[i] && close[i] < 2 && round(i, w, h, true).filter((j) => land[j] && !mask[j]).length < 4) mask[i] = 1 }
    // the crumbs round it that hang on nothing drawn go along
    const near = away(mask, w, h, CRUMBS + 1, land), crumbs = new Uint8Array(all), left = (i: number) => !!land[i] && !mask[i]
    for (let i = 0; i < all; i++) if (near[i] <= CRUMBS && left(i) && !crumbs[i] && !drawn[i]) { const c = hangs([i], w, h, crumbs, left, true); if (!c.some((j) => drawn[j])) for (const j of c) mask[j] = 1 }
    const rim: number[] = [], close = away(mask, w, h, SHADE + 1, land.map((v) => 1 - v))
    let n = 0, x0 = w, y0 = h, x1 = 0, y1 = 0
    for (let i = 0; i < all; i++) {
      if (!mask[i]) { if (!land[i] && close[i] <= SHADE) rim.push(i); continue }
      const x = i % w, y = (i - x) / w
      n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
    }
    if (n < MUCH) return []
    // nothing belongs to two of them
    for (let i = 0; i < all; i++) if (mask[i]) land[i] = 0
    return [{ box: [x0, y0, x1 - x0 + 1, y1 - y0 + 1], n, mask, rim }]
  }).sort((a, b) => b.n - a.n).slice(0, MOST)
}

/** the pixels of a painting without some of them: the flat blue it stands in, or nothing at all when that's gone already. null when there's nothing to take out */
export function without({ width: w, height: h, data }: Pic, gone: Extra[]): Uint8ClampedArray<ArrayBuffer> | null {
  if (!gone.length) return null
  const d = new Uint8ClampedArray(data), sea = d[3] < 128 ? [0, 0, 0, 0] : [d[0], d[1], d[2], 255]
  for (const e of gone) { for (let i = 0; i < w * h; i++) if (e.mask[i]) d.set(sea, i * 4); for (const i of e.rim) d.set(sea, i * 4) }
  return d
}

/** the same thing, also when something next to it got painted again */
const same = (a: Box, b: Box) => {
  const x = Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]), y = Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1])
  return x > 0 && y > 0 && x * y > (a[2] * a[3] + b[2] * b[3] - x * y) / 2
}
/** the answer about one of them, and nothing when nobody said anything yet */
export const saidOf = (said: { box: Box; out: boolean }[], e: Extra): boolean | undefined => said.findLast((s) => same(s.box, e.box))?.out
/** what was said about a painting. when only one thing on it is new, everything else is still the painting before it, and so are the answers */
export function saidOn(job: { id: string; piece?: { of: string } }, jobs: { id: string; piece?: { of: string } }[], said: Said | undefined): { box: Box; out: boolean }[] {
  const all: { box: Box; out: boolean }[] = []
  if (said) for (let j: typeof job | undefined = job, n = 0; j && n < 80; n++) { all.unshift(...(said[j.id] ?? [])); const of: string | undefined = j.piece?.of; j = jobs.find((x) => x.id === of) }
  return all
}
