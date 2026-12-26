import fs from 'node:fs'
import path from 'node:path'
import { expect, it } from 'vitest'
import type { Plan } from '../../src/blocks/plan.ts'
import { early, sticksOut } from '../../src/finish/early.ts'
import { called, joined, REACH } from '../../src/finish/put.ts'
import { floorOf, wrongs } from '../../src/finish/wrong.ts'
import { full } from '../../src/paint/full.ts'
import { picture } from '../../src/blocks/picture.ts'

const land = { kind: 'land', h: 6, shape: [[-13, -13], [13, -13], [13, 13], [-13, 13]] }, plan = (...blocks: object[]) => ({ id: 'x', name: 'x', blocks: [land, ...blocks] }) as unknown as Plan
const of = (p: Plan) => { const { w, h, origin } = picture(full(p).d); return { ...early({ plan: p, w, h, origin }), w, h, at: (x: number, y: number, z = 6): [number, number] => [Math.round(origin[0] + 8 * (x - y)), Math.round(origin[1] + 8 * ((x + y) / 2 - z))] } }
const torch = (at: number[]) => ({ kind: 'model', name: 'torch', at, parts: [{ shape: 'cylinder', at: [0, 0, 0], size: [1, 1, 5], color: '#8a5a3c' }] })

it('Thor can walk on a drawing long before python has seen it, and not on what stands there or on lava', () => {
  const e = of(plan({ kind: 'pool', name: 'lava', round: [6, 6, 4], of: 'lava' }, torch([-6, -6]))), level = ([x, y]: [number, number]) => e.levels[y * e.w + x], p = e.at(0, 0)
  expect(level(p)).toBeGreaterThan(0)
  expect(level(p) % 20).toBe(0)
  expect(level([2, 2])).toBe(0)
  const lava = e.at(6, 6, 5.7), i = lava[1] * e.w + lava[0]
  expect(e.shines[i]).toBe(1)
  expect(e.levels[i]).toBe(0)
  expect(e.shines[p[1] * e.w + p[0]]).toBe(0)
})

it('knows where every copy of a thing stands', () => {
  const e = of(plan(torch([-6, -6]), torch([6, -6]), torch([0, 6]))), t = e.names.find((n) => n.name === 'torch')!
  expect(t.at).toHaveLength(3)
  for (const [x, y] of t.at) expect(e.whose[(y - 12) * e.w + x]).toBe(e.names.indexOf(t) + 1)
})

it('a narrow spot only matters where Thor has to get through', () => {
  // two rooms, a narrow door between them, and a corner nobody needs that is just as narrow
  const w = 100, h = 60, levels = new Uint8Array(w * h), box = (x0: number, y0: number, x1: number, y1: number) => { for (let y = y0; y < y1; y++) levels.fill(40, y * w + x0, y * w + x1) }
  box(5, 5, 40, 55); box(60, 5, 95, 55); box(40, 27, 60, 34); box(5, 0, 12, 5)
  const spots = [{ name: 'host', x: 80, y: 30, stand: [78, 30], kind: 'post', label: 'Host' }] as never, say = ['the way is hardly wide enough at 50,30 and 8,2'], f = floorOf(levels, w, h, [20, 30])
  const marks = wrongs(say, spots, f).flatMap((r) => r.marks ?? [])
  expect(marks.map((m) => [m.x, m.y])).toEqual([[50, 30]])
  expect(wrongs(['the way is hardly wide enough at 8,2'], spots, f)).toEqual([])
})

it('only what is off the paper sticks out', () => {
  const out = sticksOut(800, 400)
  expect(out(200 * 800 + 400)).toBe(false)
  expect(out(200 * 800 + 10)).toBe(true)
  expect(out(3 * 800 + 400)).toBe(true)
})

it('finds most of the floor that python finds on real islands', { timeout: 60000 }, () => {
  const REAL = path.join(import.meta.dirname, '../paint/real/football/plan.json'), p = JSON.parse(fs.readFileSync(REAL, 'utf8')) as Plan, e = of(p), n = e.levels.reduce((a, v) => a + (v ? 1 : 0), 0)
  expect(n / (e.w * e.h)).toBeGreaterThan(0.08)
  expect(e.start).not.toBeNull()
})

it('the host and the game have their spots as soon as the drawing is there', () => {
  const p = { ...plan(), spots: { host: [4, 2], the_bell: { at: [-6, 0], label: 'Old bell' } } } as unknown as Plan, e = of(p)
  expect(e.spots.map((q) => [q.name, q.label, q.x, q.y])).toEqual([['host', 'host', ...e.at(4, 2)], ['the_bell', 'Old bell', ...e.at(-6, 0)]])
  expect(of(plan()).spots).toEqual([])
  // Thor gets on land at the inner end of the dock, and the ship lies at the outer one
  const { start, ship } = of(plan({ kind: 'dock', from: [13, 0], to: [20, 0] })), far = (q: [number, number] | null) => q![0]
  expect(far(ship)).toBeGreaterThan(far(start) + 30)
  expect(of(plan()).ship).toBeNull()
})

