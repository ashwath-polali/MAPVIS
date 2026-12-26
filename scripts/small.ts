import type { Drawing } from '../src/blocks/drawing.ts'
import { PAPER } from '../src/blocks/draw/space.ts'
import { inked } from '../src/blocks/picture.ts'
import { savePng } from './png.ts'

export const fileOf = (id: string) => id.toLowerCase().replace(/[^a-z0-9]+/g, '-')

/** a picture that fits into a box, smaller by whole steps so that it stays clear. `grow` makes small things as big as the box too */
export function small(to: URL, d: Drawing, w: number, h: number, grow = false) {
  const r = inked(d), k = Math.max(1, Math.ceil(Math.max((r.x1 - r.x0) / (w * 2), (r.y1 - r.y0) / (h * 2)))), nw = Math.ceil((r.x1 - r.x0) / k), nh = Math.ceil((r.y1 - r.y0) / k), out = new Uint8ClampedArray(nw * nh * 4)
  const up = grow ? Math.max(1, Math.min(4, Math.floor(Math.min((w * 2) / nw, (h * 2) / nh)))) : 1
  for (let y = 0; y < nh; y++)
    for (let x = 0; x < nw; x++) {
      const sum = [0, 0, 0, 0]
      for (let v = 0; v < k; v++)
        for (let u = 0; u < k; u++) {
          const i = 4 * ((r.y0 + y * k + v) * PAPER.w + r.x0 + x * k + u), a = d.pixels[i + 3]
          for (let z = 0; z < 3; z++) sum[z] += d.pixels[i + z] * a
          sum[3] += a
        }
      const o = 4 * (y * nw + x)
      for (let z = 0; z < 3; z++) out[o + z] = sum[3] ? sum[z] / sum[3] : 0
      out[o + 3] = sum[3] / (k * k)
    }
  const file = to.pathname.replace(/^\/(\w:)/, '$1')
  if (up === 1) return savePng(file, nw, nh, out)
  const big = new Uint32Array(nw * nh * up * up), one = new Uint32Array(out.buffer)
  for (let y = 0; y < nh * up; y++) for (let x = 0; x < nw * up; x++) big[y * nw * up + x] = one[Math.floor(y / up) * nw + Math.floor(x / up)]
  savePng(file, nw * up, nh * up, new Uint8Array(big.buffer))
}
