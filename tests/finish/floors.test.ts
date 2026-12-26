import { expect, it } from 'vitest'
import { alike, plugged, swept, floorFrom, joined, ramp, smoother, whole } from '../../src/finish/floors.ts'
import { floorOf } from '../../src/finish/wrong.ts'
import { beats, boxOf, isLit, pose, rowsOf, sideBy, takenOut, type Mover } from '../../src/finish/movers.ts'

const W = 120, H = 90, floor = (...of: [number, number, number, number, number][]) => { const l = new Uint8Array(W * H); for (const [x0, y0, x1, y1, v] of of) for (let y = y0; y < y1; y++) l.fill(v, y * W + x0, y * W + x1); return l }

it('a pier python has never heard of is floor, and the edge it left out along a wall is not', () => {
  const py = floor([10, 10, 60, 60, 40]), own = floor([8, 8, 62, 62, 40], [60, 30, 110, 40, 40]), now = joined(py, own, W, H)
  expect(now[35 * W + 100]).toBe(40)
  expect(now[9 * W + 30]).toBe(0)
  // and he gets there
  expect(floorOf(now, W, H, [20, 20]).gets(104, 35)).toBe(true)
  expect(floorOf(py, W, H, [20, 20]).gets(104, 35)).toBe(false)
})
it('the new piece gets the number python has for that height', () => {
  const py = floor([10, 10, 60, 40, 60]), own = floor([10, 10, 60, 40, 80], [60, 15, 110, 30, 80])
  expect(joined(py, own, W, H)[20 * W + 90]).toBe(60)
})
it('stairs somebody pulled go from one floor to the other, and Thor walks up', () => {
  const l = floor([10, 10, 100, 30, 60], [10, 50, 100, 80, 40])
  expect(floorOf(l, W, H, [50, 70]).gets(50, 20)).toBe(false)
  expect(ramp(l, W, H, [[40, 28], [60, 28], [60, 52], [40, 52]])).toBe(true)
  expect(floorOf(l, W, H, [50, 70]).gets(50, 20)).toBe(true)
  // nothing to go to
  expect(ramp(new Uint8Array(W * H), W, H, [[40, 28], [60, 28], [60, 52], [40, 52]])).toBe(false)
})
it('a wall over the foot of some stairs only takes what is under it, his own stairs lead up again, and the next time nothing moves', () => {
  const found = floor([10, 10, 110, 30, 60], [10, 50, 110, 80, 40]), none = new Uint8Array(W * H), wall = new Uint8Array(W * H), up = (l: Uint8Array) => floorOf(l, W, H, [50, 70]).gets(50, 20)
  ramp(found, W, H, [[20, 28], [40, 28], [40, 52], [20, 52]])
  for (let y = 46; y < 60; y++) wall.fill(1, y * W + 15, y * W + 45)
  const was = found.slice(), over = { drawn: null, paint: null, stairs: {}, walk: none, block: wall, start: { x: 50, y: 70 } }, shut = whole(found, W, H, over).levels
  expect(up(found)).toBe(true)
  expect(up(shut)).toBe(false)
  expect(shut).toEqual(was.map((v, p) => (wall[p] ? 0 : v)))
  const own = { ...over, stairs: { 'by hand 1': [[70, 28], [90, 28], [90, 52], [70, 52]] as [number, number][] } }, open = whole(found, W, H, own)
  expect(up(open.levels)).toBe(true)
  expect(Object.keys(open.ramped)).toEqual(['by hand 1'])
  expect(whole(found, W, H, own).levels).toEqual(open.levels)
  expect(found).toEqual(was)
})
it('a tooth in the edge goes, and a hole closes unless something stands there', () => {
  const l = floor([10, 10, 60, 60, 40], [60, 34, 72, 36, 40])
  expect(smoother(l, W, H, { x: 64, y: 35 }, 14, () => true).get(35 * W + 68)).toBe(false)
  for (let y = 30; y < 33; y++) l.fill(0, y * W + 30, y * W + 33)
  expect(smoother(l, W, H, { x: 31, y: 31 }, 10, () => true).get(31 * W + 31)).toBe(true)
  expect(smoother(l, W, H, { x: 31, y: 31 }, 10, () => false).has(31 * W + 31)).toBe(false)
})
it('one click is one floor: not the stairs, and not the path that lies on it', () => {
  const l = floor([10, 10, 60, 60, 40], [60, 10, 100, 60, 60]), g = new Uint8Array(W * H).fill(3)
  for (let y = 30; y < 34; y++) g.fill(5, y * W, y * W + W)
  const all = floorFrom(l, W, H, 20, 20, g)
  expect(all).toHaveLength(50 * 20)
  expect(floorFrom(l, W, H, 5, 5, g)).toEqual([])
})

