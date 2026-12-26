import { cutter } from '../landform.ts'
import type { Block } from '../plan.ts'
import type { Make } from './index.ts'
import { angleFrom, apart, depthIn, half, landLike, luckOf, middle, shipAt, sizeOf, stairsDown, wayUp } from './shore.ts'

/** a floor for the game with a terrace next to it and rock over both of them. his line decides which side the terrace is on, and if the rock stands in the back or at one side */
export const steps: Make = (p, start, b, plan, tall) => {
  const size = sizeOf(p), ship = shipAt(p, start, size > 27 ? 16 : 9), m = middle(p), turn = angleFrom(m), luck = luckOf(p), cut = cutter(p)
  const h = size > 27 ? 7.5 : size > 18 ? 6 : 4, sandy = !plan.nature || plan.nature === 'lawn' || plan.nature === 'jungle'
  // away is the side of the screen that the ship isn't on
  const here = turn(...ship.q), away = here > 0 ? -1 : 1, way = luck.seed % 3
  // a low way goes along the water from the landing, and gets narrow at its end
  const along = (way === 1 ? 0.34 : 0.42) + 0.16 * luck.one(5), sand = 4 + 0.06 * size * luck.one(6)
  const shelf = (x: number, y: number) => { const a = turn(x, y), t = (a - here) * away; return size < 24 || t < 0 || t > along ? 0 : sand * Math.sqrt(Math.min(1, (along - t) * 9)) * (1 + 0.14 * luck.wave(a * 5, 7)) }
  const { main, blocks, busy } = wayUp(p, ship, h, sandy ? { top: 'sand' } : {}, shelf), out: Block[] = [landLike(b, main, h), ...blocks]
  const [ledge, crag] = way === 0 ? [away * 0.56, away * 1.06] : way === 1 ? [-away * 0.8, away * 0.86] : [away * 0.97, away * 0.52]
  const up = Math.max(3, Math.min(11, size * 0.32)) * tall * (plan.nature === 'stone' ? 0.75 : 1), wide = Math.min(6.5, size * 0.17)
  const deep = size * (0.2 + 0.05 * luck.one(1)), terrace = size > 27 ? cut((x, y, d) => !busy(x, y) && d >= shelf(x, y) && apart(turn(x, y), ledge) < 0.24 + 0.03 * luck.wave(d * 0.4, 1) && d < deep * (1 + 0.2 * luck.wave(turn(x, y) * 6))) : null, onto = terrace && depthIn(terrace)
  /** rock along his rim from one side of its middle to the other, so deep and so high. it runs out at both ends, and on the terrace it only stands at the back */
  const rock = (from: number, to: number, w: number, high: number): Block[] => {
    const shape = cut((x, y, d) => {
      let a = turn(x, y) - crag
      a = (a > 1 ? a - 2 : a < -1 ? a + 2 : a) * 2 * -away
      if (a < from || a > to || busy(x, y) || d < shelf(x, y) || (d > 2.4 && onto && onto(x, y) > -1.2)) return false
      return d < wide * w * (0.45 + 0.55 * Math.min(1, Math.min(a - from, to - a) / Math.min(0.32, (to - from) / 2))) * (1 + 0.3 * luck.wave(a * 2, high))
    })
    return shape ? [{ kind: 'hill', name: 'Rock', shape, h: half(h + high) }] : []
  }
  const rocks = size < 14 ? [...rock(-0.3, 0.95, 1.2, up), ...rock(-0.95, 0.1, 1, up * 0.4)]
    : way === 2 ? [...rock(-0.72, 0.66, 1.5, up * 0.3), ...rock(-0.5, 0.55, 1.25, up * 0.62), ...rock(-0.36, 0.3, 0.95, up)]
    : [...rock(-0.98, 1.02, 0.42, up * 0.22), ...rock(0.05, 1.08, 1.2, up * 0.44), ...rock(0.2, 0.92, 0.84, up), ...rock(-1, -0.3, 1, up * 0.3), ...rock(-0.88, -0.4, 0.6, up * 0.52)]
  // the stairs of the terrace come down to the middle of the floor
  const floor = depthIn(main), all = rocks.map((r) => ({ h: r.h!, on: depthIn(r.shape!) }))
  const down = terrace && stairsDown(terrace, 3, (x, y) => floor(x, y) > 0.6 && !busy(x, y) && !all.some((r) => r.on(x, y) > -0.5), m, 3.5, (x, y) => !all.some((r) => r.h > h + 3 && r.on(x, y) > -0.5))
  if (down) out.push({ kind: 'land', name: 'Terrace', shape: terrace!, h: h + 3 }, down)
  return [...out, ...rocks]
}
