// what a game does when somebody presses play, the list that is the order, and pictures that get found
import { expect, test } from 'vitest'
import { grouped, intoPlace, outOfPlace, sort, twice, typed, ungrouped, type Now } from '../../src/finish/game/edit.ts'
import { pieces, sizeFor } from '../../src/finish/game/isle.ts'
import type { Job } from '../../src/finish/game/jobs.ts'
import { floorOf, read, type Kept, type Thing } from '../../src/finish/game/kept.ts'
import { order } from '../../src/finish/game/order.ts'
import { ends, Round } from '../../src/finish/game/playing.ts'
import { whole } from '../../src/finish/game/python.ts'
import { begins, GAMES, sounds } from '../../src/finish/game/ready.ts'
import { fits, found } from '../../src/finish/game/tags.ts'
import { flat, hit, readStage, START, W } from '../../src/paint/stage.ts'

const size = (t: Pick<Thing, 'kind' | 'w' | 'h'>) => (t.kind === 'thor' ? { w: 16, h: 36 } : { w: t.w, h: t.h })
const kept = (more: Partial<Kept>, ...things: Partial<Thing>[]): Kept => read(JSON.stringify({ v: 2, floor: null, walls: [], ...more, things: [{ id: 't1', kind: 'thor', name: 'Thor', x: 320, y: 250, w: 16, h: 36 }, ...things.map((t, i) => ({ id: `t${i + 2}`, kind: 'box', name: `box ${i}`, x: 100, y: 200, w: 20, h: 20, color: '#2f918b', ...t }))] }))
const round = (k: Kept) => new Round(k, floorOf(k, START), size, () => 0.5), run = (r: Round, secs: number) => { for (let t = 0; t < secs; t += 1 / 60) r.step(1 / 60) }
const when = (is: 'touch' | 'space' | 'lands', ...then: Extract<Job, { how: 'when' }>['then']): Job => ({ how: 'when', is, then })

test('an apple that falls on Thor is a point, and one that lands is a heart', () => {
  const k = kept({ rules: { lives: 2 } }, { name: 'apple', x: 320, y: 250, does: [{ how: 'falls', secs: 1 }, when('touch', { do: 'point', n: 1 }, { do: 'again' }), when('lands', { do: 'heart' })] })
  const r = round(k)
  run(r, 1.2)
  expect(r.score).toBe(1)
  expect(r.lives).toBe(2)
  // he walks away, and nobody catches it
  r.arrows = [-1, 0]
  run(r, 1.4)
  expect(r.lives).toBe(1)
})

test('two hearts, two hits, and the round is over', () => {
  const r = round(kept({ rules: { lives: 2 } }, { name: 'ghost', x: 320, y: 250, does: [{ how: 'after', fast: 60 }, when('touch', { do: 'heart' })] }))
  run(r, 12)
  expect(r.over).toMatchObject({ won: false })
  expect(r.lives).toBe(0)
})

test('Space jumps over what lies on the floor', () => {
  const k = kept({}, { name: 'log', x: 420, y: 250, w: 30, h: 14, does: [when('touch', { do: 'lose' })] }), walks = round(k), jumps = round(k)
  walks.arrows = jumps.arrows = [1, 0]
  run(walks, 1.2)
  for (let t = 0; t < 1.2; t += 1 / 60) { if (Math.abs(jumps.hero!.x - 380) < 2) jumps.press(' '); jumps.step(1 / 60) }
  expect(walks.over?.won).toBe(false)
  expect(jumps.over).toBeNull()
})

test('every game to start from can end, and it is a file that runs', () => {
  for (const g of GAMES) {
    const k = begins(kept({}), g), text = whole(k, START, {}, false, 'Try').map((r) => r.text).join('\n')
    expect(ends(k), g.id).toBe(true)
    expect(read(JSON.stringify(k)).things.length, g.id).toBe(k.things.length)
    expect(text, g.id).toMatch(/def start\(self\):/)
    const r = round(k)
    run(r, 5)
    expect(Number.isFinite(r.hero!.x + r.score), g.id).toBe(true)
  }
  expect(sounds('you catch noodles that fall from the sky')).toBe('catch')
  expect(sounds('people sit there')).toBeNull()
})

