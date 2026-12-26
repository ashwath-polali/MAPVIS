import { even } from './lines.ts'
import { Mask, fillPoly } from './fill.ts'

export const mask = new Mask()
const ints: number[] = []

/** the slope of a flat shape: how close it is at every pixel. q are its corners on the screen, d how close each corner is */
export function slope(q: number[], d: number[], out: number[]) {
  const n = d.length
  let mx = 0, my = 0, md = 0
  for (let i = 0; i < n; i++) {
    mx += q[2 * i]
    my += q[2 * i + 1]
    md += d[i]
  }
  mx /= n
  my /= n
  md /= n
  let xx = 0, xy = 0, yy = 0, xd = 0, yd = 0
  for (let i = 0; i < n; i++) {
    const x = q[2 * i] - mx, y = q[2 * i + 1] - my, k = d[i] - md
    xx += x * x
    xy += x * y
    yy += y * y
    xd += x * k
    yd += y * k
  }
  const det = xx * yy - xy * xy, all = xx + yy
  let a = 0, b = 0
  if (det > 1e-12 * all * all) {
    a = (xd * yy - yd * xy) / det
    b = (yd * xx - xd * xy) / det
  } else if (all > 0) {
    a = xd / all
    b = yd / all
  }
  out[0] = a
  out[1] = b
  out[2] = md - a * mx - b * my
}

/** marks the pixels of a shape in `mask` and gives the corner of it. false when it is off the picture */
export function mark(q: number[], w: number, h: number, box: number[]) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (let i = 0; i < q.length; i += 2) {
    if (q[i] < x0) x0 = q[i]
    if (q[i] > x1) x1 = q[i]
    if (q[i + 1] < y0) y0 = q[i + 1]
    if (q[i + 1] > y1) y1 = q[i + 1]
  }
  x0 = Math.max(Math.floor(x0) - 1, 0)
  y0 = Math.max(Math.floor(y0) - 1, 0)
  x1 = Math.min(Math.ceil(x1) + 2, w)
  y1 = Math.min(Math.ceil(y1) + 2, h)
  if (x0 >= x1 || y0 >= y1) return false
  mask.fresh(x1 - x0, y1 - y0)
  ints.length = q.length
  for (let i = 0; i < q.length; i += 2) {
    ints[i] = even((q[i] - (x0 + 0.5)) * 16)
    ints[i + 1] = even((q[i + 1] - (y0 + 0.5)) * 16)
  }
  fillPoly(mask, ints, 4)
  box[0] = x0
  box[1] = y0
  box[2] = x1
  box[3] = y1
  return true
}
