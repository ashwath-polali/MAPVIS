import { describe, expect, it } from 'vitest'
import { Drawing } from '../src/blocks/drawing.ts'
import { inked, tooBig } from '../src/blocks/picture.ts'
import type { Block } from '../src/blocks/plan.ts'
import { most, roomFor } from '../src/blocks/room.ts'

const rect = (w: number, h: number) => ({ x0: 100, y0: 100, x1: 100 + w, y1: 100 + h })

describe('the edge of the painting', () => {
  it('is lower over a wide island', () => {
    expect(most(672)).toBe(368)
    expect(most(500)).toBeGreaterThan(480)
    expect(most(100)).toBe(672)
  })
  it('comes when only a little is left, up or to the side', () => {
    expect(roomFor(rect(400, 300)).near).toBe(false)
    expect(roomFor(rect(582, 402)).near).toBe(true)
    expect(roomFor(rect(650, 100)).near).toBe(true)
  })
  it('stays away from the sides until something gets that high', () => {
    const low = roomFor(rect(560, 380)), high = roomFor(rect(560, 440)), over = roomFor(rect(560, 460))
    expect([low.over, high.over, over.over]).toEqual([false, false, true])
    expect(low.box.x0).toBe(76)
    expect(high.box.x0).toBeGreaterThan(low.box.x0)
    expect(high.box.y1 - high.box.y0).toBeGreaterThan(low.box.y1 - low.box.y0)
    // the island sticks out at the top, and the line is where the painting ends
    expect(over.box.x0).toBe(100)
    expect(over.box.y0).toBe(560 - most(560))
    expect(over.box.y0).toBeGreaterThan(100)
  })
  it('says the same as the tip about an island that is too big', () => {
    const of = (r: number, h: number): Block[] => [{ kind: 'land', round: [0, 0, r], h }, { kind: 'tower', at: [-4, -4], h: 12 } as Block]
    for (const [r, h] of [[12, 2], [20, 2], [25, 2], [26, 3], [26, 6], [27, 6], [28, 4], [30, 2]]) {
      const d = new Drawing().draw({ id: 'r', name: 'r', blocks: of(r, h) })
      expect([r, h, roomFor(inked(d)).over]).toEqual([r, h, tooBig(d) !== null])
    }
  })
})
