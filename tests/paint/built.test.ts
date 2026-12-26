import { describe, expect, it } from 'vitest'
import type { Block, Part, Plan } from '../../src/blocks/plan.ts'
import { wholes } from '../../src/blocks/whole.ts'
import { firstWords, made, missing, seen } from '../../src/paint/first.ts'

const LAND: Block = { kind: 'land', name: 'land', box: [-16, -16, 16, 16], h: 2 }
const part = (shape: string, at: number[], size: number[], color: string) => ({ shape, at, size, color }) as Part
const one = (shape: string, at: [number, number], z: number, size: number[], color: string, name?: string): Block => ({ kind: 'model', ...(name ? { name } : {}), at, ...(z ? { on: z } : {}), parts: [part(shape, [0, 0, 0], size, color)] })
const planOf = (...blocks: Block[]): Plan => ({ id: 'test', name: 'Test', rocks: false, beach: false, blocks: [LAND, ...blocks] })
const ROBOT = [one('box', [-8, -8], 0, [4, 4, 6], 'green', 'robot'), one('box', [-8, -8], 6, [3, 3, 3], 'green'), one('tube', [-11, -8], 3, [1, 1, 4], 'grey'), one('tube', [-5, -8], 3, [1, 1, 4], 'grey'), one('ball', [-8, -8], 9, [1, 1, 1], 'red')]

describe('what the painter hears about things out of shapes', () => {
  it('a robot out of five shapes is one robot', () => {
    const all = wholes(planOf(...ROBOT)).filter((w) => w.name === 'robot')
    expect(all).toHaveLength(1)
    expect(all[0].who).toHaveLength(5)
  })
  it('names its pieces and their colors', () => {
    const [s] = seen(planOf(...ROBOT)).filter((x) => x.name === 'robot'), said = made(s)
    expect(said).toMatch(/green/)
    expect(said).toMatch(/red/)
    expect(firstWords('island', planOf(...ROBOT), null)).toMatch(/a robot/i)
  })
  it('two things that stand apart stay two', () => {
    expect(wholes(planOf(one('box', [-8, -8], 0, [2, 2, 2], 'red', 'crate'), one('box', [8, 8], 0, [2, 2, 2], 'red', 'chest'))).filter((w) => w.name === 'crate' || w.name === 'chest')).toHaveLength(2)
  })
  it("doesn't ask about shapes nobody named", () => {
    const plan = planOf(one('box', [4, 4], 0, [2, 2, 2], 'red'), one('ball', [-6, 6], 0, [2, 2, 2], 'blue', 'planet'))
    expect(missing(plan, 'An island.')).toEqual(['planet'])
  })
  it('asks about the biggest thing first', () => {
    const plan = planOf(one('box', [8, 8], 0, [1, 1, 1], 'red', 'book'), one('box', [-6, -6], 0, [8, 8, 8], 'blue', 'castle'))
    expect(missing(plan, 'An island.')[0]).toBe('castle')
  })
  it('says an island and a boat', () => {
    expect(firstWords('island', planOf(), { about: 'art' })).not.toMatch(/\ba [aeio]/i)
  })
})
