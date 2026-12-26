import { WATER, Wrong, color, shades } from '../draw/colors.ts'
import type { Line } from '../draw/lines.ts'
import { along, oval, strip } from '../draw/lines.ts'
import { THING } from '../draw/space.ts'
import type { Draw } from './stand.ts'
import { hold, holdBox } from './stand.ts'

const CORNERS = [[-1, -1], [1, -1], [-1, 1], [1, 1]]

export const table: Draw = (t) => {
  const { pen, b, x, y, z } = t, [a, d] = b.size ?? [2.6, 1.6], h = b.h ?? 1.2
  for (const [i, j] of CORNERS) pen.wire([x + i * a * 0.42, y + j * d * 0.42, z], [x + i * a * 0.42, y + j * d * 0.42, z + h], 2.4, 'dark')
  pen.box(x - a / 2, y - d / 2, z + h - 0.25, x + a / 2, y + d / 2, z + h, b.color ?? 'wood')
  if (b.cloth) pen.box(x - a * 0.4, y - d * 0.4, z + h, x + a * 0.4, y + d * 0.4, z + h + 0.05, b.cloth)
  holdBox(t, x - a / 2, y - d / 2, x + a / 2, y + d / 2)
}

export const bench: Draw = (t) => {
  const { pen, b, x, y, z } = t, long = b.wide ?? 2.8, wide = (b.faces ?? 'x') === 'y', [a, d] = wide ? [long, 0.8] : [0.8, long], c = b.color ?? 'wood'
  pen.box(x - a * 0.46, y - d * 0.46, z, x + a * 0.46, y + d * 0.46, z + 0.45, 'dark')
  pen.box(x - a / 2, y - d / 2, z + 0.45, x + a / 2, y + d / 2, z + 0.7, c)
  if (b.back) pen.box(x - a / 2, y - d / 2, z + 0.7, wide ? x + a / 2 : x - a / 2 + 0.2, wide ? y - d / 2 + 0.2 : y + d / 2, z + 1.7, c)
  holdBox(t, x - a / 2, y - d / 2, x + a / 2, y + d / 2)
}

export const chair: Draw = (t) => {
  const { pen, b, x, y, z } = t, r = 0.45, c = b.color ?? 'wood'
  pen.box(x - r, y - r, z, x + r, y + r, z + 0.75, c)
  const backs: Record<string, number[]> = { x: [x - r, y - r, x - r + 0.18, y + r], y: [x - r, y - r, x + r, y - r + 0.18], back: [x + r - 0.18, y - r, x + r, y + r], left: [x - r, y + r - 0.18, x + r, y + r] }
  const back = backs[b.faces ?? 'x']
  if (!back) throw new Wrong(`${b.name}: a chair faces x, y, back or left`)
  pen.box(back[0], back[1], z + 0.75, back[2], back[3], z + 1.8, c)
  holdBox(t, x - r, y - r, x + r, y + r)
}

export const crate: Draw = (t) => {
  const { pen, b, x, y, z } = t, r = (b.wide ?? 1.2) / 2
  pen.box(x - r, y - r, z, x + r, y + r, z + (b.h ?? r * 2), b.color ?? 'wood')
  holdBox(t, x - r, y - r, x + r, y + r)
}

export const barrel: Draw = (t) => {
  const { pen, b, x, y, z } = t, r = (b.wide ?? 1) / 2
  pen.drum(x, y, z, z + (b.h ?? 1.25), r, b.color ?? 'wood', r, 14)
  hold(t, oval(x, y, r, r, 12))
}

/** a market stall with a striped cloth roof */
export const stall: Draw = (t) => {
  const { pen, b, x, y, z } = t, [a, d] = b.size ?? [4, 2.6], h = b.h ?? 3.8, wide = (b.faces ?? 'x') === 'x', n = 7
  pen.box(x - a * 0.42, y - d * 0.42, z, x + a * 0.42, y + d * 0.42, z + 1.2, 'wood', color(b.goods ?? 'orange'))
  for (const [i, j] of CORNERS) pen.wire([x + (i * a) / 2, y + (j * d) / 2, z], [x + (i * a) / 2, y + (j * d) / 2, z + h], 2.2, 'dark')
  const two = [color(b.color ?? 'red'), color(b.color2 ?? 'cream')], hi = z + h + 0.9, lo = z + h - 0.3
  for (let i = 0; i < n; i++) {
    const t0 = i / n - 0.5, t1 = (i + 1) / n - 0.5
    const q = wide
      ? [[x - a / 2, y + d * t0 * 1.1, hi], [x - a / 2, y + d * t1 * 1.1, hi], [x + a / 2 + 0.5, y + d * t1 * 1.1, lo], [x + a / 2 + 0.5, y + d * t0 * 1.1, lo]]
      : [[x + a * t0 * 1.1, y - d / 2, hi], [x + a * t1 * 1.1, y - d / 2, hi], [x + a * t1 * 1.1, y + d / 2 + 0.5, lo], [x + a * t0 * 1.1, y + d / 2 + 0.5, lo]]
    pen.face(q, two[i % 2], THING, wide ? [0.3, 0, 1] : [0, 0.3, 1])
  }
  holdBox(t, x - a / 2, y - d / 2, x + a / 2, y + d / 2)
}

export const fountain: Draw = (t) => {
  const { pen, b, x, y, z } = t, r = (b.wide ?? 4) / 2
  const pool = (k: number, h: number, n: number) => pen.face(oval(x, y, r * k, r * k, n).map((q) => [...q, z + h]), WATER[1], THING, [0, 0, 1], { glow: true, shadow: false })
  pen.drum(x, y, z, z + 0.8, r, 'stone', r, 24)
  pool(0.82, 0.82, 24)
  pen.drum(x, y, z + 0.8, z + 2, r * 0.16, 'stone', r * 0.16, 10)
  pen.drum(x, y, z + 2, z + 2.3, r * 0.46, 'stone', r * 0.46, 16)
  pool(0.36, 2.32, 16)
  pen.wire([x, y, z + 2.3], [x, y, z + 3.4], 2.2, WATER[0], 0.4)
  for (const k of [-1, 1]) {
    const q = [x + k * r * 0.34, y - k * r * 0.34]
    pen.wire([...q, z + 2.2], [...q, z + 0.9], 1.8, WATER[0], 0.6)
  }
  hold(t, oval(x, y, r, r, 24))
}

export const fence: Draw = (t) => {
  const { pen, b, z } = t, p = b.along!, h = b.h ?? 1.4, c = b.color ?? 'wood', posts: Line = []
  for (let i = 1; i < p.length; i++) posts.push(...along([p[i - 1], p[i]], b.gap ?? 1.6, false))
  for (const q of posts) pen.wire([...q, z], [...q, z + h], 2.2, shades(c)[2])
  for (const k of [0.5, 0.92]) for (let i = 1; i < p.length; i++) pen.wire([...p[i - 1], z + h * k], [...p[i], z + h * k], 1.8, color(c), 0.14)
  hold(t, strip(p, 0.36))
}
