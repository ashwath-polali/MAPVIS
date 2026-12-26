import { expect, it } from 'vitest'
import { flippedHeld, framed, laid, piece, taken, turnedHeld } from '../src/page/held.ts'

// an L on a paper of 8 by 6, and a dot away from it
const paper = (() => { const c = new Uint8Array(48); for (const i of [9, 17, 25, 26, 27]) c[i] = 1; c[14] = 2; return c })() as never as Parameters<typeof piece>[0]
const look = (c: ArrayLike<number>) => Array.from({ length: 6 }, (_, y) => Array.from(c).slice(y * 8, y * 8 + 8).join('')).join('\n')

it('takes up what hangs together, and lays it down somewhere else', () => {
  const p = taken(paper, 8, piece(paper, 8, 6, 1, 1))!
  expect(p).toMatchObject({ x: 1, y: 1, w: 3, h: 3 })
  expect(look(laid({ ...p, x: 4, y: 2 }, 8, 6))).toBe('00000000\n00000020\n00001000\n00001000\n00001110\n00000000')
  expect(look(laid(p, 8, 6))).toBe(look(paper))
})
it('takes everything in a frame, mirrors it and turns it', () => {
  const p = taken(paper, 8, framed(paper, 8, 6, [0, 0], [7, 5]))!
  expect(p).toMatchObject({ w: 6, h: 3 })
  const l = taken(paper, 8, piece(paper, 8, 6, 1, 1))!
  expect(look(laid(flippedHeld(l), 8, 6))).toBe('00000000\n00010020\n00010000\n01110000\n00000000\n00000000')
  expect(look(laid(turnedHeld(l), 8, 6))).toBe('00000000\n01110020\n01000000\n01000000\n00000000\n00000000')
  expect(turnedHeld(turnedHeld(turnedHeld(turnedHeld(l)))).v).toEqual(l.v)
  expect(piece(paper, 8, 6, 0, 0)).toEqual([])
})
