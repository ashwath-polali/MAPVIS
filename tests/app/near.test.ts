import { expect, it } from 'vitest'
import { close } from '../../src/app/near.ts'

const sea = Array.from({ length: 85 }, (_, i) => ({ id: i, x: (i % 10) * 2100 + (i % 3) * 300, y: Math.floor(i / 10) * 1700 + (i % 4) * 200, map: i % 9 === 0 }))

it('keeps every island clear of the others and of their names', () => {
  const all = close(sea)
  for (const a of all) for (const b of all) if (a.id < b.id) expect(Math.hypot((a.x - b.x) / 860, (a.y - b.y) / 600)).toBeGreaterThan(0.9)
})

it('brings them so close that a window is full of them', () => {
  const all = close(sea), wide = Math.max(...all.map((q) => q.x)) - Math.min(...all.map((q) => q.x))
  expect(wide).toBeLessThan(11000)
})

it('puts the ones somebody builds nearer to the middle', () => {
  const all = close(sea), far = (q: { x: number; y: number }) => Math.hypot(q.x / 860, q.y / 600), mean = (of: typeof all) => of.reduce((n, q) => n + far(q), 0) / of.length
  expect(mean(all.filter((q) => q.map))).toBeLessThan(mean(all.filter((q) => !q.map)) * 0.75)
})

it('gives everybody the same ocean, and one island alone lies in the middle', () => {
  expect(close(sea)).toEqual(close(sea))
  expect(close([{ x: 900, y: 400, map: null }])).toEqual([{ x: 0, y: 0, map: null }])
  expect(close([])).toEqual([])
})
