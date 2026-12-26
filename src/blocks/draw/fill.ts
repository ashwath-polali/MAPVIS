// fills shapes with the same pixels opencv would

const ONE = 65536, HALF = 32768

export class Mask {
  data: Uint8Array
  w = 0
  h = 0

  constructor(w = 0, h = 0) {
    this.data = new Uint8Array(w * h)
    this.w = w
    this.h = h
  }

  /** empty again, in a new size */
  fresh(w: number, h: number) {
    if (this.data.length < w * h) this.data = new Uint8Array(w * h * 2)
    else this.data.fill(0, 0, w * h)
    this.w = w
    this.h = h
    return this
  }
}

/** both ends pulled inside the picture. false when nothing of the line is in it */
function clip(w: number, h: number, q: number[]) {
  const right = w - 1, bottom = h - 1
  const code = (x: number, y: number) => (x < 0 ? 1 : 0) + (x > right ? 2 : 0) + (y < 0 ? 4 : 0) + (y > bottom ? 8 : 0)
  let a = code(q[0], q[1]), b = code(q[2], q[3])
  if ((a & b) === 0 && (a | b) !== 0) {
    if (a & 12) {
      const to = a < 8 ? 0 : bottom
      q[0] += Math.trunc(((to - q[1]) * (q[2] - q[0])) / (q[3] - q[1]))
      q[1] = to
      a = (q[0] < 0 ? 1 : 0) + (q[0] > right ? 2 : 0)
    }
    if (b & 12) {
      const to = b < 8 ? 0 : bottom
      q[2] += Math.trunc(((to - q[3]) * (q[2] - q[0])) / (q[3] - q[1]))
      q[3] = to
      b = (q[2] < 0 ? 1 : 0) + (q[2] > right ? 2 : 0)
    }
    if ((a & b) === 0 && (a | b) !== 0) {
      if (a) {
        const to = a === 1 ? 0 : right
        q[1] += Math.trunc(((to - q[0]) * (q[3] - q[1])) / (q[2] - q[0]))
        q[0] = to
        a = 0
      }
      if (b) {
        const to = b === 1 ? 0 : right
        q[3] += Math.trunc(((to - q[2]) * (q[3] - q[1])) / (q[2] - q[0]))
        q[2] = to
        b = 0
      }
    }
  }
  return (a | b) === 0
}

const ends = [0, 0, 0, 0]

export function thin(m: Mask, x0: number, y0: number, x1: number, y1: number) {
  const { data, w, h } = m
  if (x0 < 0 || y0 < 0 || x1 < 0 || y1 < 0 || x0 >= w || x1 >= w || y0 >= h || y1 >= h) {
    ends[0] = x0
    ends[1] = y0
    ends[2] = x1
    ends[3] = y1
    if (!clip(w, h, ends)) return
    ;[x0, y0, x1, y1] = ends
  }
  let dx = x1 - x0, dy = y1 - y0, x = x0, y = y0
  if (dx < 0) {
    dx = -dx
    dy = -dy
    x = x1
    y = y1
  }
  let down = w
  if (dy < 0) {
    dy = -dy
    down = -w
  }
  let main = 1, side = down
  if (dy > dx) {
    ;[dx, dy] = [dy, dx]
    main = down
    side = 1
  }
  let err = dx - 2 * dy, p = y * w + x
  for (let n = dx; n >= 0; n--) {
    data[p] = 1
    if (err < 0) {
      err += 2 * dx
      p += side
    }
    err -= 2 * dy
    p += main
  }
}

interface Edge { y0: number; y1: number; x: number; dx: number }

/** a thin line between spots that are not whole pixels */
function fine(m: Mask, ax: number, ay: number, bx: number, by: number) {
  const dot = (x: number, y: number) => {
    if (x >= 0 && y >= 0 && x < m.w && y < m.h) m.data[y * m.w + x] = 1
  }
  const flat = Math.abs(bx - ax) > Math.abs(by - ay)
  if (!flat) [ax, ay, bx, by] = [ay, ax, by, bx]
  if (ax > bx) [ax, ay, bx, by] = [bx, by, ax, ay]
  const step = (by - ay) / Math.max(1e-9, bx - ax)
  for (let i = Math.floor(ax + 0.5); i <= Math.floor(bx + 0.5); i++) {
    const k = Math.floor(ay + (i - ax) * step + 0.5)
    if (flat) dot(i, k)
    else dot(k, i)
  }
}

