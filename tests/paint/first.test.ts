import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { bare, firstIsland, firstPerson, firstWords, missing, question, says, seen, sentence } from '../../src/paint/first.ts'
import { body, read } from '../../src/paint/words.ts'
import type { Plan } from '../../src/blocks/plan.ts'

const real = (id: string) => JSON.parse(readFileSync(new URL(`./real/${id}/plan.json`, import.meta.url), 'utf8')) as Plan
const land = { kind: 'land', h: 6, shape: [[-15, -15], [15, -15], [15, 15], [-15, 15]] }
const plan = (...blocks: object[]) => ({ id: 'dogs', blocks: [land, ...blocks] }) as unknown as Plan

describe('the first words', () => {
  const dogs = plan({ kind: 'model', name: 'bone', at: [-9, -9], parts: [{ box: [-3, -3, 0, 3, 3, 8] }] }, { kind: 'house', name: 'dog house', at: [-9, 9], size: [5, 5] }, { kind: 'barrel', name: 'food bowl 1', at: [9, 9] }, { kind: 'barrel', name: 'food bowl 2', at: [10, 9] }, { kind: 'tree', of: 'palm', at: [9, -9] })
  it('say every name, where it stands and what the idea says about the giant thing', () => {
    const text = firstIsland(dogs, { about: 'Dogs', big: 'a white bone as big as a boat' })
    expect(text).toBe('A high green island about dogs. At the back stands a white bone as big as a boat. There is only one bone. On the left stands a dog house. In front stand two food bowls. A palm stands on the right.')
    expect(missing(dogs, text)).toEqual([])
  })
  it('know which name is gone again', () => {
    expect(missing(dogs, 'A high island with a dog house and a bowl on it.')).toEqual(['bone'])
    expect(sentence(dogs, 'bone')).toBe('At the back stands a bone.')
  })
  it('know that two boxes that stand somewhere are no stand', () => {
    const p = plan({ kind: 'model', name: 'home stand', at: [0, 0], parts: [{ box: [-3, -3, 0, 3, 3, 8] }] })
    for (const no of ['In front stand two boxes.', 'The boxes stand at the back.', 'A bone stands there and a tree grows.']) expect(missing(p, no)).toEqual(['home stand'])
    for (const yes of ['Behind that rises a stand with blue fronts.', 'The home stand is blue.', 'There is a small stand.', 'On the left are two bright stands with silver benches.']) expect(missing(p, yes)).toEqual([])
  })
  it('know that a pot as big as a house is no house', () => {
    const p = plan({ kind: 'model', name: 'soup pot', at: [-6, -6], parts: [{ box: [-3, -3, 0, 3, 3, 8] }] }, { kind: 'house', name: 'house', at: [6, 6], size: [5, 5] }), pot = 'A copper soup pot as big as a house hangs over a fire.'
    expect(missing(p, pot)).toEqual(['house'])
    expect(missing(p, `${pot} In front stands a small house.`)).toEqual([])
    expect(missing(p, firstIsland(p, { about: 'cooking', big: 'a copper soup pot as big as a house' }))).toEqual([])
  })
  it('ask with the short name, as long as only one thing has it', () => {
    const box = (name: string, x: number) => ({ kind: 'model', name, at: [x, 0], parts: [{ box: [-2, -2, 0, 2, 2, 4] }] }), wave = 'a giant ocean wave made of stone, curling over the beach'
    const of = (p: Plan, n: number) => question(p, seen(p).filter((s) => s.own)[n].name)
    expect(of(plan(box(wave, -8), box('surf shack with boards leaning on the wall', 8)), 0)).toBe('What does the giant ocean wave look like?')
    expect(of(plan(box('shelf with books', -8), box('shelf with old maps', 8)), 0)).toBe('What does the shelf with books look like?')
  })

  it('only have steps down to the boat when they end there', () => {
    const land = { kind: 'land', round: [0, 0, 14, 14], h: 2 }, dock = { kind: 'dock', from: [10.5, 13.5], to: [10.5, 20.5] }, steps = (...[x, y, x2, y2]: number[]) => ({ kind: 'stairs', from: [x, y], to: [x2, y2] })
    expect(firstIsland(plan(land, dock, steps(-8, -4, -5, -4)))).toMatch(/In front is a wooden dock\./)
    expect(firstIsland(plan(land, dock, steps(10.5, 10, 10.5, 12.5)))).toMatch(/Steps go down in front to a wooden dock\./)
    expect(firstIsland(plan(land, { kind: 'quay', box: [12, -3, 17, 3], h: 1.2 }, steps(8, 0, 11, 0)))).toMatch(/Steps go down .*stone landing\./)
  })

  it('ask about the big things until somebody says more', () => {
    const text = firstIsland(dogs, { big: 'a white bone as big as a boat' })
    expect(bare(dogs, text)).toEqual(['dog house', 'food bowl'])
    expect(bare(dogs, text).map((n) => question(dogs, n))).toEqual(['What does the dog house look like?', 'What do the food bowls look like?'])
    expect(bare(dogs, text.replace('a dog house', 'a red dog house with a round door'))).toEqual(['food bowl'])
  })
  it('never have smoke, people or the name of the school in them', () => {
    const text = firstIsland(dogs, { about: 'the BLHS Dog Club', big: 'a steaming bone' })
    expect(read(`ISLAND\n${text}\n`).faults.ISLAND ?? []).toEqual([])
    expect(text).not.toMatch(/steam|BLHS|Club/)
  })
  it('work for every drawing we have', () => {
    for (const id of ['culinary-arts', 'bandstand-1']) {
      const p = real(id), text = firstIsland(p, {})
      expect(missing(p, text)).toEqual([])
      expect(read(`ISLAND\n${text}\n`).faults.ISLAND ?? []).toEqual([])
      expect(seen(p).length).toBeGreaterThan(8)
    }
  })
  it('leave everything alone that somebody wrote', () => {
    const file = 'ISLAND\nMy own words about a red house.\n\nTROPHY\na tiny boat\n', now = firstWords(file, dogs, { big: 'a huge bone', host: { looks: 'A tall dog trainer with a cap' } })
    expect(body(now, 'ISLAND')).toBe('My own words about a red house.')
    expect(body(now, 'TROPHY')).toBe('a tiny boat')
    expect(body(now, 'COVER')).toMatch(/^A bone seen from very close/)
    expect(body(now, 'HOST')).toMatch(/^A tall dog trainer with a cap\./)
  })
  it('work without a drawing and without an idea', () => {
    expect(firstWords('', null, null)).toBe('')
    // the person from the Idea page. a senior is a student and nobody's grandpa
    const who = (looks: string, yes = true) => firstPerson({ host: { looks, yes } })
    expect(who('A senior with a long brown braid, a blue wetsuit and bare feet')).toBe('A seventeen year old student with a long brown braid, a blue wetsuit and bare feet.')
    expect(who('a sophomore girl in a red coat.')).toBe('A fifteen year old girl in a red coat.')
    expect(who('a tall baker')).toBe('A tall baker.')
    expect([who('a tall baker', false), who('  '), firstPerson(null)]).toEqual(['', '', ''])
    expect(firstIsland(plan({ kind: 'model', name: '好', at: [0, 0], parts: [{ box: [-1, -1, 0, 1, 1, 2] }] }))).toContain('A high green island')
  })
})

describe('a name with a hyphen', () => {
  it('counts as said when its last word is there', () => {
    expect(says('Wet-sand runs along the water.', 'wet-sand')).toBe(true)
    expect(says('At the bottom is wet sand.', 'wet-sand')).toBe(true)
    expect(says('A white wave rolls in.', 'big_wave')).toBe(true)
    expect(says('There is only dry grass.', 'wet-sand')).toBe(false)
  })
})
