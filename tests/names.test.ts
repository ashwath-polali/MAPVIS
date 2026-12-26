import { describe, expect, it } from 'vitest'
import { Drawing } from '../src/blocks/drawing.ts'
import { atX, atY } from '../src/blocks/draw/space.ts'
import { hintsFor } from '../src/blocks/hints/hints.ts'
import { bareName, doing, them } from '../src/blocks/names.ts'
import { roomUp, tooBig } from '../src/blocks/picture.ts'
import type { Block } from '../src/blocks/plan.ts'
import { Walk } from '../src/blocks/walk/walk.ts'

const land: Block = { kind: 'land', round: [0, 0, 14], h: 2 }, dock: Block = { kind: 'dock', from: [0, 13.6], to: [0, 20] }
const drawn = (...blocks: Block[]) => new Drawing().draw({ id: 'n', name: 'n', blocks: [land, dock, ...blocks] })
const tips = (...blocks: Block[]) => { const d = drawn(...blocks); return hintsFor(d, new Walk(d)).map((t) => t.text) }

describe('a name in a sentence', () => {
  it('has no number, and its verb fits', () => {
    expect(doing('flowers 4', 'stands', 'stand')).toBe('The flowers stand')
    expect(doing('board', 'stands', 'stand')).toBe('The board stands')
    expect(doing('The old bell 2', 'is', 'are')).toBe('The old bell is')
    expect(bareName('a giant bone')).toBe('giant bone')
    expect(them('stairs')).toBe('them')
    expect(them('glass')).toBe('it')
  })
  it('is right in the tips too', () => {
    const grown = (x: number): Block => ({ kind: 'flowers', at: [x, -2] })
    expect(tips(grown(0), grown(4), grown(30))).toContain('The flowers stand in the water.')
  })
})

describe('a fence next to the edge', () => {
  const fence: Block = { kind: 'fence', along: [[-8, 10], [-4, 12]] }
  it('has nothing to walk on behind it', () => {
    const d = drawn(fence), w = new Walk(d), at = (x: number, y: number) => w.reaches(atX(x, y), atY(x, y, 2))
    expect(at(-5, 9)).toBe(true)
    // the edge is a step and a half away there
    expect(at(-6.4, 11.7)).toBe(false)
    expect(at(-5.4, 12.2)).toBe(false)
  })
  it('that stands further in has floor on both sides', () => {
    const d = drawn({ kind: 'fence', along: [[-5, 5], [5, 5]] }), w = new Walk(d), at = (x: number, y: number) => w.reaches(atX(x, y), atY(x, y, 2))
    expect(at(0, 3)).toBe(true)
    expect(at(0, 8)).toBe(true)
  })
})

describe('the tip about a cliff', () => {
  it('comes when there is room for one', () => {
    expect(roomUp(drawn())).toBeGreaterThan(100)
    expect(tips().some((t) => t.includes('Nothing tall'))).toBe(true)
  })
  it('stays away when the painting is full already', () => {
    const wide: Block = { ...land, round: [0, 0, 26], h: 6 }, d = new Drawing().draw({ id: 'n', name: 'n', blocks: [wide] })
    expect(tooBig(d)).toBe(null)
    expect(roomUp(d)).toBeLessThan(30)
    expect(hintsFor(d, new Walk(d)).some((t) => t.id === 'flat')).toBe(false)
  })
})
