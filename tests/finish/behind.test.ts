import { describe, expect, it } from 'vitest'
import { brushed, footOf, forPython, hidesOf, laidOver, nameFor, pixelsOf, swaying, takenOff, type Behind } from '../../src/finish/behind.ts'
import type { AliveJson } from '../../src/finish/engine/play.js'
import { footAt } from '../../src/finish/feet.ts'
import { further } from '../../src/finish/further.ts'

const W = 120, H = 100, none = () => new Uint8Array(W * H)
const round = (...of: [number, number, number][]) => { const m = none(); for (const [cx, cy, r] of of) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) m[y * W + x] = 1; return m }
const box = (...of: [number, number, number, number, number][]) => { const m = none(); for (const [x0, y0, x1, y1, v] of of) for (let y = y0; y <= y1; y++) m.fill(v, y * W + x0, y * W + x1 + 1); return m }
/** the game asks the pixels round him the same way: a plate covers him when its row is lower than his feet */
const covered = ([plane, rows]: [Uint8Array, number[]], x: number, y: number, up = 10) => { const id = plane[(y - up) * W + x]; return !!id && rows[id - 1] > y }

describe('what Thor walks behind', () => {
  const roof: Behind = { name: 'by hand 1', on: box([20, 20, 60, 50, 1]), foot: [[20, 50], [60, 50]] }
  it('covers him while he stands higher up than its foot, and not in front of it', () => {
    const now = laidOver(none(), [], [roof], null, W)
    expect(now[1]).toEqual([51])
    expect(covered(now, 40, 45)).toBe(true)
    expect(covered(now, 40, 52)).toBe(false)
    expect(covered(now, 70, 45)).toBe(false)
  })
  it('something at an angle has a row for every few columns', () => {
    const [plane, rows] = laidOver(none(), [], [{ ...roof, foot: [[20, 40], [60, 60]] }], null, W)
    expect(rows.length).toBeGreaterThan(6)
    expect(rows[plane[30 * W + 21] - 1]).toBeLessThan(44)
    expect(rows[plane[30 * W + 59] - 1]).toBeGreaterThan(56)
  })
  it("python's numbers stay what they are, and taking it off again gives python's back", () => {
    const py = box([0, 0, 30, 30, 1], [70, 10, 80, 40, 2]), [plane, rows] = laidOver(py, [31, 41], [roof], null, W)
    expect(rows).toEqual([31, 41, 51])
    expect([plane[5 * W + 5], plane[20 * W + 75], plane[25 * W + 25]]).toEqual([1, 2, 3])
    const [was, feet] = takenOff(plane, rows, 2)
    expect(feet).toEqual([31, 41])
    expect(was[20 * W + 75]).toBe(2)
    expect(was[25 * W + 40]).toBe(0)
  })
  it('the other brush has the last word', () => {
    const py = box([0, 0, 30, 30, 1]), front = box([10, 10, 25, 25, 1]), [plane] = laidOver(py, [31], [roof], front, W)
    expect(plane[12 * W + 12]).toBe(0)
    expect(plane[24 * W + 24]).toBe(0)
    expect(plane[5 * W + 5]).toBe(1)
    expect(plane[40 * W + 40]).toBe(2)
  })
  it('never needs more numbers than a byte has', () => {
    const py = none(), rows = Array.from({ length: 249 }, (_, i) => { py[i] = i + 1; return i })
    const all = Array.from({ length: 12 }, (_, i): Behind => ({ name: `by hand ${i}`, on: box([i * 9, 40, i * 9 + 8, 60, 1]), foot: [[i * 9, 40 + i], [i * 9 + 8, 60 + i]] }))
    const [plane, feet] = laidOver(py, rows, all, null, W)
    expect(feet.length).toBeLessThanOrEqual(255)
    expect(plane[50 * W + 50]).toBeGreaterThan(0)
    expect(laidOver(py, rows, [{ ...roof, foot: [[20, 0], [60, 99]] }], null, W)[1].length).toBeLessThanOrEqual(255)
  })
})

