import { expect, it } from 'vitest'
import type { Spot } from '../../server/client.ts'
import { both, bothSpots } from '../../src/app/both.ts'

const land = { kind: 'land', round: [0, 0, 20, 16], h: 2 }, tree = (x: number) => ({ kind: 'tree', at: [x, 4] }), plan = (...blocks: object[]) => JSON.stringify({ id: 'harbor', name: 'Harbor', blocks })
const kinds = (p: ReturnType<typeof both>) => (JSON.parse(p!).blocks as { kind: string; at?: number[] }[]).map((b) => (b.at ? `${b.kind} ${b.at[0]}` : b.kind))

it('keeps what both of them put on the island', () => {
  expect(kinds(both(plan(land), plan(land, tree(1), tree(2)), plan(land, tree(9))))).toEqual(['land', 'tree 1', 'tree 2', 'tree 9'])
})

it('lets one take something away and the other move something', () => {
  expect(kinds(both(plan(land, tree(1), tree(2)), plan(land, tree(2)), plan(land, tree(1), tree(7))))).toEqual(['land', 'tree 7'])
})

it('does not double what got there already, and knows the same block with its words in another order', () => {
  expect(kinds(both(plan(land), plan(land, tree(1)), plan(land, tree(1), tree(3))))).toEqual(['land', 'tree 1', 'tree 3'])
  expect(kinds(both(plan(land, tree(1)), plan({ h: 2, round: [0, 0, 20, 16], kind: 'land' }, tree(1), tree(2)), plan(land)))).toEqual(['land', 'tree 2'])
  expect(kinds(both(plan(land, tree(1), tree(1)), plan(land, tree(1), tree(1)), plan(land, tree(1))))).toEqual(['land', 'tree 1'])
})

it('starts from nothing when both of them drew on an empty ocean', () => {
  expect(kinds(both('{}', plan(land), plan(land, tree(4))))).toEqual(['land', 'tree 4'])
})

it('puts two answers of one idea together, and the last one wins where both wrote', () => {
  const idea = (more: object) => JSON.stringify({ about: 'Band', big: '', game: '', true: [{ what: 'a', who: '' }, { what: 'b', who: '' }], host: { name: '', looks: '', yes: false }, ...more })
  const got = both(idea({}), idea({ big: 'a tuba', host: { name: 'Captain Finn', looks: '', yes: false } }), idea({ game: 'Play in time.', big: 'a drum', host: { name: '', looks: 'a purple hat', yes: false }, true: [{ what: 'a', who: 'pearl' }, { what: 'b', who: '' }] }))
  expect(JSON.parse(got!)).toMatchObject({ about: 'Band', big: 'a drum', game: 'Play in time.', host: { name: 'Captain Finn', looks: 'a purple hat' }, true: [{ what: 'a', who: 'pearl' }, { what: 'b' }] })
})

it('keeps the spots of both, and one that somebody moved while the other one gave it a word', () => {
  const at = (name: string, x: number, more: Partial<Spot> = {}): Spot => ({ name, kind: 'point', x, y: 4, ...more })
  expect(bothSpots([at('fire', 1), at('sign', 2), at('old', 3)], [at('fire', 9), at('sign', 2), at('old', 3), at('theirs', 5)], [at('fire', 1, { label: 'The fire' }), at('sign', 2), at('mine', 6)]))
    .toEqual([at('fire', 9, { label: 'The fire' }), at('sign', 2), at('theirs', 5), at('mine', 6)])
})

it('gives the second one another name when both put a new spot somewhere', () => {
  const at = (name: string, x: number): Spot => ({ name, kind: 'point', x, y: 4 }), names = (all: Spot[]) => all.map((s) => `${s.name} ${s.x}`)
  expect(names(bothSpots([at('spot', 1)], [at('spot', 1), at('spot_2', 5), at('spot_3', 6)], [at('spot', 1), at('spot_2', 9)]))).toEqual(['spot 1', 'spot_2 5', 'spot_3 6', 'spot_4 9'])
  expect(names(bothSpots([], [at('spot', 5)], [at('spot', 5)]))).toEqual(['spot 5'])
})

it('says no to a file that is broken', () => {
  expect(both('{}', '{"blocks": [', plan(land))).toBe(null)
  expect(both('{}', '[1, 2]', plan(land))).toBe(null)
})
