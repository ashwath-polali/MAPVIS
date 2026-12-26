import { expect, test } from 'vitest'
import { stay } from '../../src/finish/put.ts'

test('the people of an island stay when it gets a new painting', () => {
  const made = { assets: [{ id: 'host', x: 9, y: 9, srcAt: [1, 1, 80, 80] }] }
  const had = { assets: [{ id: 'host', x: 5, y: 5 }, { id: 'thrower', x: 40, y: 60, src: 'assets/thrower/east-0.png', srcAt: [7, 7, 72, 72], dirsAt: {}, looks: [{ name: 'throw', dirsAt: {} }] }, { id: 'skiff', x: 1, y: 1 }] }
  expect(stay(made, had)).toBe(true)
  expect(made.assets).toEqual([{ id: 'host', x: 9, y: 9, srcAt: [1, 1, 80, 80] }, { id: 'thrower', x: 40, y: 60, src: 'assets/thrower/east-0.png', looks: [{ name: 'throw' }] }])
})

test('a new island has nobody who could stay', () => {
  expect(stay({ assets: [{ id: 'host', x: 1, y: 1 }] }, null)).toBe(false)
})
