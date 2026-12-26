import { Wrong, color } from '../draw/colors.ts'
import type { Line } from '../draw/lines.ts'
import { oval } from '../draw/lines.ts'
import { STEP, THING } from '../draw/space.ts'
import { bulb } from './lights.ts'
import type { Solid } from '../plan.ts'
import { card, isCard } from './card.ts'
import { drawn, isDrawn } from './drawn.ts'
import { looksOf } from './looks.ts'
import { solid, under } from './solids.ts'
import type { Draw } from './stand.ts'
import { HEAD, hold, reach } from './stand.ts'

/** spots all along a beam, 0.4 apart */
const dots = (line: number[][]) => line.slice(1).flatMap((b, i) => {
  const a = line[i], n = Math.max(1, Math.floor(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.4))
  return Array.from({ length: n + 1 }, (_, k) => a.map((v, j) => v + ((b[j] - v) * k) / n))
})

/** a landmark put together from plain shapes. every part is measured from the spot it stands on */
export const model: Draw = (t) => {
  const { pen, b, x, y, z } = t
  if (!b.parts?.length) throw new Wrong(`${b.name} has no parts`)
  const v = (q: readonly number[]) => [x + q[0], y + q[1], z + q[2]]
  const air: Line[] = []
  for (const [i, q] of b.parts.entries()) {
    if (q.smoke) continue
    const p = b.corners && !q.corners ? { ...q, corners: b.corners } : q
    pen.piece = i
    const looks = isCard(p) ? undefined : looksOf(p, x, y, z)
    const c = p.color ?? b.color ?? 'stone', cast = pen.shadows
    let low: number | null = null, foot: Line = []
    if (isCard(p)) {
      for (const q of card(pen, p, x, y, z, b.through)) if (p.solid ?? true) hold(t, q)
    } else if (p.at && p.size && isDrawn(p)) {
      for (const q of drawn(pen, p as Solid, x, y, z, c, { cap: p.cap, lit: !!p.lit, looks, ...((p.solid ?? true) && !p.hangs && { air }) })) if (p.solid ?? true) hold(t, q)
    } else if (p.shape && p.at && p.size) {
      foot = solid(pen, p as Solid, x, y, z, c, { cap: p.cap, ribs: p.ribs, lit: !!p.lit, looks })
      low = foot.length > 2 ? 0 : null
    } else if (p.box) {
      const [a, d, e, a1, d1, e1] = p.box
      pen.box(x + a, y + d, z + e, x + a1, y + d1, z + e1, c, p.cap)
      low = e
      foot = [[x + a, y + d], [x + a1, y + d], [x + a1, y + d1], [x + a, y + d1]]
    } else if (p.cylinder || p.cone) {
      const [a, d, e, e1, r, r1] = (p.cylinder ?? p.cone)!
      pen.drum(x + a, y + d, z + e, z + e1, r, c, r1 ?? (p.cone ? 0 : r), 24, p.cap)
      low = e
      foot = oval(x + a, y + d, r, r, 20)
    } else if (p.dome) {
      const [a, d, e, r, h] = p.dome
      pen.dome(x + a, y + d, z + e, r, h ?? r * 1.1, c, p.ribs)
      low = e
      foot = oval(x + a, y + d, r, r, 20)
    } else if (p.ball) {
      const [a, d, e, r] = p.ball
      pen.ball(x + a, y + d, z + e, r, c)
      low = e - r * 1.22
      foot = oval(x + a, y + d, r * 0.5, r * 0.5, 20)
    } else if (p.beam) {
      const line = p.beam.map(v)
      for (let i = 1; i < line.length; i++) pen.wire(line[i - 1], line[i], (p.wide ?? 0.4) * STEP, color(c))
      if (p.solid ?? true) for (const q of dots(line)) if (q[2] < z + HEAD) hold(t, oval(q[0], q[1], 0.3, 0.3, 8))
    } else if (p.ring) {
      const [a, d, e, r] = p.ring, at = (i: number) => v([a + r * Math.cos((i / 32) * 2 * Math.PI), d + r * Math.sin((i / 32) * 2 * Math.PI), e])
      for (let i = 0; i < 32; i++) pen.wire(at(i), at(i + 1), (p.wide ?? 0.3) * STEP, color(c), 0.2)
    } else if (p.panel) pen.face(p.panel.map(v), c, THING, undefined, { glow: !!p.lit })
    else if (p.bulb) {
      const q = v(p.bulb)
      bulb(t, q[0], q[1], q[2], ((p.wide ?? 0.65) * STEP) / 2)
    } else throw new Wrong(`${b.name}: a part is a box, cylinder, cone, dome, ball, beam, ring, panel or bulb`)
    if (p.hangs && p.shape && p.at && p.size) t.over.push(under(p as Solid, x, y, z))
    else if (low !== null && low < HEAD && (p.solid ?? true)) hold(t, foot)
    if (p.shadow === false) pen.shadows = cast
  }
  // what's over his head doesn't stop him, and it hides him when he's behind it
  if (b.solid ?? true) {
    if (!t.solid.length && !t.over.length) for (const p of b.parts) if (p.shape && p.at && p.size && !isDrawn(p) && (p.solid ?? true)) t.over.push(under(p as Solid, x, y, z))
    if (air.length) reach(t, air)
  }
  pen.piece = -1
}
