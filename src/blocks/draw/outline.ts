import type { Line } from './lines.ts'
import { area } from './lines.ts'

const DX = [1, 1, 0, -1, -1, -1, 0, 1], DY = [0, -1, -1, -1, 0, 1, 1, 1]

/** every pixel along the outside of the biggest shape in a black and white picture */
export function biggestOutline(m: Uint8Array, w: number, h: number): Line {
  const W = w + 2, a = new Int8Array(W * (h + 2))
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x]) a[(y + 1) * W + x + 1] = 1
  const step = DX.map((dx, i) => dx + DY[i] * W)
  let best: Line = [], most = -1
  for (let y = 1; y <= h; y++)
    for (let x = 1; x <= w; x++) {
      const p = y * W + x
      if (a[p] !== 1 || a[p - 1] !== 0) continue
      const line = trace(a, p, step, W), size = Math.abs(area(line))
      if (size > most) [best, most] = [line, size]
    }
  return best
}

function trace(a: Int8Array, start: number, step: number[], W: number): Line {
  const spot = (p: number): [number, number] => [(p % W) - 1, Math.floor(p / W) - 1]
  let s = 4, p1 = -1
  const stop = 4
  do {
    s = (s - 1) & 7
    if (a[start + step[s]] !== 0) {
      p1 = start + step[s]
      break
    }
  } while (s !== stop)
  if (p1 < 0) {
    a[start] = -2
    return [spot(start)]
  }
  const out: Line = []
  let p3 = start
  for (;;) {
    const from = s
    let p4 = 0
    s = Math.min(s, 15)
    while (s < 15) {
      p4 = p3 + step[++s & 7]
      if (a[p4] !== 0) break
    }
    s &= 7
    a[p3] = (s - 1) >>> 0 < from >>> 0 && s !== 0 ? -2 : a[p3] === 1 ? 2 : a[p3]
    out.push(spot(p3))
    if (p4 === start && p3 === p1) break
    p3 = p4
    s = (s + 4) & 7
  }
  return out
}
