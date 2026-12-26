import { expect, test } from 'vitest'
import { FRESH, read, type Kept } from '../../src/finish/game/kept.ts'
import { whole } from '../../src/finish/game/python.ts'
import { saved } from '../../src/finish/kit.tsx'
import { START } from '../../src/paint/stage.ts'

const line = (kept: Partial<Kept>, painted = false) => whole({ ...FRESH, ...kept }, START, {}, painted, 'Hoops').map((r) => r.text).filter((t) => /^ {4}scene/.test(t))

test('python names the place of the year', () => {
  expect(line({})).toEqual(['    scene = "stage"'])
  expect(line({ stage: 2 })).toEqual(['    scene = "stage-2"'])
  expect(line({ stage: 4 }, true)).toEqual(['    scene = "stage-4"'])
  // one that comes with the game wins, and the own one is still there when he goes back
  expect(line({ stage: 2, scene: 'market' })).toEqual(['    scene = "market"'])
})

test('the file of a year remembers which place it is in, and one without a place of its own says nothing', () => {
  expect(read(saved({ ...FRESH, stage: 3 })).stage).toBe(3)
  expect(read(saved(FRESH))).not.toHaveProperty('stage')
  for (const stage of [1, 5, '2', null]) expect(read(JSON.stringify({ things: [], stage }))).not.toHaveProperty('stage')
})
