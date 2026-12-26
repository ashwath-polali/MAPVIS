import type { Named } from './ground.ts'
import { glowsOf } from './glow.ts'
import { PAPER, STEP, atX, atY } from './space.ts'

/** in the evening everything is darker and bluer, and close to a light it's warm. every page takes its blue from here, and pro.css has the same two for the sea */
export const SHADE = { evening: [111, 122, 176], night: [66, 78, 132] } as const, WARM = [1.1, 1.0, 0.86]
const DUSK = SHADE.evening.map((c) => c / 255), NIGHT = SHADE.night.map((c) => c / 255)

/** how much light every pixel of the paper gets from the lamps, the fires and the lava */
export function lightOf(blocks: Named[], floor: (x: number, y: number) => number | null): Float32Array {
  const out = new Float32Array(PAPER.w * PAPER.h)
  const spot = (cx: number, cy: number, rx: number, ry: number) => {
    for (let y = Math.max(0, Math.floor(cy - ry)); y < Math.min(PAPER.h, cy + ry); y++) for (let x = Math.max(0, Math.floor(cx - rx)); x < Math.min(PAPER.w, cx + rx); x++) {
      const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2, i = y * PAPER.w + x
      if (d < 1) out[i] = Math.max(out[i], (1 - d) ** 1.4)
    }
  }
  for (const b of blocks) for (const g of glowsOf(b)) {
    const xs = g.p.map((q) => q[0]), ys = g.p.map((q) => q[1]), mid = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2], long = Math.max(...xs) - Math.min(...xs) + Math.max(...ys) - Math.min(...ys)
    // a river of lava shines along all of its way, a lamp in one spot and also up where it hangs
    const many = long > g.wide * 5, r = (g.wide + 2) * STEP * 1.35
    for (const [x, y] of many ? g.p : [mid]) {
      const z = floor(x, y) ?? 0, X = atX(x, y), Y = atY(x, y, z)
      spot(X, Y, r, r * 0.62)
      if (!many) spot(X, Y - STEP * 3, r * 0.8, r * 0.8)
    }
  }
  return out
}

/** one part of a picture the way it looks in the evening */
export function dusk(from: Uint8ClampedArray, to: Uint8ClampedArray, light: Float32Array, r: { x0: number; y0: number; x1: number; y1: number }, night = false) {
  const DARK = night ? NIGHT : DUSK
  for (let y = r.y0; y < r.y1; y++) for (let x = r.x0, i = y * PAPER.w + r.x0; x < r.x1; x++, i++) {
    const p = 4 * i, k = light[i]
    if (!(to[p + 3] = from[p + 3])) continue
    for (let c = 0; c < 3; c++) to[p + c] = from[p + c] * (DARK[c] + (WARM[c] - DARK[c]) * k)
  }
}