describe('the foot of something somebody brushed', () => {
  it('is its lowest pixel', () => expect(footOf(round([50, 40, 12]), none(), [], W)).toEqual([[38, 52], [62, 52]]))
  it('is the foot of the house when it is only the roof of it', () => {
    // the walls are known already, and they stand on 90
    expect(footOf(round([40, 30, 12], [52, 30, 12]), box([28, 40, 64, 90, 1]), [91], W)).toEqual([[28, 90], [64, 90]])
    // a wall at an angle, in strips
    const wall = none(), rows: number[] = []
    for (let i = 0; i < 8; i++) { rows.push(71 + i * 2); for (let y = 40; y < 70 + i * 2; y++) wall.fill(i + 1, y * W + 20 + i * 5, y * W + 25 + i * 5) }
    const [[, a], [, b]] = footOf(box([20, 25, 59, 39, 1]), wall, rows, W)
    expect(a).toBeGreaterThan(66)
    expect(b - a).toBeGreaterThan(9)
    // and one that stands in front of the house has its own
    expect(footOf(box([40, 60, 48, 96, 1]), box([28, 40, 64, 90, 1]), [91], W)).toEqual([[40, 96], [48, 96]])
  })
  it('goes along the lower edge of a long table', () => {
    const table = none()
    for (let x = 20; x < 80; x++) for (let y = 0; y < 12; y++) table[(Math.round(30 + (x - 20) / 2) + y) * W + x] = 1
    const [[, a], [, b]] = footOf(table, none(), [], W)
    expect(Math.abs(a - 41)).toBeLessThan(3)
    expect(Math.abs(b - 71)).toBeLessThan(3)
  })
  it('can be pulled at one end or as a whole', () => {
    const all: Behind[] = [{ name: 'by hand 1', on: none(), foot: [[20, 50], [60, 50]] }]
    expect(footAt(all, { x: 21, y: 52 }, 6)?.i).toBe(0)
    expect(footAt(all, { x: 58, y: 49 }, 6)?.i).toBe(1)
    expect(footAt(all, { x: 40, y: 51 }, 6)?.i).toBe(-1)
    expect(footAt(all, { x: 40, y: 60 }, 6)).toBe(null)
  })
})

describe('in plan.json', () => {
  const stool = { name: 'the stool', poly: [[1, 1], [5, 1], [5, 5]] as [number, number][], row: 5 }
  it('it comes back the way it was brushed', () => {
    const on = round([30, 30, 9], [40, 36, 12]), two = round([80, 20, 6], [100, 60, 3]), all: Behind[] = [{ name: 'by hand 1', on, foot: [[21, 48], [52, 48]] }, { name: 'by hand 2', on: two, foot: [[74, 26], [103, 63]], pulled: true }]
    const hide = hidesOf([stool], all, W, H)
    expect(hide.map((q) => q.name)).toEqual(['the stool', 'by hand 1', 'by hand 2', 'by hand 2'])
    // a row is a number like the engine has it, and a line for something at an angle
    expect(hide.map((q) => q.row)).toEqual([5, 48, [[74, 26], [103, 63]], [[74, 26], [103, 63]]])
    const back = brushed({ hide: JSON.parse(JSON.stringify(hide)) }, W, H)
    expect(back.map((q) => q.name)).toEqual(['by hand 1', 'by hand 2'])
    expect(Buffer.compare(back[0].on, on)).toBe(0)
    expect(Buffer.compare(back[1].on, two)).toBe(0)
    expect(back[1]).toMatchObject({ foot: [[74, 26], [103, 63]], pulled: true })
    expect(nameFor(back)).toBe('by hand 3')
    expect(hidesOf(hide, [], W, H)).toEqual([stool])
  })
  it('python only gets what it made itself, and nothing changes for an island without any', () => {
    expect(forPython({ walk: 1, hide: [stool, { name: 'by hand 1', poly: [], row: 3 }], front: [{ box: [1, 1, 2, 2] as [number, number, number, number] }] })).toEqual({ walk: 1, hide: [stool] })
    expect(JSON.stringify(forPython({ stairs: { a: 1 }, walk: [] }))).toBe('{"stairs":{"a":1},"walk":[]}')
    const py = none()
    expect(laidOver(py, [], [], none(), W)[0]).toBe(py)
  })
  it('it goes along when the island lies somewhere else', () => {
    expect(further(10, -4).fix({ hide: [stool, { name: 'by hand 1', poly: [[1, 1]], row: [[1, 9], [5, 11]] }], front: [{ box: [1, 2, 3, 4] }] })).toEqual({
      hide: [{ name: 'the stool', poly: [[11, -3], [15, -3], [15, 1]], row: 1 }, { name: 'by hand 1', poly: [[11, -3]], row: [[11, 5], [15, 7]] }], front: [{ box: [11, -2, 13, 0] }],
    })
  })
  it('an outline and a box are the pixels they are drawn on', () => {
    expect(pixelsOf([{ poly: [[2, 2], [6, 2], [6, 5], [2, 5]] }], W, H).reduce((a, b) => a + b, 0)).toBe(20)
    expect(pixelsOf([{ box: [2, 2, 6, 5] }], W, H).reduce((a, b) => a + b, 0)).toBe(20)
  })
})

it('a treetop that sways goes behind him as a whole until python has cut it', () => {
  const full = { cells: [0, 0, 20, 20, 30, 30, 0, 0, 20, 20, 80, 30], sways: [{ parts: [{ cells: [0] }] }, { parts: [{ cells: [1], z: 90, plate: 1 }] }], flows: [] } as unknown as AliveJson
  const [plane, rows] = laidOver(none(), [91], [{ name: 'by hand 1', on: round([40, 40, 11]), foot: [[29, 77], [51, 77]] }], null, W)
  const now = swaying(full, plane, rows, 1, box([80, 30, 100, 50, 1]), W)
  expect(now.sways[0].parts[0]).toMatchObject({ z: 78, plate: 2 })
  expect(now.sways[1].parts[0]).toEqual({ cells: [1] })
})
