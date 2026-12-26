import type { Line, Pt } from './lines.ts'
import { area } from './lines.ts'

const TINY = 1e-9
const same = (a: Pt, b: Pt) => Math.abs(a[0] - b[0]) < 1e-7 && Math.abs(a[1] - b[1]) < 1e-7
const cross = (ax: number, ay: number, bx: number, by: number) => ax * by - ay * bx

/** where the edges of one outline have to be split because the other one touches them there */
function split(p: Line, other: Line): Line[] {
  return p.map((a, i) => {
    const b = p[(i + 1) % p.length], dx = b[0] - a[0], dy = b[1] - a[1], long = dx * dx + dy * dy
    const at: number[] = []
    other.forEach((c, j) => {
      const d = other[(j + 1) % other.length], ex = d[0] - c[0], ey = d[1] - c[1]
      const k = cross(dx, dy, ex, ey)
      if (Math.abs(k) > TINY) {
        const t = cross(c[0] - a[0], c[1] - a[1], ex, ey) / k, u = cross(c[0] - a[0], c[1] - a[1], dx, dy) / k
        if (t > TINY && t < 1 - TINY && u > -TINY && u < 1 + TINY) at.push(t)
      } else {
        const t = ((c[0] - a[0]) * dx + (c[1] - a[1]) * dy) / long
        if (t > TINY && t < 1 - TINY && Math.abs(cross(dx, dy, c[0] - a[0], c[1] - a[1])) / Math.sqrt(long) < 1e-7) at.push(t)
      }
    })
    const line: Line = [a]
    for (const t of at.sort((x, y) => x - y)) {
      const q: Pt = [a[0] + dx * t, a[1] + dy * t]
      if (!same(q, line[line.length - 1]) && !same(q, b)) line.push(q)
    }
    return [...line, b]
  })
}

/** 1 inside, 0 on the edge, -1 outside */
function where(p: Line, x: number, y: number) {
  let hit = false
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [ax, ay] = p[j], [bx, by] = p[i], dx = bx - ax, dy = by - ay, long = Math.hypot(dx, dy)
    const t = long ? ((x - ax) * dx + (y - ay) * dy) / long : 0
    if (t > -1e-7 && t < long + 1e-7 && Math.abs(cross(dx, dy, x - ax, y - ay)) < 1e-7 * Math.max(1, long)) return 0
    if (ay > y !== by > y && x < (dx * (y - ay)) / dy + ax) hit = !hit
  }
  return hit ? 1 : -1
}

type Edge = { a: Pt; b: Pt; own: boolean; used?: boolean }

/** what is left of an outline when a rectangle is cut out of it. both run the same way round, and what comes back starts where shapely starts it */
export function without(p: Line, r: Line): Line[] {
  const edges: Edge[] = []
  const go = (line: Line, own: boolean, keep: (x: number, y: number, a: Pt, b: Pt) => boolean) => {
    for (let i = line.length - 1; i > 0; i--) {
      const a = line[i - 1], b = line[i]
      if (keep((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a, b)) edges.push(own ? { a, b, own } : { a: b, b: a, own })
    }
  }
  const along = (x: number, y: number, a: Pt, b: Pt) => {
    for (let i = 0; i < r.length; i++) {
      const c = r[i], d = r[(i + 1) % r.length]
      if (where([c, d], x, y) === 0) return cross(b[0] - a[0], b[1] - a[1], d[0] - c[0], d[1] - c[1]) < 1e-6 && (b[0] - a[0]) * (d[0] - c[0]) + (b[1] - a[1]) * (d[1] - c[1]) > 0
    }
    return false
  }
  const lines = split(p, r)
  for (const line of [...lines.slice(0, -1).reverse(), lines[lines.length - 1]])
    go(line, true, (x, y, a, b) => {
      const at = where(r, x, y)
      return at < 0 || (at === 0 && !along(x, y, a, b))
    })
  for (const line of split(r, p)) go(line, false, (x, y) => where(p, x, y) > 0)
  const out: Line[] = []
  for (const first of edges) {
    if (first.used || !first.own) continue
    const ring: Line = []
    let e: Edge | undefined = first
    while (e && !e.used) {
      e.used = true
      ring.push(e.b)
      const last: Edge = e
      const next: Edge[] = edges.filter((q) => !q.used && same(q.a, last.b))
      const turn = (q: Edge) => Math.atan2(cross(last.b[0] - last.a[0], last.b[1] - last.a[1], q.b[0] - q.a[0], q.b[1] - q.a[1]), (last.b[0] - last.a[0]) * (q.b[0] - q.a[0]) + (last.b[1] - last.a[1]) * (q.b[1] - q.a[1]))
      e = next.sort((s, t) => turn(t) - turn(s))[0]
    }
    if (ring.length > 2 && area(ring) > 0) out.push(ring)
  }
  return out
}

/** outlines with a hole in them, as outlines without one: they get cut in two through the middle of the hole. the seams are where */
export function opened(parts: Line[], hole: Line): { parts: Line[]; seams: Line[] } {
  const at = hole.reduce((s, q) => s + q[0], 0) / hole.length + 0.0137
  // both halves reach a bit into each other, or a line of light would come through
  const left: Line = [[-99, -99], [at - 0.15, -99], [at - 0.15, 99], [-99, 99]], right: Line = [[at + 0.15, -99], [99, -99], [99, 99], [at + 0.15, 99]]
  return { parts: parts.flatMap((p) => [...without(p, left), ...without(p, right)]).flatMap((p) => without(p, hole)), seams: [left, right] }
}
