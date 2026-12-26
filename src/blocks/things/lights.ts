import { GLOW, color } from '../draw/colors.ts'
import type { Pt } from '../draw/lines.ts'
import { oval, strip } from '../draw/lines.ts'
import { STEP, THING, atX, atY } from '../draw/space.ts'
import type { Draw, Stand } from './stand.ts'
import { hold } from './stand.ts'

export function bulb(t: Stand, x: number, y: number, z: number, r = 2.6) {
  t.pen.blot(0, 0, r, r * 1.1, [x, y, z], t.b.kind === 'lights' && t.b.color ? color(t.b.color) : GLOW, 0.5)
}

/** a lamp on a post, or a tall one with two heads */
export const lamp: Draw = (t) => {
  const { pen, b, x, y, z } = t, two = (b.heads ?? 1) === 2, top = [x, y, z + (b.h ?? (two ? 6 : 2.6))]
  pen.wire([x, y, z], top, 2, 'dark')
  if (two) pen.card([[-8, -1], [8, -1], [8, 1], [-8, 1]], top, 'dark', 0.3)
  for (const [dx, dy] of two ? [[-8, 5], [8, 5]] : [[0, 0]]) {
    pen.blot(dx, dy - 1, 3.2, 3.6, top, GLOW, 0.5)
    pen.card([[dx - 3.4, dy - 4], [dx + 3.4, dy - 4], [dx, dy - 7]], top, 'dark', 0.55)
  }
  hold(t, oval(x, y, 0.22, 0.22, 8))
}

/** a line that sags between two points, on posts if it has any */
function string(t: Stand, sag: number, posts: boolean) {
  const { pen, b, z } = t, a = b.from!, e = b.to as Pt, h = b.h ?? 6.5, h2 = b.h2 ?? h, z1 = t.floor(...e) ?? z
  const spot = (k: number) => [a[0] + (e[0] - a[0]) * k, a[1] + (e[1] - a[1]) * k, z + h + (z1 + h2 - z - h) * k - sag * 4 * k * (1 - k)]
  if (posts)
    for (const [p, q, up] of ([[a, z, h], [e, z1, h2]] as [Pt, number, number][]).filter((_, i) => (b as { ends?: boolean[] }).ends?.[i] !== false)) {
      pen.wire([...p, q], [...p, q + up], 2.4, 'dark')
      hold(t, oval(p[0], p[1], 0.25, 0.25, 8))
    }
  for (let i = 0; i < 16; i++) pen.wire(spot(i / 16), spot((i + 1) / 16), 1, [70, 54, 72])
  return spot
}

/** a string of lamps between two posts. it goes over his head */
export const lights: Draw = (t) => {
  const { b } = t, e = b.to as Pt, spot = string(t, b.sag ?? 1.5, b.post !== false)
  const n = Math.max(3, Math.trunc(Math.hypot(e[0] - b.from![0], e[1] - b.from![1]) * 0.55))
  for (let i = 1; i < n; i++) {
    const [x, y, z] = spot(i / n)
    bulb(t, x, y, z - 0.4)
  }
}

/** a string of little flags, or of photos that dry on a line */
export const bunting: Draw = (t) => {
  const { b, pen } = t, spot = string(t, b.sag ?? 1.2, !!b.post), photos = b.of === 'photos'
  const colors = (b.colors ?? (photos ? ['cream', 'gold', 'rose'] : b.color ? [b.color, 'cream'] : ['red', 'cream', 'teal'])).map((c) => color(c))
  const p = spot(0), q = spot(1), long = Math.hypot(atX(q[0], q[1]) - atX(p[0], p[1]), atY(q[0], q[1], q[2]) - atY(p[0], p[1], p[2]))
  const n = Math.max(3, Math.trunc(long / (photos ? 11 : 9)))
  const shape: Pt[] = photos ? [[-3.5, 1], [3.5, 1], [3.5, 9], [-3.5, 9]] : [[-3, 0], [3, 0], [0, 7]]
  if (b.of === 'nothing') for (let i = 0; i < 24; i++) pen.wire(spot(i / 24), spot((i + 1) / 24), 1.8, color(b.color ?? '#8a6a48'))
  else for (let i = 0; i < n; i++) pen.card(shape, spot((i + 0.5) / n), colors[i % colors.length], 0.3)
  if (!t.solid.length) t.over.push(strip([b.from!, b.to as Pt], 0.3))
}

export const flag: Draw = (t) => {
  const { pen, b, x, y, z } = t, h = b.h ?? 6, w = (b.wide ?? 1.9) * STEP, side = (b.to ?? 'left') === 'left' ? -1 : 1
  pen.wire([x, y, z], [x, y, z + h], 2, 'dark')
  pen.card([[0, 0], [side * w, 2], [side * w * 0.82, 5.5], [side * w, 9], [0, 8]], [x, y, z + h], color(b.color ?? 'red'), 0.3)
  hold(t, oval(x, y, 0.22, 0.22, 8))
}

export const floodlight: Draw = (t) => {
  const { pen, b, x, y, z } = t, h = b.h ?? 12, w = b.wide ?? 2.6, top = z + h
  pen.wire([x, y, z], [x, y, top], 4, [74, 72, 98])
  pen.wire([x + 0.1, y, z], [x + 0.1, y, top], 1.4, [206, 160, 126], 0.2)
  pen.face([[x, y - w / 2, top - 0.2], [x, y + w / 2, top - 0.2], [x, y + w / 2, top + 1.5], [x, y - w / 2, top + 1.5]], [70, 70, 96], THING, [1, 0, 0])
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) pen.blot(0, 0, 2.1, 2.3, [x + 0.1, y + ((i - 1.5) * w) / 4, top + 0.25 + j * 0.75], [255, 246, 214], 0.3)
  hold(t, oval(x, y, 0.4, 0.4, 8))
}

/** a camp fire, or a brazier on a stand */
export const fire: Draw = (t) => {
  const { pen, b, x, y, z } = t, up = b.h ?? 0.3
  pen.drum(x, y, z, z + up, 0.55, 'slate', 0.75, 12)
  for (const [dx, h, w, c] of [[0, 15, 5, [236, 96, 48]], [-1, 11, 3.6, [250, 160, 64]], [0, 7, 2.2, [255, 236, 150]]] as [number, number, number, [number, number, number]][])
    pen.card([[-w, 0], [-w * 0.8, -h * 0.45], [dx, -h], [w * 0.8, -h * 0.5], [w, 0]], [x, y, z + up], c, 0.5)
  hold(t, oval(x, y, 0.75, 0.75, 12))
}
