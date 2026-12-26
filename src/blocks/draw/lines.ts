export type Pt = [number, number]
export type Line = Pt[]

/** whole numbers the way numpy rounds them */
export function even(v: number) {
  const f = Math.floor(v), d = v - f
  return d < 0.5 ? f : d > 0.5 ? f + 1 : f % 2 === 0 ? f : f + 1
}

export function area(p: Line) {
  let a = 0
  for (let i = 0; i < p.length; i++) {
    const [x, y] = p[i], [u, v] = p[(i + 1) % p.length]
    a += x * v - u * y
  }
  return a / 2
}

export const roundTheSameWay = (p: Line): Line => (area(p) > 0 ? p : [...p].reverse())

export function oval(cx: number, cy: number, rx: number, ry = rx, n = 40): Line {
  return Array.from({ length: n }, (_, i) => {
    const a = (i * 2 * Math.PI) / n
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]
  })
}

/** a line made wide */
export function strip(p: Line, wide: number): Line {
  const n = p.length
  const left: Line = [], right: Line = []
  for (let i = 0; i < n; i++) {
    const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)]
    const k = i > 0 && i < n - 1 ? 2 : 1
    const dx = (b[0] - a[0]) / k, dy = (b[1] - a[1]) / k
    const long = Math.max(Math.hypot(dx, dy), 1e-6), w = wide / 2
    const nx = -dy / long, ny = dx / long
    left.push([p[i][0] + nx * w, p[i][1] + ny * w])
    right.push([p[i][0] - nx * w, p[i][1] - ny * w])
  }
  return roundTheSameWay([...left, ...right.reverse()])
}

/** the same points with a soft line through them */
export function curve(p: Line, closed = true, per = 6): Line {
  const n = p.length
  if (n < 3) return p
  const at = (i: number) => (closed ? p[((i % n) + n) % n] : p[Math.min(Math.max(i, 0), n - 1)])
  const out: Line = []
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2)
    for (let k = 0; k < per; k++) {
      const t = k / per
      const one = (j: 0 | 1) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3)
      out.push([one(0), one(1)])
    }
  }
  if (!closed) out.push(p[n - 1])
  return out
}

/** points a set distance apart on a line */
export function along(pts: Line, every: number, closed = true): Line {
  const p = closed ? [...pts, pts[0]] : pts
  const far = [0]
  for (let i = 1; i < p.length; i++) far.push(far[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]))
  const total = far[far.length - 1], n = Math.max(closed ? 3 : 1, even(total / every))
  const out: Line = []
  let j = 0
  for (let i = 0; i < (closed ? n : n + 1); i++) {
    const at = i === n ? total : i * (total / n)
    while (j < far.length - 2 && far[j + 1] <= at) j++
    const long = far[j + 1] - far[j], t = long ? (at - far[j]) / long : 0
    out.push([p[j][0] + (p[j + 1][0] - p[j][0]) * t, p[j][1] + (p[j + 1][1] - p[j][1]) * t])
  }
  return out
}

/** is a spot inside an outline, its edge counts as inside */
export function inside(p: Line, x: number, y: number) {
  let hit = false
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [ax, ay] = p[j], [bx, by] = p[i]
    const side = (bx - ax) * (y - ay) - (by - ay) * (x - ax)
    if (Math.abs(side) < 1e-6 && x >= Math.min(ax, bx) - 1e-6 && x <= Math.max(ax, bx) + 1e-6 && y >= Math.min(ay, by) - 1e-6 && y <= Math.max(ay, by) + 1e-6) return true
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit
  }
  return hit
}

/** how far a spot is from a line */
export function offLine(p: Line, x: number, y: number, closed = false) {
  let best = Infinity
  for (let i = closed ? 0 : 1; i < p.length; i++) {
    const [ax, ay] = p[(i || p.length) - 1], [bx, by] = p[i]
    const dx = bx - ax, dy = by - ay, long = dx * dx + dy * dy
    const t = long ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / long)) : 0
    best = Math.min(best, Math.hypot(x - ax - dx * t, y - ay - dy * t))
  }
  return best
}

export function middle(p: Line): Pt {
  let x = 0, y = 0
  for (const q of p) (x += q[0]), (y += q[1])
  return [x / p.length, y / p.length]
}
