import { color } from '../draw/colors.ts'
import { oval, strip } from '../draw/lines.ts'
import { THING } from '../draw/space.ts'
import { pane } from './houses.ts'
import type { Draw } from './stand.ts'
import { hold } from './stand.ts'

const add = (...v: number[][]) => [0, 1, 2].map((i) => v.reduce((s, k) => s + k[i], 0))
const times = (v: number[], k: number) => v.map((a) => a * k)
const up = (z: number) => [0, 0, z]

/** cloth that hangs from two poles */
export const banner: Draw = (t) => {
  const { pen, b, x, y, z } = t, h = b.h ?? 6, w = b.wide ?? 2.4, wide = (b.faces ?? 'x') === 'y', down = b.long ?? 3.6
  const u = wide ? [w / 2, 0, 0] : [0, w / 2, 0], c = [x, y, z]
  for (const k of [1, -1]) {
    const p = add(c, times(u, k))
    pen.wire(p, add(p, up(h)), 2, 'dark')
    hold(t, oval(p[0], p[1], 0.2, 0.2, 8))
  }
  const top = add(c, up(h - 0.2)), l = add(top, times(u, -1)), r = add(top, u)
  pen.face([l, r, add(r, up(-down)), add(top, up(-down - 0.7)), add(l, up(-down))], b.color ?? 'red', THING, wide ? [0, 1, 0] : [1, 0, 0])
}

/** the notice board, with blank paper on it */
export const board: Draw = (t) => {
  const { pen, b, x, y, z } = t, h = b.h ?? 4.6, w = b.wide ?? 3.8, wide = (b.faces ?? 'x') === 'y'
  const u = wide ? [w / 2, 0, 0] : [0, w / 2, 0], out = wide ? [0, 1, 0] : [1, 0, 0], n = times(out, 0.08), c = [x, y, z]
  for (const k of [1, -1]) pen.wire(add(c, times(u, k)), add(c, times(u, k), up(h)), 3, 'dark')
  const quad = (a: number, z0: number, z1: number, off: number) => [[-a, z0], [a, z0], [a, z1], [-a, z1]].map(([k, v]) => add(c, times(u, k), times(n, off), up(v)))
  pen.face(quad(1, h * 0.38, h * 0.94, 1), 'wood', THING, out)
  pen.face(quad(0.88, h * 0.44, h * 0.88, 2), [246, 214, 166], THING, out)
  for (const [a, k] of [[-0.66, 0.5], [-0.2, 0.56], [0.3, 0.48], [0.62, 0.6], [-0.45, 0.7], [0.1, 0.72]])
    pen.face([[-0.13, 0], [0.13, 0], [0.13, 0.12], [-0.13, 0.12]].map(([i, j]) => add(c, times(u, a + i), times(n, 3), up(h * (k + j)))), [255, 246, 226], THING, out, { glow: true, shadow: false })
  const lo = add(c, times(u, -1.12), times(out, -0.5), up(h * 0.94)), hi = add(c, times(u, 1.12), times(out, 0.5), up(h * 1.04))
  pen.box(lo[0], lo[1], lo[2], hi[0], hi[1], hi[2], b.color ?? 'red')
  const p = add(c, times(u, -1.05)), q = add(c, times(u, 1.05))
  hold(t, strip([[p[0], p[1]], [q[0], q[1]]], 0.5))
}

export const screen: Draw = (t) => {
  const { pen, b, x, y, z } = t, h = b.h ?? 4, w = b.wide ?? 5, wide = (b.faces ?? 'x') === 'y', lift = b.up ?? 1.4
  const u = wide ? [w / 2, 0, 0] : [0, w / 2, 0], d = wide ? [0, 0.3, 0] : [0.3, 0, 0], c = [x, y, z]
  for (const k of [0.7, -0.7]) pen.wire(add(c, times(u, k)), add(c, times(u, k), up(lift + 0.4)), 3, 'dark')
  const lo = add(c, times(u, -1), times(d, -1), up(lift)), hi = add(c, u, d, up(lift + h))
  pen.box(lo[0], lo[1], lo[2], hi[0], hi[1], hi[2], 'black')
  pane(t, wide ? 'y' : 'x', (wide ? y : x) + 0.32, wide ? x : y, z + lift + 0.4, w - 0.8, h - 0.8, { c: color(b.color ?? 'screen'), frame: null })
  hold(t, strip([[x - u[0], y - u[1]], [x + u[0], y + u[1]]], 0.7))
}
