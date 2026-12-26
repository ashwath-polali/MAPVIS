import { biggestOutline } from '../blocks/draw/outline.ts'

// what somebody painted with a brush, and how it gets into plan.json and island.json

export type Shape = { box?: [number, number, number, number]; poly?: [number, number][]; oval?: [number, number, number, number] }

/** a painted part of the island. what the engine wrote by hand stays the way it is until somebody paints over it */
export class Paint {
  mask: Uint8Array
  shapes: { of: Shape; on: Uint8Array }[] = []
  readonly w: number
  readonly h: number
  constructor(w: number, h: number, of: Shape[] = []) {
    this.w = w
    this.h = h
    this.mask = new Uint8Array(w * h)
    for (const s of of) {
      const on = filled(s, w, h)
      if (!s.box) this.shapes.push({ of: s, on })
      on.forEach((v, i) => { if (v) this.mask[i] = 1 })
    }
  }
  set(p: number, on: boolean) {
    this.mask[p] = on ? 1 : 0
    if (!on) this.shapes = this.shapes.filter((s) => !s.on[p])
  }
  /** the fewest boxes that are easy to find, next to the shapes that were there */
  list(): Shape[] {
    const { w, h, shapes } = this, rest = Uint8Array.from(this.mask), out: [number, number, number, number][] = []
    for (const s of shapes) s.on.forEach((v, i) => { if (v) rest[i] = 0 })
    let open = new Map<string, [number, number, number, number]>()
    for (let y = 0; y < h; y++) {
      const next: typeof open = new Map()
      for (let x = 0; x < w; x++) {
        if (!rest[y * w + x]) continue
        const x0 = x
        while (x + 1 < w && rest[y * w + x + 1]) x++
        const key = `${x0} ${x}`, up = open.get(key)
        if (up) up[3] = y
        else out.push([x0, y, x, y])
        next.set(key, up ?? out[out.length - 1])
      }
      open = next
    }
    return [...shapes.map((s) => s.of), ...out.map((box) => ({ box }))]
  }
  copy() {
    const c = new Paint(this.w, this.h)
    c.mask.set(this.mask)
    c.shapes = [...this.shapes]
    return c
  }
}

function filled(s: Shape, w: number, h: number): Uint8Array {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), x = c.getContext('2d', { willReadFrequently: true })!, out = new Uint8Array(w * h)
  if (s.box) {
    const [a, b, d, e] = s.box
    for (let y = Math.max(0, b); y <= Math.min(h - 1, e); y++) out.fill(1, y * w + Math.max(0, a), y * w + Math.min(w - 1, d) + 1)
    return out
  }
  x.beginPath()
  if (s.oval) x.ellipse(s.oval[0], s.oval[1], s.oval[2], s.oval[3], 0, 0, 7)
  s.poly?.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b)))
  x.fill()
  const d = x.getImageData(0, 0, w, h).data
  for (let i = 0; i < w * h; i++) out[i] = d[i * 4 + 3] > 127 ? 1 : 0
  return out
}

export const GROUNDS = ['wood', 'stone', 'grass', 'sand', 'dirt', 'snow'] as const
export type Ground = (typeof GROUNDS)[number]
export type Patch = [Ground, ...number[]]

/** painted grounds as the outlines the game reads. small ones come first, because the first one he stands on counts */
export function patches(of: Uint8Array, w: number, h: number): Patch[] {
  const seen = new Uint8Array(w * h), out: { size: number; patch: Patch }[] = []
  for (let i = 0; i < w * h; i++) {
    if (!of[i] || seen[i]) continue
    const kind = of[i], line = [i], one = new Uint8Array(w * h)
    let size = 0
    seen[i] = 1
    while (line.length) {
      const p = line.pop()!, x = p % w
      one[p] = 1
      size++
      for (const q of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < w * h && of[q] === kind && !seen[q]) { seen[q] = 1; line.push(q) }
    }
    if (size <= 12) continue
    // a strip one pixel wide has no corners left, and the game doesn't take a patch with fewer than three
    const outline = fewer(biggestOutline(one, w, h), 1.2)
    if (outline.length > 2) out.push({ size, patch: [GROUNDS[kind - 1], ...outline.flat()] })
  }
  return out.sort((a, b) => a.size - b.size).map((q) => q.patch)
}

