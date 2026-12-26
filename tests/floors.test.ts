import { describe, expect, it } from 'vitest'
import type { Pt } from '../src/blocks/draw/lines.ts'
import { atX, atY } from '../src/blocks/draw/space.ts'
import { Drawing } from '../src/blocks/drawing.ts'
import type { Block } from '../src/blocks/plan.ts'
import { Walk } from '../src/blocks/walk/walk.ts'

const DOCK: Block = { kind: 'dock', from: [0, 17], to: [0, 24] }, LANDING: Block = { kind: 'quay', name: 'landing', round: [0, 13, 5], h: 1.2 }
const walk = (...blocks: Block[]) => new Walk(new Drawing().draw({ id: 'f', name: 'f', blocks: [LANDING, DOCK, ...blocks] }))
const open = (w: Walk, [x, y]: Pt, h: number) => w.reaches(Math.round(atX(x, y)), Math.round(atY(x, y, h)))

describe('two floors that touch', () => {
  it('are one floor for Thor when they have the same height, whatever their edge looks like', () => {
    for (const kind of ['plaza', 'quay', 'land'] as const) for (const rim of [0.4, 0.9]) expect(open(walk({ kind, name: 'big', round: [0, 0, 10], h: 1.2, rim }), [0, 0], 1.2), `${kind} ${rim}`).toBe(true)
  })

  it('are still one floor when one is a tiny bit higher', () => {
    for (const h of [1, 1.4]) expect(open(walk({ kind: 'quay', name: 'big', round: [0, 0, 10], h }), [0, 0], h), `${h}`).toBe(true)
  })

  it('need stairs when one is higher', () => {
    for (const h of [2.2, 4]) expect(open(walk({ kind: 'quay', name: 'big', round: [0, 0, 10], h }), [0, 0], h), `${h}`).toBe(false)
  })

  it('stay apart when a low wall is between them', () => {
    const wall: Block = { kind: 'plaza', name: 'wall', box: [-12, 6, 12, 7], h: 2.4, walk: false }
    expect(open(walk({ kind: 'plaza', name: 'big', box: [-12, -10, 12, 9], h: 1.2 }), [0, 0], 1.2)).toBe(true)
    expect(open(walk({ kind: 'plaza', name: 'big', box: [-12, -10, 12, 9], h: 1.2 }, wall), [0, 0], 1.2)).toBe(false)
  })
})

describe('the four heights of the game', () => {
  const many = (w: Walk) => w.problems.some((p) => p.text.includes('too many heights'))

  it('are enough for a bridge that leads over a lower floor', () => {
    const w = walk({ kind: 'quay', name: 'shore', box: [-14, -12, 14, 10], h: 1.2 }, { kind: 'plaza', name: 'left', box: [-14, -10, -6, 4], h: 4 }, { kind: 'plaza', name: 'right', box: [6, -10, 14, 4], h: 4 },
      { kind: 'bridge', name: 'bridge', from: [-6, -3], to: [6, -3], wide: 2.6 }, { kind: 'stairs', name: 'steps', from: [-10, 4], to: [-10, 7.6], wide: 3 })
    expect(open(w, [10, -3], 4)).toBe(true)
    expect(many(w)).toBe(false)
  })
})

describe('a board', () => {
  it('that looks over the edge has no floor in front of it', () => {
    const board = (at: Pt): Block => ({ kind: 'board', at, faces: 'y' }), says = (at: Pt) => walk({ kind: 'plaza', name: 'big', box: [-10, -10, 10, 9], h: 1.2 }, board(at)).goals.find((g) => g.name === 'board')!
    expect(says([-7, 2]).ok).toBe(true)
    expect(says([-7, 7.4]).why).toBe('There is no floor in front of it, so move it further in.')
  })
})

describe('a click', () => {
  it('takes him up steep stairs, whichever way they go', () => {
    for (const [from, to] of [[[3, 3], [7.5, 7.5]], [[4, 0], [10, 0]], [[0, 4], [0, 10]]] as [Pt, Pt][]) {
      const w = walk({ kind: 'quay', name: 'low', round: [0, 0, 13], h: 1.2 }, { kind: 'quay', name: 'high', round: [0, 0, 5.4], h: 8 }, { kind: 'stairs', name: 'steps', from, to, wide: 4 })
      const up: Pt = [atX(0, 0), atY(0, 0, 8)], end = w.way(w.start!, up).at(-1)!
      expect(Math.hypot(end[0] - up[0], end[1] - up[1]), `to ${to}`).toBeLessThan(6)
      // the search looks at every third pixel, and it takes 10 for a wall
      const f = w.floors, [mx, my] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], i = f.at(atX(mx, my), atY(mx, my, 4.6))
      for (let k = -9; k < 9; k++) expect(Math.abs(f.high[i + k * f.w] - f.high[i + (k + 3) * f.w]), `to ${to}`).toBeLessThanOrEqual(10)
    }
  })
})
