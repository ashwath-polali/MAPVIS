import { expect, it } from 'vitest'
import { PAPER } from '../src/blocks/draw/space.ts'
import { Drawing } from '../src/blocks/drawing.ts'
import { Hands } from '../src/blocks/hands.ts'
import type { Plan } from '../src/blocks/plan.ts'

const plan = (): Plan => ({
  id: 'a', name: 'a', blocks: [
    { kind: 'land', round: [0, 0, 16], h: 2 }, { kind: 'hill', box: [-9, -9, -1, -2], h: 5 }, { kind: 'path', along: [[-8, -4], [-2, -4]] },
    { kind: 'house', at: [-5, -6] }, { kind: 'model', at: [-3, -3], z: 6.5, parts: [{ shape: 'ball', at: [0, 0, 0], size: [2, 2, 2] }] }, { kind: 'lamp', at: [8, 3] },
    { kind: 'model', at: [4, 6], parts: [{ shape: 'box', at: [0, 0, 0], size: [3, 2, 3] }] },
  ],
})
/** how many of the pixels anybody can see are clearly another color */
const other = (a: Uint8ClampedArray, b: Uint8ClampedArray) => {
  let all = 0, off = 0
  for (let i = 0; i < a.length; i += 4) {
    if (!a[i + 3] && !b[i + 3]) continue
    all++
    if (a[i + 3] !== b[i + 3] || Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 16) off++
  }
  return off / all
}
const real = (h: Hands) => new Drawing().draw(h.plan).pixels
const spotOf = (h: Hands, i: number): [number, number] => {
  const k = h.drawing.sheet.who.findIndex((w, k) => w === h.drawing.blocks[i].who && h.at(k % PAPER.w, Math.floor(k / PAPER.w))[0] === i)
  return [k % PAPER.w, Math.floor(k / PAPER.w)]
}
const pull = (h: Hands, i: number, by: [number, number]) => {
  const [x, y] = spotOf(h, i)
  h.choose([i])
  h.down(x, y)
  for (let k = 1; k <= 8; k++) h.move(x + (by[0] * k) / 8, y + (by[1] * k) / 8)
}

it.each([['a house', 3, [48, 24]], ['a ball in the air', 4, [30, -20]], ['a shape', 6, [-40, -12]], ['a hill with everything on it', 1, [40, 30]]] as const)('%s on the mouse looks like it stands there already', (_, i, by) => {
  const h = new Hands(plan()), before = h.pixels.slice()
  pull(h, i, [...by])
  expect(h.floats).toBeTruthy()
  expect(other(h.pixels, before)).toBeGreaterThan(0.004)
  expect(other(h.pixels, real(h))).toBeLessThan(0.02)
  h.up()
  expect(h.floats).toBeNull()
  expect(other(h.pixels, real(h))).toBeLessThan(0.008)
})

it('esc puts it back, pixel by pixel', () => {
  const h = new Hands(plan()), before = h.pixels.slice()
  pull(h, 3, [60, 10])
  h.cancel()
  expect(other(h.pixels, before)).toBe(0)
  pull(h, 1, [60, 10])
  h.cancel()
  expect(other(h.pixels, before)).toBe(0)
})

it('a shape grows on the mouse too, and the box round it grows with it', () => {
  const h = new Hands(plan())
  h.choose([6])
  const k = h.handles().find((q) => q.id.startsWith('g') && q.look !== 'turn')!, box = h.box()!
  h.grab(k, k.x, k.y)
  for (let i = 1; i <= 6; i++) h.move(k.x + i * 4, k.y - i * 3)
  expect(h.floats).toBeTruthy()
  expect(h.box()).not.toEqual(box)
  expect(other(h.pixels, real(h))).toBeLessThan(0.02)
})

it('land gets real pictures, in steps so small that nothing stands still', () => {
  const h = new Hands(plan())
  h.inSteps = true
  h.choose([0])
  const k = h.handles().find((q) => q.id === 'tall')!
  h.grab(k, k.x, k.y)
  for (let i = 1; i <= 4; i++) h.move(k.x, k.y - i * 6)
  expect(h.working).toBe(true)
  // whoever asks in between sees the last picture and doesn't wait
  expect(h.drawing.plates[1].h).toBe(2)
  let steps = 0
  while (h.working) h.work(0), steps++
  expect(steps).toBeGreaterThan(8)
  h.up()
  h.done()
  expect(h.drawing.plates.find((q) => q.b.kind === 'land')!.h).toBeGreaterThan(2)
  expect(other(h.pixels, real(h))).toBeLessThan(0.008)
})

it('somebody who asks after letting go gets the finished island', () => {
  const h = new Hands(plan())
  h.inSteps = true
  pull(h, 3, [48, 24])
  h.work(1e9)
  h.up()
  expect(h.working).toBe(true)
  expect(h.canUndo).toBe(false)
  expect(h.box()).toBeTruthy()
  expect(h.working).toBe(true)
  expect(h.drawing.pieces.length).toBe(5)
  expect(h.working).toBe(false)
  expect(h.canUndo).toBe(true)
  h.undo()
  h.done()
  expect(h.plan.blocks[3]).toEqual(plan().blocks[3])
})

it("something that's gone by now has no edge, and nothing breaks", () => {
  const s = new Drawing().draw(plan()).lift(new Set([99999]))
  let r = s.next()
  while (!r.done) r = s.next()
  expect(r.value.edge()).toEqual([])
})
