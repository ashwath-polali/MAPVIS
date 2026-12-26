import type { Pt } from '../draw/lines.ts'
import { TOP, atX, atY, under } from '../draw/space.ts'
import type { Drawing } from '../drawing.ts'
import type { Block, Color, Part, Spot3 } from '../plan.ts'
import { tidied } from '../tidied.ts'
import type { Seen } from './rest.ts'
import { magnet, restAt, seenOf, surfaceAt } from './rest.ts'
import { groundAt } from './water.ts'

const near = (v: number, by = 0.25) => Math.round(v / by) * by + 0, tidy = (v: number) => Math.round(v * 100) / 100 + 0

/** how high a new shape is next to how wide it is */
const TALL: Record<string, number> = { box: 0.8, tube: 1, cone: 1.3, dome: 0.55, ball: 1, wedge: 0.55, ring: 0.2 }
const ROUND = ['tube', 'cone', 'dome', 'ball', 'ring']

/** the flat top of a thing that carries most of a box between two pixels, for a tube on a tube */
function topUnder(v: Seen, a: Pt, z: Pt) {
  const m = surfaceAt(v, (a[0] + z[0]) / 2, (a[1] + z[1]) / 2)
  if (m.what !== 'thing' || !m.flat) return null
  const [x0, y0] = under(...a, m.h), [x1, y1] = under(...z, m.h), u = (x1 - x0) * 0.3, w = (y1 - y0) * 0.3
  const held = [[u, w], [-u, w], [u, -w], [-u, -w]].every(([x, y]) => Math.abs(surfaceAt(v, atX(m.x + x, m.y + y), atY(m.x + x, m.y + y, m.h)).h - m.h) < 0.2)
  return held ? { ...m, x: x0, y: y0 } : null
}

/** a shape that starts at a pixel and goes as far as the mouse. it stands on whatever is there. small ones hang on walls too, but a big one that starts in front of a post still means the ground */
export function newShape(d: Drawing, shape: string, from: Pt, color: Color): (px: number, py: number, fine?: boolean) => Block {
  // the things from before, because the shape itself is one of them from now on
  const was = seenOf(d), s = surfaceAt(was, ...from), g = groundAt(d, ...from), low = { ...s, h: s.what === 'ground' && s.flat ? (d.plateAt(s.x, s.y)?.h ?? s.h) : s.h }
  const high = g.part === TOP ? (d.plateAt(g.x, g.y)?.h ?? g.h) : 0, [gx, gy] = g.part === TOP ? under(...from, high) : [g.x, g.y]
  const floor = { ...low, x: gx, y: gy, h: high, flat: true, what: g.part === TOP ? ('ground' as const) : ('water' as const) }
  return (px, py, fine = false) => {
    const step = fine ? 0.05 : 0.25, wide = under(px, py, floor.h), top = topUnder(was, from, [px, py]), big = !top && !s.flat && Math.max(Math.abs(wide[0] - floor.x), Math.abs(wide[1] - floor.y)) > 3, b = top ?? (big ? floor : low), h = b.h
    let [x0, y0] = [b.x, b.y], [x1, y1] = under(px, py, h)
    if (Math.hypot(px - from[0], py - from[1]) < 4) [x0, y0, x1, y1] = [x0 - 1.5, y0 - 1.5, x0 + 1.5, y0 + 1.5]
    // round ones are as wide as the mouse went, and a wall doesn't get as thin as paper
    const [u, v] = [Math.abs(x1 - x0), Math.abs(y1 - y0)], far = Math.hypot(u, v), least = fine ? 0.25 : Math.max(0.5, far * 0.12), [w, deep] = (ROUND.includes(shape) ? [far, far] : [u, v]).map((n) => near(Math.max(n, least), step)), tall = Math.max(0.25, near(((w + deep) / 2) * TALL[shape], step))
    const at: Pt = [near((x0 + x1) / 2, step / 2), near((y0 + y1) / 2, step / 2)], own = b.what === 'ground' && b.flat ? {} : { z: tidy(b.flat ? h : h - tall / 2) }
    // on a roof or on another shape it goes where its foot is
    const foot: Pt = [atX(...at), atY(...at, h)], small = !fine && Math.max(w, deep) <= 4, rest = (small && magnet(was, (from[0] + px) / 2, (from[1] + py) / 2)) || ((top || (b === low && s.what === 'thing')) && surfaceAt(was, ...foot).what === 'thing' ? restAt(was, ...foot, [Math.min(w, deep), tall], step) : null)
    return tidied({ kind: 'model', at, ...own, ...rest, parts: [{ shape, at: [0, 0, 0], size: [w, deep, tall], color }] })
  }
}

