import { blurMask } from './blur.ts'
import { far } from './far.ts'
import { Mask, fillPoly } from './fill.ts'
import type { Line } from './lines.ts'
import { along, even, roundTheSameWay } from './lines.ts'
import { biggestOutline } from './outline.ts'

const G = 8, HALF = 34
export const SHORE = HALF * 2 * G

/** fills gaps that are narrower than 2r + 1 */
function close(m: Uint8Array, n: number, r: number) {
  const pass = (a: Uint8Array, hit: number, step: number, next: number) => {
    const out = new Uint8Array(n * n)
    for (let k = 0; k < n; k++) {
      let many = 0
      const at = (i: number) => (i >= 0 && i < n && a[k * next + i * step] === hit ? 1 : 0)
      for (let i = 0; i < r; i++) many += at(i)
      for (let i = 0; i < n; i++) {
        many += at(i + r)
        out[k * next + i * step] = many > 0 ? hit : 1 - hit
        many -= at(i - r)
      }
    }
    return out
  }
  const wide = pass(pass(m, 1, 1, n), 1, n, 1)
  return pass(pass(wide, 0, 1, n), 0, n, 1)
}

/** so much water stays between two pieces of land, in steps. sand never fills a gap that somebody left open */
const CHANNEL = 2.4

/** which cells hang together, with a number for every piece of it */
function pieces(on: Uint8Array, n: number): { of: Uint8Array; many: number[] } {
  const of = new Uint8Array(n * n), many: number[] = [], line = new Int32Array(n * n)
  for (let from = 0; from < on.length; from++) {
    if (!on[from] || of[from] || many.length > 250) continue
    const id = many.length + 1
    let end = 1, k = 0
    line[0] = from
    of[from] = id
    while (k < end) {
      const i = line[k++], x = i % n
      for (const [q, ok] of [[i - 1, x > 0], [i + 1, x < n - 1], [i - n, i >= n], [i + n, i < n * n - n]] as [number, boolean][]) if (ok && on[q] && !of[q]) (of[q] = id), (line[end++] = q)
    }
    many.push(end)
  }
  return { of, many }
}

/** the sand round the foot of everything, wide in some places and gone in others. every piece of land gets a line of its own, the longest one first */
export function shoreline(plates: Line[], noise: Float32Array, wide: number, coarse = 1, bays = false): Line[] {
  const g = G / coarse, n = SHORE / coarse, m = new Mask(n, n)
  for (const p of plates) fillPoly(m, p.flatMap((a) => [even((a[0] + HALF) * g), even((a[1] + HALF) * g)]))
  const sea = new Uint8Array(n * n)
  for (let i = 0; i < sea.length; i++) sea[i] = m.data[i] ? 0 : 1
  const off = far(sea, n, n, 1 / g), f = Math.fround
  const lo = f(0.12), hi = f(1.7), base = f(0.75), k = f(wide), sand = new Uint8Array(n * n)
  // it's widest in front, where somebody looks at it, with a few bays, and there's nearly none in the back
  const ends = plates.flat(), cx = ends.reduce((s, a) => s + a[0], 0) / (ends.length || 1), cy = ends.reduce((s, a) => s + a[1], 0) / (ends.length || 1), size = Math.max(4, ...ends.map((a) => Math.hypot(a[0] - cx, a[1] - cy)))
  for (let i = 0; i < sand.length; i++) {
    if (off[i] > 5) continue
    const v = f(base + f(0.5 * noise[coarse === 1 ? i : Math.floor(i / n) * coarse * SHORE + (i % n) * coarse])), x = (i % n) / g - HALF - cx, y = Math.floor(i / n) / g - HALF - cy
    if (!bays) { sand[i] = off[i] < f(k * (v < lo ? lo : v > hi ? hi : v)) ? 1 : 0; continue }
    const front = Math.max(0, Math.min(1, ((x + y) / size + 0.55) / 1.45)), bay = Math.max(0, Math.sin(Math.atan2(y, x) * 5 + size))
    sand[i] = off[i] < Math.min(4, f(k * (v < lo ? lo : v > hi ? hi : v)) * (0.55 + 0.75 * front + 0.95 * bay * front)) ? 1 : 0
  }
  // land that nearly touches belongs together, so sand may fill what's left between it
  const together = new Uint8Array(n * n)
  for (let i = 0; i < together.length; i++) together[i] = m.data[i] || off[i] < 1.05 ? 1 : 0
  const lands = pieces(together, n), big = lands.many.flatMap((v, i) => (v > g * g ? [i + 1] : [])).slice(0, 12)
  if (big.length > 1) {
    // in the middle between two of them there's water
    const first = new Float32Array(n * n).fill(1e9), second = new Float32Array(n * n).fill(1e9)
    for (const id of big) {
      const away = far(lands.of.map((v) => (v === id ? 0 : 1)), n, n, 1 / g)
      for (let i = 0; i < away.length; i++) if (away[i] < first[i]) (second[i] = first[i]), (first[i] = away[i]); else if (away[i] < second[i]) second[i] = away[i]
    }
    for (let i = 0; i < sand.length; i++) if (!m.data[i] && second[i] - first[i] < CHANNEL) sand[i] = 0
  }
  const soft = blurMask(sand, n, n, 5 / coarse)
  for (let i = 0; i < soft.length; i++) soft[i] = soft[i] > 120 ? 1 : 0
  const whole = close(soft, n, 4 / coarse), all = big.length > 1 ? pieces(whole, n) : null, ids = all ? all.many.map((v, i) => [v, i + 1]).filter(([v]) => v > g * g).sort((a, b) => b[0] - a[0]).slice(0, 12).map(([, i]) => i) : [0]
  return ids.flatMap((id) => {
    const line = biggestOutline(all ? all.of.map((v) => (v === id ? 1 : 0)) : whole, n, n)
    return line.length < 3 ? [] : [roundTheSameWay(along(line.map(([x, y]) => [x / g - HALF, y / g - HALF]), 0.9))]
  })
}