/** a filled outline. points are flat x, y whole numbers with `shift` bits behind the dot */
export function fillPoly(m: Mask, p: ArrayLike<number>, shift = 0, soft = false) {
  const n = p.length >> 1, up = ONE / (1 << shift), half = (1 << shift) >> 1
  const { data, w, h } = m
  const edges: Edge[] = []
  let ax = p[2 * n - 2] * up, ay = (p[2 * n - 1] + half) >> shift
  for (let i = 0; i < n; i++) {
    const bx = p[2 * i] * up, by = (p[2 * i + 1] + half) >> shift
    const sx = Math.floor((ax + HALF) / ONE), tx = Math.floor((bx + HALF) / ONE)
    if (soft) fine(m, ax / ONE, p[2 * ((i || n) - 1) + 1] / (1 << shift), bx / ONE, p[2 * i + 1] / (1 << shift))
    else thin(m, sx, ay, tx, by)
    let cx = ax, cy = ay, ex = bx, ey = by
    if (sx < 0 || tx < 0 || ay < 0 || by < 0 || sx >= w || tx >= w || ay >= h || by >= h) {
      const q = [sx, ay, tx, by]
      clip(w, h, q)
      if (q[1] !== q[3]) {
        cy = q[1]
        ey = q[3]
        cx = q[0] * ONE
        ex = q[2] * ONE
      }
    }
    if (ay !== by) {
      const dx = Math.trunc((ex - cx) / (ey - cy))
      edges.push(ay < by ? { y0: ay, y1: by, x: cx + (ay - cy) * dx, dx } : { y0: by, y1: ay, x: ex + (by - ey) * dx, dx })
    }
    ax = bx
    ay = by
  }
  if (edges.length < 2) return
  edges.sort((a, b) => a.y0 - b.y0 || a.x - b.x || a.dx - b.dx)
  let last = 0
  for (const e of edges) last = Math.max(last, e.y1)
  last = Math.min(last, h)
  let on: Edge[] = [], k = 0
  for (let y = edges[0].y0; y < last; y++) {
    let j = 0
    for (let i = 0; i < on.length; i++) if (on[i].y1 !== y) on[j++] = on[i]
    on.length = j
    let more = false
    while (k < edges.length && edges[k].y0 === y) {
      on.push(edges[k++])
      more = true
    }
    if (more || on.length > 2) on.sort((a, b) => a.x - b.x)
    else if (on.length === 2 && on[0].x > on[1].x) on = [on[1], on[0]]
    for (let i = 0; i + 1 < on.length; i += 2) {
      if (y >= 0) {
        const from = Math.max(0, Math.ceil(on[i].x / ONE)), to = Math.min(w - 1, Math.floor(on[i + 1].x / ONE))
        if (to >= from) data.fill(1, y * w + from, y * w + to + 1)
      }
    }
    for (const e of on) e.x += e.dx
  }
}

/** a filled circle round a pixel */
function disc(m: Mask, cx: number, cy: number, r: number) {
  const row = (y: number, x0: number, x1: number) => {
    if (y < 0 || y >= m.h) return
    const a = Math.max(0, x0), b = Math.min(m.w - 1, x1)
    if (b >= a) m.data.fill(1, y * m.w + a, y * m.w + b + 1)
  }
  let err = 0, dx = r, dy = 0, plus = 1, minus = (r << 1) - 1
  while (dx >= dy) {
    row(cy - dy, cx - dx, cx + dx)
    row(cy + dy, cx - dx, cx + dx)
    row(cy - dx, cx - dy, cx + dy)
    row(cy + dx, cx - dy, cx + dy)
    dy++
    err += plus
    plus += 2
    const k = err <= 0 ? 0 : 1
    if (k) {
      err -= minus
      dx--
      minus -= 2
    }
  }
}

/** a line of points with a thickness, round at its corners */
export function thick(m: Mask, p: ArrayLike<number>, closed: boolean, wide: number) {
  const n = p.length >> 1, odd = wide & 1, half = wide * HALF
  for (let i = closed ? 0 : 1; i < n; i++) {
    const j = (i || n) - 1
    const ax = p[2 * j] * ONE, ay = p[2 * j + 1] * ONE, bx = p[2 * i] * ONE, by = p[2 * i + 1] * ONE
    const dx = (ax - bx) / ONE, dy = (by - ay) / ONE, long = dx * dx + dy * dy
    if (long > 1e-12) {
      const r = (half + odd * HALF) / Math.sqrt(long), ox = Math.round(dy * r), oy = Math.round(dx * r)
      const q = [ax + ox, ay + oy, ax - ox, ay - oy, bx - ox, by - oy, bx + ox, by + oy]
      fillPoly(m, q, 16, true)
    }
    const r = Math.floor((half + HALF) / ONE)
    disc(m, p[2 * j], p[2 * j + 1], r)
    disc(m, p[2 * i], p[2 * i + 1], r)
  }
}