/** and back into paint */
export function unpatched(list: Patch[], w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h)
  for (const [kind, ...n] of [...list].reverse()) {
    const poly = Array.from({ length: n.length / 2 }, (_, i): [number, number] => [n[i * 2], n[i * 2 + 1]]), on = filled({ poly }, w, h), k = GROUNDS.indexOf(kind) + 1
    if (k) on.forEach((v, i) => { if (v) out[i] = k })
  }
  return out
}

/** the same line with fewer points, never further off than this many pixels */
export function fewer(line: [number, number][], off: number): [number, number][] {
  if (line.length < 4) return line
  const keep = new Uint8Array(line.length), todo: [number, number][] = [[0, line.length - 1]]
  keep[0] = keep[line.length - 1] = 1
  while (todo.length) {
    const [a, b] = todo.pop()!, [ax, ay] = line[a], [bx, by] = line[b], l = Math.hypot(bx - ax, by - ay)
    let most = 0, at = -1
    for (let i = a + 1; i < b; i++) {
      const [x, y] = line[i], d = l ? Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / l : Math.hypot(x - ax, y - ay)
      if (d > most) [most, at] = [d, i]
    }
    if (most > off) { keep[at] = 1; todo.push([a, at], [at, b]) }
  }
  return line.filter((_, i) => keep[i])
}

type Line = [number, number][]
/** the place on a line that somebody wants to pull. between two of its points it gets a new one there. null when he isn't close enough to it */
export function grab(line: Line, closed: boolean, p: { x: number; y: number }, reach: number): { i: number; points: Line } | null {
  const far = line.map(([x, y]) => Math.hypot(x - p.x, y - p.y)), i = far.indexOf(Math.min(...far))
  if (far[i] <= reach) return { i, points: line }
  let best: { i: number; points: Line } | null = null, least = reach
  const all = closed ? [...line, line[0]] : line
  for (let n = 1; n < all.length; n++) {
    const [ax, ay] = all[n - 1], [bx, by] = all[n], long = (bx - ax) ** 2 + (by - ay) ** 2
    const t = long ? Math.max(0, Math.min(1, ((p.x - ax) * (bx - ax) + (p.y - ay) * (by - ay)) / long)) : 0, x = Math.round(ax + (bx - ax) * t), y = Math.round(ay + (by - ay) * t), d = Math.hypot(p.x - x, p.y - y)
    if (d <= least) [least, best] = [d, { i: n, points: [...line.slice(0, n), [x, y], ...line.slice(n)] }]
  }
  return best
}

/** the line after somebody pulled that place somewhere else. what's close goes along a little, so it bends and doesn't get a corner. the ends only move when he pulls them */
export function bend({ i, points }: { i: number; points: Line }, closed: boolean, to: { x: number; y: number }, wide = 70): Line {
  const steps = points.map((q, n) => { const b = points[(n + 1) % points.length]; return Math.hypot(b[0] - q[0], b[1] - q[1]) }), all = steps.reduce((a, b) => a + b, 0)
  const at = points.map((_, n) => steps.slice(0, n).reduce((a, b) => a + b, 0)), dx = to.x - points[i][0], dy = to.y - points[i][1]
  return points.map(([x, y], n): [number, number] => {
    const off = Math.abs(at[n] - at[i]), far = closed ? Math.min(off, all - off) : off, end = !closed && (n === 0 || n === points.length - 1)
    const w = n === i ? 1 : end || far >= wide ? 0 : (1 - (far / wide) ** 2) ** 2
    return [Math.round(x + dx * w), Math.round(y + dy * w)]
  })
}
