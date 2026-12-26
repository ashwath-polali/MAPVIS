import { expect, it } from 'vitest'
import type { Block, Plan } from '../src/blocks/plan.ts'
import { factsOf, isDone, offers, ringsOf, shortOf, wordsIn } from '../src/page/rings.ts'
import { SPACE, TALL, halfOf, twoLines } from '../src/page/paintRings.ts'
import { BIG } from './idea/designed.ts'

const IDEA = JSON.stringify({ about: 'Culinary Arts', big: "It's a giant copper pot hanging over a fire.", game: 'You carry plates to the tables and may not drop one.', true: [{ what: 'the apple tree behind the kitchen', who: 'a senior' }, { what: 'red benches', who: '' }], host: { name: '', looks: '', yes: false } })
const plan = (...blocks: Block[]): Plan => ({ id: 'a', name: 'a', blocks }), named = (name: string, at: [number, number]): Block => ({ kind: 'model', name, at, parts: [{ box: [-1, -1, 0, 1, 1, 1] }] })
const ring = (kind: string, id = 'culinary') => ringsOf(IDEA, id).find((r) => r.kind === kind)!

it('every answer waits as a ring, and the dock too', () => {
  const all = ringsOf(IDEA, 'culinary')
  expect(all.map((r) => r.kind)).toEqual(['big', 'game', 'dock', 'true', 'true'])
  expect(all[0].says).toBe('a giant copper pot hanging over a fire')
  expect(all.every((r) => Math.abs(r.at[0]) <= 26 && Math.abs(r.at[1]) <= 26)).toBe(true)
})

it('without an idea there is nothing, and a broken file is no idea', () => {
  for (const none of [null, undefined, '', '{', '{}', '{"about": "Band"}', '[]', '{"true": 3}']) expect(ringsOf(none, 'a')).toEqual([])
})

it('two islands do not start the same way', () => {
  const at = (id: string) => JSON.stringify(ringsOf(IDEA, id).slice(0, 3).map((r) => r.at))
  expect(new Set(['band', 'track', 'spanish', 'chess', 'drama-club', 'asl', 'deca'].map(at)).size).toBeGreaterThan(3)
})

it('rings stay where somebody pulled them', () => expect(ringsOf(IDEA, 'a', { big: [3, 4] })[0].at).toEqual([3, 4]))

it('something in the ring with one of its words is enough', () => {
  const r = ring('big'), [x, y] = r.at
  expect(isDone(r, plan(named('pot', [x + 1, y])))).toBe(true)
  expect(isDone(r, plan(named('a big thing', [x, y])))).toBe(false)
  expect(isDone(r, plan({ kind: 'house', at: [x, y], size: [4, 4] }))).toBe(false)
})

it('anywhere else it takes two words, or the only one there is', () => {
  const r = ring('big'), far: [number, number] = [r.at[0] + 30, r.at[1]]
  expect(isDone(r, plan(named('pot', far)))).toBe(false)
  expect(isDone(r, plan(named('copper pot', far)))).toBe(true)
  const [whale] = ringsOf('{"big": "a whale"}', 'a')
  expect(isDone(whale, plan(named('old whale', far)))).toBe(true)
})

it('the dock and the game are done when they are there', () => {
  expect(isDone(ring('dock'), plan())).toBe(false)
  expect(isDone(ring('dock'), plan({ kind: 'dock', from: [9, 0], to: [15, 0] }))).toBe(true)
  expect(isDone(ring('game'), { ...plan(), spots: { game: [1, 1] } })).toBe(true)
})

it('a thing without a name gets offered the answers, and a tree does not', () => {
  const all = ringsOf(IDEA, 'culinary'), box: Block = { kind: 'model', at: ring('big').at, parts: [] }
  expect(offers(box, all)[0].kind).toBe('big')
  expect(offers({ ...box, name: 'pot' }, all)).toEqual([])
  expect(offers({ kind: 'tree', at: [0, 0] }, all)).toEqual([])
})

it('the short version of an answer never ends in the middle of something', () => {
  for (const s of BIG) {
    const t = shortOf(s, 34)
    expect(t.length).toBeLessThanOrEqual(34)
    expect(t.length).toBeGreaterThan(5)
    expect(t).not.toMatch(/ (a|an|the|of|with|and|in|on|as|over)$/)
    expect(wordsIn(s).length).toBeGreaterThan(0)
  }
})

it('no words lie on other words, and no small ring on them', () => {
  const what = ['the apple tree behind', 'a wall with every apron', 'the painted wooden ladder', 'the old brass bell tower', 'three ovens in one row', 'the menu board outside']
  for (const id of ['band', 'track', 'spanish', 'chess', 'drama-club', 'asl', 'deca']) for (const big of ['a pot', 'a giant copper pot as big as a ship']) {
    const all = ringsOf(JSON.stringify({ big, game: 'x', true: what.map((t) => ({ what: t })) }), id).map((r) => {
      const x = (r.at[0] - r.at[1]) * 8, y = (r.at[0] + r.at[1]) * 4, rx = halfOf(r), lines = twoLines(r.short), half = Math.max(...lines.map((l) => l.length)) * 4.4 + SPACE, tall = lines.length * TALL, small = r.wide < 4
      return { is: r.id, x0: x - Math.max(half, small ? rx : 0), x1: x + Math.max(half, small ? rx : 0), y0: small ? y - rx / 2 : y - tall / 2, y1: small ? y + rx / 2 + SPACE + tall : y + tall / 2 }
    })
    const on = all.flatMap((a, i) => all.slice(i + 1).filter((b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1).map((b) => `${id}: ${a.is} on ${b.is}`))
    expect(on).toEqual([])
  }
})

it('an answer that is a whole sentence is only read out', () => {
  const says = ['Both calculus classes spend a day at the beach each June', 'our singers dance on the tables', 'a wooden rack with five colorful surfboards', 'the stage of the spring play', 'a mural that students paint every year', 'a can of blue paint'], file = JSON.stringify({ about: 'x', big: 'a wave', game: 'surf', true: says.map((what) => ({ what, who: 'me' })) })
  expect(ringsOf(file, 'a').filter((r) => r.kind === 'true').map((r) => r.says)).toEqual(['a wooden rack with five colorful surfboards', 'the stage of the spring play', 'a mural that students paint every year', 'a can of blue paint'])
  expect(factsOf(file)).toEqual(['Both calculus classes spend a day at the beach each June.', 'Our singers dance on the tables.'])
})

it('stays done when somebody gives the thing another name', () => {
  const [r] = ringsOf(JSON.stringify({ big: 'a giant wave' }), 'a'), plan = (more: object) => ({ id: 'a', name: 'a', blocks: [{ kind: 'house', at: [20, 20] as [number, number], ...more }] })
  expect(isDone(r, plan({ name: 'surf shack' }))).toBe(false)
  expect(isDone(r, plan({ name: 'surf shack', answers: 'a giant wave' }))).toBe(true)
})

it('something giant made from words closes the wish of the idea, whatever it is called', () => {
  const plan = { id: 'bay', name: 'Bay', blocks: [{ kind: 'land', h: 2, box: [-9, -9, 9, 9] }, { kind: 'model', name: 'bones', at: [0, 0], parts: [{ size: [6, 1, 4], at: [0, 0, 0], painted: 'a huge whale skull with an open mouth' }] }] } as never
  const wish = { id: 'big', kind: 'big', says: 'the giant skeleton of a whale', at: [0, 0], wide: 6 } as never
  expect(isDone(wish, plan)).toBe(true)
  expect(isDone({ ...(wish as object), says: 'a giant wave' } as never, plan)).toBe(false)
})