it("python puts a spot exactly where it belongs, and never moves one that somebody pulled away", () => {
  const post = (name: string, x: number, y: number, more = {}) => ({ name, label: name, kind: 'post' as const, x, y, r: REACH, ...more }), all = () => true
  const found = [post('host', 101, 52, { r: 11, stand: [114, 59], facing: 'north-west', placement: 'host', meta: { ring: [10, 5] } }), post('game', 150, 80, { stand: [150, 80] })], laid: Record<string, [number, number]> = { host: [100, 50], game: [149, 78] }, had = ['host', 'game']
  expect(joined([post('host', 100, 50), post('game', 149, 78)], found, laid, had, all)).toMatchObject([{ x: 101, y: 52, stand: [114, 59], placement: 'host' }, { x: 150, y: 80, stand: [150, 80] }])
  const [host, piano] = joined([post('host', 60, 40), post('piano', 10, 10)], found, laid, had, all)
  expect(host).toMatchObject({ x: 60, y: 40, placement: 'host' })
  expect(host.stand).toBeTruthy()
  expect(piano).toEqual(post('piano', 10, 10))
  // the drawing said already that it's the host, and he was pulled away before python came
  expect(joined([post('host', 60, 40, { placement: 'host' })], found, laid, had, all)[0]).toMatchObject({ x: 60, y: 40, placement: 'host', stand: expect.anything() })
  // the game was deleted meanwhile, and it doesn't come back
  expect(joined([post('host', 100, 50)], found, laid, had, all).map((q) => q.name)).toEqual(['host'])
  expect(called(found, 'Mr. Cole').map((q) => q.label)).toEqual(['Mr. Cole', 'game'])
  expect(called([post('host', 1, 1, { label: 'Kim' })], 'Mr. Cole')[0].label).toBe('Kim')
})

it('nothing that grows by itself closes the only way to the host', () => {
  for (const [deg, wide] of [[0, 3], [20, 1.6], [45, 2.2], [90, 2.2]]) {
    const a = (deg * Math.PI) / 180, turn = ([x, y]: number[]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)], round = (cx: number, from: number) => Array.from({ length: 11 }, (_, i) => { const t = from + (i + 0.5) * 0.5; return [cx + 5 * Math.cos(t), 5 * Math.sin(t)] })
    // two round pieces of land with a small bridge of land between them, drawn as one line
    const shape = [...round(-9, 0.17), [-4, -wide / 2], [4, -wide / 2], ...round(9, 3.31), [4, wide / 2], [-4, wide / 2]].map(turn), [x, y] = turn([-9, 0]), p = { id: 'x', name: 'x', blocks: [{ kind: 'land', h: 2, shape }, { kind: 'dock', from: [x + 2.8, y + 2.8], to: [x + 6.8, y + 6.8], wide: 2 }], spots: { host: { at: turn([9, 0]), label: 'host' } } } as unknown as Plan
    const { w, h, origin } = picture(full(p).d), e = early({ plan: p, w, h, origin }), host = e.spots[0], seen = new Uint8Array(w * h), far = (i: number, x: number, y: number) => Math.hypot((i % w) - x, Math.floor(i / w) - y)
    const line = [[...e.levels.keys()].filter((i) => e.levels[i]).reduce((m, i) => (far(i, ...e.start!) < far(m, ...e.start!) ? i : m))]
    for (let k = 0; k < line.length; k++) for (const j of [line[k] - 1, line[k] + 1, line[k] - w, line[k] + w]) if (e.levels[j] && !seen[j]) seen[j] = 1, line.push(j)
    expect(line.some((i) => far(i, host.x, host.y) < 6), `${deg} degrees, ${wide} wide`).toBe(true)
  }
})

it('something out of shapes that nobody gave a name can turn too, and two of them are two things', () => {
  const wheel = (at: number[]) => ({ kind: 'model', at, parts: [{ shape: 'cylinder', at: [0, 0, 0], size: [1, 1, 5], color: '#8a5a3c' }, { shape: 'box', at: [0, 0, 5], size: [4, 1, 4], color: '#8a5a3c' }] })
  const e = of(plan(wheel([-6, -6]), wheel([6, 6]))), on = ([x, y]: [number, number]) => e.whose[y * e.w + x], one = on(e.at(-6, -6, 12)), other = on(e.at(6, 6, 12))
  expect(one).toBeGreaterThan(0)
  expect(other).toBeGreaterThan(0)
  expect(other).not.toBe(one)
})
