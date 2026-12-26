import type { Line, Pt } from '../draw/lines.ts'
import { along } from '../draw/lines.ts'

const half = (p: Pt): Pt => [Math.round(p[0] * 4) / 4 + 0, Math.round(p[1] * 4) / 4 + 0]

/** a hand shakes. this takes the small bumps out of a line */
export function calmed(p: Line, closed: boolean, wide = 3): Line {
  const n = p.length
  if (n < wide * 2 + 1) return p
  return p.map((q, i) => {
    let x = 0, y = 0, many = 0
    const w = closed ? wide : Math.min(wide, i, n - 1 - i)
    for (let k = -w; k <= w; k++) {
      const a = p[(i + k + n) % n]
      x += a[0]
      y += a[1]
      many++
    }
    return many ? [x / many, y / many] : q
  })
}

/** the few points that a soft line needs to look like this one. close together in tight bends, far apart where it's straight */
export function fewer(line: Line, closed: boolean, off = 0.22, least = 1, most = 4.5): Line {
  if (line.length < 2) return line.map(half)
  const p = along(line, 0.25, closed), n = p.length
  if (n < 6) return line.map(half)
  const all = closed ? [...p, p[0]] : p, far = (a: Pt, b: Pt, c: Pt) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], long = Math.hypot(dx, dy) || 1e-6
    return Math.abs(dx * (c[1] - a[1]) - dy * (c[0] - a[0])) / long
  }
  const out: Line = [all[0]]
  let i = 0
  while (i < all.length - 1) {
    let k = Math.min(all.length - 1, i + Math.round(least / 0.25))
    for (; k < all.length - 1 && (k - i) * 0.25 < most; k++) {
      let worst = 0
      for (let m = i + 1; m < k; m++) worst = Math.max(worst, far(all[i], all[k], all[m]))
      if (worst > off) break
    }
    out.push(all[k])
    i = k
  }
  if (closed) {
    out.pop()
    if (out.length > 4 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < least * 0.7) out.pop()
  }
  return out.map(half)
}

export const longOf = (p: Line) => p.reduce((s, q, i) => s + (i ? Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0)
