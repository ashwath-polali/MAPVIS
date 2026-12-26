import { expect, test } from 'vitest'
import { only } from '../../src/finish/game/python.ts'

test('a wall and a box chosen together show both, and say where each of them goes', () => {
  const kept = { v: 2, floor: null, walls: [{ id: 'w1', x: 90, y: 183, w: 90, h: 30 }], things: [{ id: 'a', name: 'hoop', kind: 'box', x: 520, y: 200, w: 80, h: 80, color: '#2f918b' }] }
  const { rows } = only(kept as never, { wall: '#e4d4ad', ground: '#d6a05c', line: 126, shapes: [] } as never, {}, true, ['w1', 'a'])
  expect(rows.map((r) => r.text)).toEqual(['# at the top of your game', 'walls = [(90, 183, 90, 30)]', '', '# in start', 'self.hoop = Box(520, 200, 80, 80, "#2f918b")'])
})
