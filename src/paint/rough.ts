import type { Pic } from './piece.ts'
// the drawing the way the painter gets it when it's only a sketch. a clean drawing gets traced, and then the painting is as flat as
// the drawing is. a rough one only tells where things are. nothing in here knows a browser or a server

/** how soft it gets, how many pixels become one, how many colors are left, and how far a pixel looks around for the most common one */
const SOFT = 2.2, FEW = 3, COLORS = 36, LOOK = 2

/** the three colors and how much land there is, softer in both ways. the edge of the picture goes on outside of it */
function soft(from: Float32Array, w: number, h: number): Float32Array {
  const r = Math.ceil(SOFT * 3), k = Float32Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * SOFT * SOFT))), sum = k.reduce((a, b) => a + b, 0)
  const once = (a: Float32Array, along: boolean) => {
    const out = new Float32Array(a.length)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 4; c++) {
      let n = 0
      for (let j = -r; j <= r; j++) n += k[j + r] * a[(along ? y * w + Math.min(w - 1, Math.max(0, x + j)) : Math.min(h - 1, Math.max(0, y + j)) * w + x) * 4 + c]
      out[(y * w + x) * 4 + c] = n / sum
    }
    return out
  }
  return once(once(from, true), false)
}

/** the middle color of the land in every small square, W of them next to each other. there is what has land in it */
function fewer(from: Float32Array, w: number, h: number, W: number, H: number): { rgb: Uint8Array; there: number[] } {
  const part = (i: number, many: number, all: number) => { const a = (i * all) / many, b = ((i + 1) * all) / many, out: [number, number][] = []; for (let x = Math.floor(a); x < b; x++) out.push([x, Math.min(b, x + 1) - Math.max(a, x)]); return out }
  const across = Array.from({ length: W }, (_, i) => part(i, W, w)), rgb = new Uint8Array(W * H * 3), there: number[] = []
  for (let y = 0; y < H; y++) {
    const down = part(y, H, h)
    for (let x = 0; x < W; x++) {
      const n = [0, 0, 0, 0]
      for (const [j, q] of down) for (const [i, p] of across[x]) for (let c = 0; c < 4; c++) n[c] += p * q * from[(j * w + i) * 4 + c]
      if (n[3] < 0.001) continue
      there.push(y * W + x)
      for (let c = 0; c < 3; c++) rgb[(y * W + x) * 3 + c] = Math.round(n[c] / n[3])
    }
  }
  return { rgb, there }
}

/** which of a few colors everything in there gets. the biggest heap of them gets cut in the middle, over and over, along the channel it's widest in */
function sorted(rgb: Uint8Array, there: number[]): { of: Uint8Array; colors: [number, number, number][] } {
  const wide = (all: number[]) => [77, 150, 29].map((much, c) => { let lo = 255, hi = 0; for (const p of all) { const v = rgb[p * 3 + c]; if (v < lo) lo = v; if (v > hi) hi = v } return (hi - lo) * much })
  const heap = (all: number[]) => { const by = wide(all), most = Math.max(...by); return { all, c: by.indexOf(most), most } }
  const heaps = [heap(there)]
  while (heaps.length < COLORS) {
    const [next] = heaps.filter((q) => q.most > 0).sort((a, b) => b.all.length - a.all.length)
    if (!next) break
    const v = (p: number) => rgb[p * 3 + next.c], all = next.all.sort((a, b) => v(a) - v(b))
    // the same color never lands in two heaps
    let cut = all.length >> 1
    while (cut < all.length && v(all[cut]) === v(all[cut - 1])) cut++
    if (cut === all.length) { cut = all.length >> 1; while (v(all[cut]) === v(all[cut - 1])) cut-- }
    heaps.splice(heaps.indexOf(next), 1, heap(all.slice(0, cut)), heap(all.slice(cut)))
  }
  const of = new Uint8Array(rgb.length / 3), colors = heaps.map(({ all }, i) => { for (const p of all) of[p] = i; return [0, 1, 2].map((c) => Math.round(all.reduce((n, p) => n + rgb[p * 3 + c], 0) / all.length)) as [number, number, number] })
  return { of, colors }
}

/** what most pixels around every pixel have */
function common(of: Uint8Array, w: number, h: number, kinds: number): Uint8Array {
  const out = new Uint8Array(of.length), n = new Uint8Array(kinds)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    n.fill(0)
    let best = of[y * w + x]
    for (let b = -LOOK; b <= LOOK; b++) for (let a = -LOOK; a <= LOOK; a++) n[of[Math.min(h - 1, Math.max(0, y + b)) * w + Math.min(w - 1, Math.max(0, x + a))]]++
    for (let k = 0; k < kinds; k++) if (n[k] > n[best]) best = k
    out[y * w + x] = best
  }
  return out
}

/** a drawing with everything where it was, and no clean line, no clean shape and no small thing left in it. the plain sky around it stays as it is, up to the same edge */
export function rough({ w, h, rgba }: Pic): Pic {
  const sky = [rgba[0], rgba[1], rgba[2]], all = new Float32Array(w * h * 4), land = new Uint8Array(w * h)
  // the sky doesn't get into the colors of the land, or there are blue specks all over it
  for (let i = 0; i < w * h; i++) if ([0, 1, 2].reduce((n, c) => n + Math.abs(rgba[i * 4 + c] - sky[c]), 0) > 30) { land[i] = 1; all.set([rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2], 1], i * 4) }
  if (!land.includes(1)) return { w, h, rgba: rgba.slice() }
  const W = Math.max(1, Math.floor(w / FEW)), H = Math.max(1, Math.floor(h / FEW)), few = fewer(soft(all, w, h), w, h, W, H), { of, colors } = sorted(few.rgb, few.there), big = new Uint8Array(w * h), out = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) big[y * w + x] = of[Math.floor(((y + 0.5) * H) / h) * W + Math.floor(((x + 0.5) * W) / w)]
  const now = common(big, w, h, colors.length), there = common(land, w, h, 2)
  for (let i = 0; i < w * h; i++) { const c = there[i] ? colors[now[i]] : sky; out.set([c[0], c[1], c[2], 255], i * 4) }
  return { w, h, rgba: out }
}
