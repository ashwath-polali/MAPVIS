import { expect, test } from 'vitest'
import { cardOf, inGate, painted } from '../src/blocks/painted.ts'
import { made } from '../src/paint/first.ts'
import { giantSaid, orders } from '../src/paint/orders.ts'
import { read } from '../src/paint/words.ts'

/** two posts and a beam on nothing */
function gate() {
  const w = 60, h = 60, rgba = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (y < 16 || x < 14 || x >= 46) rgba.set([150, 120, x < 30 ? 90 : 60, 255], (y * w + x) * 4)
  return { w, h, rgba }
}

test('a picture is one thing that stands eight steps high and keeps its colors', () => {
  const b = painted(gate(), 'old gate')!
  expect(b.name).toBe('old gate')
  expect(b.parts).toHaveLength(1)
  expect(cardOf(b)?.size).toEqual([expect.closeTo(8 / Math.SQRT2, 1), expect.any(Number), 8])
  expect(cardOf(b)?.art.front.colors).toHaveLength(2)
  expect(painted({ w: 8, h: 8, rgba: new Uint8ClampedArray(256) })).toBeNull()
})

test('the middle of a gate is open, but only when somebody says that he walks through', () => {
  const b = { ...painted(gate(), 'old gate')!, at: [10, 10] as [number, number] }
  expect(inGate(b, 10, 10)).toBe(false)
  const open = { ...b, through: true }
  expect(inGate(open, 10, 10)).toBe(true)
  expect(inGate(open, 12.2, 7.8)).toBe(false)
  expect(inGate(open, 7.8, 12.2)).toBe(false)
})

test('the painter gets the words of somebody, and nothing is in there twice', () => {
  expect(giantSaid('a stone hand as big as a house')).toMatch(/^One single giant stone hand, as big as a house\. It stands alone and upright/)
  expect(giantSaid('The giant ferris wheel')).toMatch(/^One single giant ferris wheel, as big as a house\./)
  expect(giantSaid('tree')).toContain('golden hour')
  expect(giantSaid('tree', 'night')).not.toContain('golden hour')
})

test('every try is one request for one generation, and the next one has another seed', () => {
  const [one, two] = [1, 2].map((round) => orders('giant', { words: read(''), giant: 'a tree', round, file: () => null, ours: () => new Uint8Array(), onto: () => { throw new Error('nothing gets cut out') }, rough: (b: Uint8Array) => b }))
  expect(one).toHaveLength(1)
  expect(one[0]).toMatchObject({ part: 'giant/1', route: 'create-image-pixen', price: 1, body: { image_size: { width: 256, height: 256 }, no_background: true, view: 'low top-down', detail: 'highly detailed' } })
  expect(two[0].body).not.toEqual(one[0].body)
})

test('the painter of the island hears that it is painted already', () => {
  expect(made({ bits: [{ part: { painted: true } }] } as never)).toBe('It is painted already, so keep its look and its colors.')
})