test('what is on top in the list is in front, also when its feet are higher up', () => {
  let n: Now = { kept: kept({}, { name: 'a', y: 300 }, { name: 'b', y: 200 }, { name: 'c', y: 250 }), place: START }
  const names = () => order(n.kept.things).filter((t) => t.kind === 'box').map((t) => t.name)
  expect(names()).toEqual(['b', 'c', 'a'])
  n = sort(n, 't3', null)
  expect(names()).toEqual(['c', 'a', 'b'])
  n = sort(n, 't2', 't4')
  expect(names()).toEqual(['a', 'c', 'b'])
})

test('a group stays one when it gets copied, and it comes apart again', () => {
  let n: Now = grouped({ kept: kept({}, { name: 'head' }, { name: 'body' }), place: START }, ['t2', 't3'])
  const g = n.kept.things[1].group!
  expect(n.kept.things[2].group).toBe(g)
  const t = twice(n, ['t2', 't3'], 40, 0), copies = t.now.kept.things.filter((o) => t.ids.includes(o.id))
  expect(new Set(copies.map((o) => o.group)).size).toBe(1)
  expect(copies[0].group).not.toBe(g)
  n = ungrouped(n, ['t2'])
  expect(n.kept.things.some((o) => o.group)).toBe(false)
  expect(n.kept.groups ?? {}).toEqual({})
})

test('a turned box stays turned as a part of the place', () => {
  const n = intoPlace({ kept: kept({}, { name: 'mountain', x: 320, y: 180, w: 200, h: 20, angle: 45 }), place: START }, 't2')
  const place = readStage(JSON.stringify(n.now.place))!, at = (x: number, y: number) => [...flat(place).slice((y * W + x) * 4, (y * W + x) * 4 + 3)].join(), [s] = place.shapes, x = s.x + 100, y = s.y + 10
  expect(s.turn).toBe(45)
  expect(at(x + 50, y + 50)).toBe(at(x, y))
  expect(at(x + 80, y)).not.toBe(at(x, y))
  expect([hit(place, x + 50, y + 50), hit(place, x + 80, y)]).toEqual([0, -1])
  expect(outOfPlace(n.now, n.id).now.kept.things.at(-1)).toMatchObject({ name: 'mountain', angle: 45 })
})

test('a word finds what you can see on a picture', () => {
  const all = ['soup', 'spaghetti', 'barrel', 'planks', 'ball', 'burger'], get = (said: string) => found(all, said, (n) => n)
  expect(get('noodle')).toEqual(['soup', 'spaghetti'])
  expect(get('bowl')).toContain('soup')
  expect(get('drum')).toEqual(['barrel'])
  expect(get('ball')[0]).toBe('ball')
  expect(get('dragon')).toEqual([])
  expect(fits('noodle bowl', 'Noodle Bowl')).toBe(3)
})

test('everything on the island is a picture, only the ground is not', () => {
  const at: [number, number] = [0, 0], plan = { groups: { g1: { name: 'Noodle bowl' } }, blocks: [{ kind: 'land', at, size: [20, 20] }, { kind: 'model', name: 'bowl', at, group: 'g1', parts: [{}] }, { kind: 'model', name: 'noodles', at, group: 'g1', parts: [{}] }, { kind: 'tree', at }, { kind: 'path', at }, { kind: 'tree', name: 'tree 2', at }] }
  const all = pieces(plan as unknown as Parameters<typeof pieces>[0])
  expect(all[0]).toMatchObject({ name: 'Noodle bowl' })
  expect(all[0].blocks.length).toBe(2)
  expect(all.map((p) => p.name.toLowerCase())).toEqual(['noodle bowl', 'tree', 'bowl', 'noodles'].filter((n) => all.some((p) => p.name.toLowerCase() === n)))
  expect(all.some((p) => /land|path|ground/i.test(p.name))).toBe(false)
  // something huge still fits on the screen, and something tiny can be seen
  expect(400 * sizeFor(400, 100)).toBeLessThanOrEqual(300)
  expect(8 * sizeFor(8, 8)).toBeGreaterThan(20)
})

test('a number somebody typed for the floor stays the way he typed it', () => {
  const floor = { x: 0, y: 143, w: 640, h: 217 }
  expect(typed(floor, 'floor', { y: 204 })).toEqual({ x: 0, y: 0, w: 640, h: 204 })
  expect(typed({ x: 100, y: 100, w: 200, h: 50 }, 'wall', { x: 60 })).toEqual({ x: 0, y: 100, w: 120, h: 50 })
  expect(typed({ x: 100, y: 100, w: 200, h: 50 }, 'piece', { x: 60 })).toEqual({ x: -40, y: 100, w: 200, h: 50 })
})
