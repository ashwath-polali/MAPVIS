import { expect, it } from 'vitest'
import { bend, grab } from '../../src/finish/brush.ts'

const LINE: [number, number][] = [[0, 0], [40, 0], [80, 0], [120, 0], [200, 0]]

it('a line can be grabbed anywhere, also between two of its points', () => {
  expect(grab(LINE, false, { x: 81, y: 3 }, 6)).toEqual({ i: 2, points: LINE })
  expect(grab(LINE, false, { x: 160, y: 4 }, 6)).toEqual({ i: 4, points: [...LINE.slice(0, 4), [160, 0], [200, 0]] })
  expect(grab(LINE, false, { x: 160, y: 9 }, 6)).toBe(null)
  // a round one also between its last point and its first
  expect(grab([[0, 0], [60, 0], [60, 60]], true, { x: 30, y: 30 }, 6)).toEqual({ i: 3, points: [[0, 0], [60, 0], [60, 60], [30, 30]] })
})

it('what is close goes along a little, and the ends stay where they are', () => {
  const at = grab(LINE, false, { x: 80, y: 0 }, 6)!, on = bend(at, false, { x: 80, y: 30 })
  expect(on[0]).toEqual([0, 0])
  expect(on[2]).toEqual([80, 30])
  expect(on[1][1]).toBeGreaterThan(0)
  expect(on[1][1]).toBeLessThan(20)
  expect(on[4]).toEqual([200, 0])
  // pulled at its end, the end goes along
  expect(bend(grab(LINE, false, { x: 0, y: 0 }, 6)!, false, { x: -10, y: 5 })[0]).toEqual([-10, 5])
})