/** a part a bit further over. the old kinds of parts have their spots in other places */
export function movedPart(p: Part, x: number, y: number, z: number): Part {
  const v = (q: Spot3): Spot3 => [tidy(q[0] + x), tidy(q[1] + y), tidy(q[2] + z)], out = { ...p }
  if (p.at) out.at = v(p.at)
  if (p.box) out.box = p.box.map((n, i) => tidy(n + [x, y, z][i % 3]))
  for (const k of ['cylinder', 'cone'] as const) if (p[k]) out[k] = p[k]!.map((n, i) => tidy(n + ([x, y, z, z][i] ?? 0)))
  for (const k of ['dome', 'ball', 'ring'] as const) if (p[k]) out[k] = p[k]!.map((n, i) => tidy(n + ([x, y, z][i] ?? 0)))
  if (p.beam) out.beam = p.beam.map(v)
  if (p.panel) out.panel = p.panel.map(v)
  if (p.bulb) out.bulb = v(p.bulb)
  if (p.smoke) out.smoke = v(p.smoke)
  return out
}

/** several shapes as one thing with a name */
export function together(blocks: Block[], highs: number[], name: string): Block {
  const all = blocks.filter((b) => b.parts && b.at), zs = blocks.map((b, i) => (b.parts && b.at ? highs[i] : Infinity)), low = Math.min(...zs)
  const first = all[zs.filter((z) => z < Infinity).indexOf(low)] ?? all[0], [x, y] = first.at!
  const parts = blocks.flatMap((b, i) => (b.parts && b.at ? b.parts.map((p) => movedPart(p.color || !b.color ? p : { ...p, color: b.color }, b.at![0] - x, b.at![1] - y, highs[i] - low)) : []))
  return { kind: 'model', name, at: [x, y], ...(first.z !== undefined ? { z: first.z } : {}), ...(first.on ? { on: first.on } : {}), parts }
}

/** every shape of a thing on its own again */
export function apart(b: Block, high: number): Block[] {
  if (!b.at || !b.parts) return [b]
  return b.parts.map((p) => {
    const at = p.at ?? [0, 0, 0]
    return { kind: 'model', at: [tidy(b.at![0] + at[0]), tidy(b.at![1] + at[1])], z: tidy(high + at[2]), parts: [movedPart(p, -at[0], -at[1], -at[2])] }
  })
}

/** all parts bigger or smaller */
export const scaled = (parts: Part[], k: number): Part[] =>
  parts.map((p) => {
    const by = (v?: number[]) => v?.map((n) => tidy(n * k)), out: Part = { ...p }
    for (const key of ['at', 'size', 'box', 'dome', 'ball', 'ring', 'bulb', 'cylinder', 'cone'] as const) if (p[key]) (out[key] as number[]) = by(p[key] as number[])!
    if (p.beam) out.beam = p.beam.map((q) => by(q) as Spot3)
    if (p.panel) out.panel = p.panel.map((q) => by(q) as Spot3)
    if (p.wide) out.wide = tidy(p.wide * k)
    return out
  })

/** all parts turned round the middle of the thing. only shapes can do that */
export const spun = (parts: Part[], by: number): Part[] => {
  const a = (by * Math.PI) / 180, [c, s] = [Math.cos(a), Math.sin(a)]
  return parts.map((p) => (p.at ? { ...p, at: [tidy(p.at[0] * c - p.at[1] * s), tidy(p.at[0] * s + p.at[1] * c), p.at[2]], ...(p.painted ? {} : { turn: (((p.turn ?? 0) + by) % 360 + 360) % 360 }) } : p))
}