const wheel: Mover = { name: 'mover 1', what: 'wheel', does: 'turns', at: [50, 40], side: 'right', every: 4, rows: [] }
it('a wheel on a wall stays on its wall while it turns', () => {
  expect(pose(wheel, 0).map((v) => Math.round(v * 100) / 100 + 0)).toEqual([1, 0, 0, 1, 0, 0])
  // the top of it goes to where one step along the wall is: 8 up is 8 to the side and 4 down
  const [a, b, c, d] = pose(wheel, 1), up = [c * -8, d * -8]
  expect([Math.abs(Math.round(up[0])), Math.abs(Math.round(up[1]))]).toEqual([8, 4])
  // half a turn is upside down whichever way it goes
  for (const m of [wheel, { ...wheel, back: true as const }]) expect(pose(m, 2).map((v) => Math.round(v) + 0)).toEqual([-1, 0, 0, -1, 0, 0])
  expect(a * d - b * c).toBeCloseTo(1)
})
it('knows by its picture which wall a wheel is on', () => {
  for (const [side, [ux, uy, vx, vy]] of [['left', [8, 4, 0, -8]], ['right', [-8, 4, 0, -8]], ['flat', [8, 4, -8, 4]]] as const) {
    const on = new Uint16Array(W * H)
    for (let a = 0; a < 6.3; a += 0.01) for (let r = 0; r < 4; r += 0.05) on[Math.round(45 + (uy * Math.cos(a) + vy * Math.sin(a)) * r) * W + Math.round(60 + (ux * Math.cos(a) + vx * Math.sin(a)) * r)] = 1
    expect(sideBy(rowsOf(on, W, H, 1))).toBe(side)
  }
})
it('what goes along a line comes back, or starts over', () => {
  const boat: Mover = { ...wheel, does: 'goes', every: 10, line: [[0, 0], [30, 0], [30, 40]] }
  expect(pose(boat, 10).slice(4)).toEqual([30, 40])
  expect(pose(boat, 20).slice(4)).toEqual([0, 0])
  expect(pose({ ...boat, round: true }, 5).slice(4)).toEqual([30, 5])
})
it('only the one somebody clicked gets cut out, and its hole gets the colors around it', () => {
  const whose = new Uint16Array(W * H), d = new Uint8ClampedArray(W * H * 4).fill(200)
  for (const x0 of [20, 70]) for (let y = 20; y < 30; y++) { whose.fill(2, y * W + x0, y * W + x0 + 10); d.fill(9, (y * W + x0) * 4, (y * W + x0 + 10) * 4) }
  const rows = rowsOf(whose, W, H, 2, { x: 74, y: 25 })
  expect(boxOf(rows)).toEqual([70, 20, 80, 30])
  expect(boxOf(rowsOf(whose, W, H, 2))).toEqual([20, 20, 80, 30])
  const [{ pic, box }] = takenOut(d, W, H, [rows])
  expect([pic[0], box]).toEqual([9, [70, 20, 80, 30]])
  expect(d[(25 * W + 75) * 4]).toBe(200)
  expect(d[(25 * W + 25) * 4]).toBe(9)
})
it('a hole of a few pixels closes by itself, a wall somebody painted and the foot of a post stay', () => {
  const levels = new Uint8Array(W * H).fill(40), whose = new Uint16Array(W * H), wall = new Uint8Array(W * H), own = levels.slice(), hole = (x: number, y: number, a: number, b: number) => { for (let j = 0; j < b; j++) levels.fill(0, (y + j) * W + x, (y + j) * W + x + a) }
  hole(20, 20, 3, 3); hole(40, 20, 3, 3); hole(60, 20, 3, 3); hole(20, 40, 5, 5)
  wall.fill(1, 20 * W + 40, 20 * W + 43)
  for (let j = 0; j < 3; j++) { whose.fill(4, (20 + j) * W + 60, (20 + j) * W + 63); own.fill(0, (20 + j) * W + 60, (20 + j) * W + 63) }
  const out = plugged(levels, W, H, { levels: own, whose }, wall)
  expect([[21, 21], [41, 21], [61, 21], [22, 42]].map(([x, y]) => out[y * W + x])).toEqual([40, 0, 0, 0])
})
it('a strip nobody can get to disappears, a big place and what somebody painted himself stay', () => {
  const levels = new Uint8Array(W * H), own = new Uint8Array(W * H), box = (x: number, y: number, a: number, b: number, v = 40) => { for (let j = 0; j < b; j++) levels.fill(v, (y + j) * W + x, (y + j) * W + x + a) }
  box(5, 5, 30, 30); box(40, 5, 5, 20); box(50, 5, 5, 20); box(60, 5, 20, 30)
  own.fill(1, 10 * W + 51, 10 * W + 53)
  const out = swept(levels.slice(), W, H, { x: 15, y: 15 }, own), at = (x: number, y: number) => out[y * W + x]
  expect([at(15, 15), at(42, 10), at(52, 10), at(70, 10)]).toEqual([40, 0, 40, 40])
  // when nobody knows where he starts, everything stays
  expect(swept(levels.slice(), W, H, null, own)).toEqual(levels)
})
it('a boat behind a wheel leaves nothing of itself in the hole of the wheel, and is whole where the wheel stood in front of it', () => {
  const whose = new Uint16Array(W * H), d = new Uint8ClampedArray(W * H * 4).fill(200), at = (p: { pic: Uint8ClampedArray; box: number[] }, x: number, y: number) => p.pic[((y - p.box[1]) * (p.box[2] - p.box[0]) + x - p.box[0]) * 4]
  for (let y = 20; y < 30; y++) { whose.fill(2, y * W + 20, y * W + 60); d.fill(9, (y * W + 20) * 4, (y * W + 60) * 4) }
  for (let y = 15; y < 35; y++) { whose.fill(3, y * W + 30, y * W + 40); d.fill(70, (y * W + 30) * 4, (y * W + 40) * 4) }
  const [boat, wheel_] = takenOut(d, W, H, [rowsOf(whose, W, H, 2), rowsOf(whose, W, H, 3)])
  expect([at(boat, 35, 25), at(wheel_, 35, 25)]).toEqual([9, 70])
  expect(d.every((n) => n === 200)).toBe(true)
})
it('lamps go on one after the other from left to right, and only one at a time', () => {
  const lamps = [30, 10, 20].map((x) => ({ name: `lamp ${x}`, at: [x, 0] as [number, number] })), all = beats(lamps, Object.fromEntries(lamps.map((l) => [l.name, 'in turn' as const])))
  expect([0.1, 0.6, 1.1].map((t) => all.filter((b) => isLit(b, t)).map((b) => b.name))).toEqual([['lamp 10'], ['lamp 20'], ['lamp 30']])
  expect(beats(lamps, {})).toEqual([])
})

