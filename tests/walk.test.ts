import { describe, expect, it } from 'vitest'
import type { Line, Pt } from '../src/blocks/draw/lines.ts'
import { atX, atY } from '../src/blocks/draw/space.ts'
import { Drawing } from '../src/blocks/drawing.ts'
import { Hands } from '../src/blocks/hands.ts'
import { drawWater } from '../src/blocks/pencil/water.ts'
import { drawWay } from '../src/blocks/pencil/way.ts'
import type { Block, Plan } from '../src/blocks/plan.ts'
import { Walk } from '../src/blocks/walk/walk.ts'

const DOCK: Block = { kind: 'dock', from: [0, 17.6], to: [0, 24] }
/** somebody's pool, the stream out of it and the path over it. Thor couldn't get over that bridge */
const STREAM: Line = [[6.5, -1.5], [9, 2], [11.75, 5.75], [14.5, 9.25], [16.25, 11.75]], PATH: Line = [[3.25, 13.5], [5.5, 9.75], [8.5, 6.25], [9.75, 4.75], [11, 3.25], [13.75, -0.25], [15.25, -4]]
const by = (h: number) => (p: Pt): Pt => [atX(...p), atY(...p, h)]
/** the same line with many spots, like the mouse gives them */
const fine = (p: Line): Line => p.slice(1).flatMap((b, i) => Array.from({ length: 12 }, (_, k): Pt => [p[i][0] + ((b[0] - p[i][0]) * k) / 12, p[i][1] + ((b[1] - p[i][1]) * k) / 12]))

function crossed(first: 'stream' | 'path') {
  const h = new Hands({ id: 'b', name: 'b', blocks: [{ kind: 'land', round: [4, 2, 20], h: 1 }, DOCK, { kind: 'pool', round: [4.5, -7, 5.5, 5.5] }] })
  h.pencil = true
  const river = () => h.make(drawWater(h.drawing, { line: fine(STREAM).map(by(1)), pen: 'free' }, 1.6)!), road = () => h.make(drawWay(h.drawing, { line: fine(PATH).map(by(1)), pen: 'free' }, { wide: 2 })!)
  for (const go of first === 'stream' ? [river, road] : [road, river]) go()
  h.finish()
  return h
}

/** holds an arrow key for some seconds */
function hold(w: Walk, from: Pt, dx: number, dy: number, seconds: number): Pt {
  let p = from
  for (let t = 0; t < seconds * 60; t++) p = w.step(p, dx, dy, 1 / 60)
  return p
}

describe('a path over a stream', () => {
  for (const first of ['stream', 'path'] as const)
    it(`gets a bridge that Thor walks over with one key, ${first} first`, () => {
      const { plan, drawing } = crossed(first), bridge = plan.blocks.find((b) => b.kind === 'bridge')!, w = new Walk(drawing), a = by(1)(bridge.from!), z = by(1)(bridge.to as Pt), [left, right] = a[0] < z[0] ? [a, z] : [z, a]
      let tried = 0
      // from everywhere on the path, a bit before the bridge
      for (let y = -5; y <= 5; y++)
        for (const [from, to, go] of [[left, right, 1], [right, left, -1]] as const) {
          const p: Pt = [Math.round(from[0]) - go * 14, Math.round(from[1]) + y]
          if (!w.reaches(...p)) continue
          tried++
          expect((hold(w, p, go, 0, 2)[0] - to[0]) * go, `from ${p}`).toBeGreaterThan(0)
        }
      expect(tried).toBe(22)
    })

  it('can be walked over when somebody makes the bridge flat', () => {
    const { plan } = crossed('stream'), flat: Plan = { ...plan, blocks: plan.blocks.map((b) => (b.kind === 'bridge' ? { ...b, arch: 0 } : b)) }, bridge = flat.blocks.find((b) => b.kind === 'bridge')!, w = new Walk(new Drawing().draw(flat)), [a, z] = [by(1)(bridge.from!), by(1)(bridge.to as Pt)].sort((p, q) => p[0] - q[0])
    expect(hold(w, [Math.round(a[0]), Math.round(a[1])], 1, 0, 2)[0]).toBeGreaterThan(z[0])
  })
})

describe('what stops him', () => {
  const lawn = (...blocks: Block[]) => new Walk(new Drawing().draw({ id: 'l', name: 'l', blocks: [{ kind: 'plaza', box: [-14, -14, 14, 14], h: 2 }, { kind: 'dock', from: [0, 14], to: [0, 21] }, ...blocks] }))
  const open = (w: Walk, x: number, y: number) => w.reaches(...by(2)([x, y]).map(Math.round) as Pt)
  const model = (at: Pt, parts: Block['parts'], more: Partial<Block> = {}): Block => ({ kind: 'model', at, parts, ...more })

  it('is every part lower than his head', () => {
    const slab = (z: number) => lawn(model([0, 0], [{ box: [-2, -2, z, 2, 2, z + 1] }]))
    expect([0, 1, 1.8, 1.9, 3].map((z) => open(slab(z), 0, 0))).toEqual([false, false, false, true, true])
  })

  it('is a beam only as long as it is low', () => {
    const w = lawn(model([0, 0], [{ beam: [[-6, 0, 0], [6, 0, 6]] }]))
    expect([-5, -3.4, 0, 4].map((x) => open(w, x, 0))).toEqual([false, false, true, true])
  })

  it('is not what stands on something else', () => {
    const w = lawn({ kind: 'crate', at: [0, 0], size: [2, 2], h: 2 }, model([0, 0], [{ shape: 'box', at: [0, 0, 0], size: [9, 9, 1] }], { on: 2 }), model([8, 8], [{ shape: 'ball', at: [0, 0, 0], size: [3, 3, 3] }], { z: 12 }))
    expect([open(w, 0, 0), open(w, 3.4, 3.4), open(w, 8, 8)]).toEqual([false, true, true])
  })

  it('never holds him at the end of a fence', () => {
    const w = lawn({ kind: 'fence', along: [[-4, 0], [4, 0]] }), end = by(2)([4, 0])
    for (let k = 0; k < 16; k++) {
      const p: Pt = [Math.round(end[0] + 6 * Math.cos((k * Math.PI) / 8)), Math.round(end[1] + 5 * Math.sin((k * Math.PI) / 8))]
      if (!w.reaches(...p)) continue
      const free = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => { const q = hold(w, p, dx, dy, 0.5); return Math.hypot(q[0] - p[0], q[1] - p[1]) > 8 })
      expect(free.length, `at ${p}`).toBeGreaterThan(2)
    }
  })

  it('and a click sends him around it', () => {
    const w = lawn({ kind: 'fence', along: [[-4, 0], [4, 0]] }), from = by(2)([0, 2]), to = by(2)([0, -2]), way = w.way(from, to)
    expect(way.length).toBeGreaterThan(1)
    expect(Math.hypot(way[way.length - 1][0] - to[0], way[way.length - 1][1] - to[1])).toBeLessThan(5)
  })
})