it('leaves out a piece of the drawing where the painting has a cliff by now, and keeps a pier', () => {
  const w = 120, h = 80, plane = (...all: [x: number, y: number, x1: number, y1: number, v: number][]) => { const out = new Uint8Array(w * h); for (const [x, y, x1, y1, v] of all) for (let b = y; b < y1; b++) out.fill(v, b * w + x, b * w + x1); return out }
  const py = plane([10, 10, 60, 40, 40]), own = plane([10, 10, 60, 40, 40], [70, 10, 100, 30, 40], [10, 50, 40, 70, 40], [70, 50, 100, 60, 40]), whose = Uint16Array.from(own, (v, p) => (v ? (p % w >= 70 && p >= 45 * w ? 2 : 1) : 0))
  const rgba = new Uint8Array(w * h * 4), look = (x0: number, y0: number, x1: number, y1: number, c: number[]) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) rgba.set([...c, 255], (y * w + x) * 4) }
  look(0, 0, w, h, [26, 92, 255])
  look(5, 5, 110, 75, [60, 50, 62])
  look(10, 10, 60, 40, [120, 150, 80])
  look(70, 10, 100, 30, [118, 148, 84])
  look(70, 50, 100, 60, [130, 90, 60])
  const now = joined(py, own, w, h, alike(rgba, py, w, { whose, names: [{ kind: 'land' }, { kind: 'dock' }] })), at = (x: number, y: number) => now[y * w + x]
  expect([at(85, 20), at(25, 60), at(85, 55), at(30, 20)]).toEqual([40, 0, 40, 40])
  expect(joined(py, own, w, h)[60 * w + 25]).toBe(40)
})
