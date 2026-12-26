import { describe, expect, it } from 'vitest'
import { rightSpots } from '../../server/spots.ts'
import { boxFrom, codeFor, floorIn, isArea, opens, pulled, sidesAt } from '../../src/finish/Areas.tsx'

describe('an area with a name', () => {
  it('is a box, whichever corner somebody started at', () => expect(boxFrom({ x: 50.4, y: 9 }, { x: 10, y: 30.6 })).toEqual([10, 9, 50, 31]))
  it('one side moves alone, a corner moves two of them, and the middle takes all of it along', () => {
    const box: [number, number, number, number] = [10, 10, 50, 40]
    expect(sidesAt(box, { x: 11, y: 25 }, 6)).toEqual({ l: true, r: false, t: false, b: false })
    expect(pulled(box, sidesAt(box, { x: 11, y: 25 }, 6)!, -5, 9)).toEqual([5, 10, 50, 40])
    expect(pulled(box, sidesAt(box, { x: 49, y: 41 }, 6)!, 5, 9)).toEqual([10, 10, 55, 49])
    expect(pulled(box, sidesAt(box, { x: 30, y: 25 }, 6)!, 5, 9)).toEqual([15, 19, 55, 49])
    expect(sidesAt(box, { x: 90, y: 25 }, 6)).toBe(null)
    // pulled over its other side it turns round and is still a box
    expect(pulled(box, { l: true }, 60, 0)).toEqual([50, 10, 70, 40])
    // a small one can still be moved
    expect(sidesAt([0, 0, 8, 8], { x: 4, y: 4 }, 30)).toEqual({ l: false, r: false, t: false, b: false })
  })
  it('knows if Thor gets into it, and where', () => {
    const gets = (x: number, y: number) => x > 40 && y > 20
    expect(opens([10, 10, 50, 40], gets)).toBe(true)
    expect(floorIn([10, 10, 50, 40], gets)).toEqual({ x: 41, y: 25 })
    expect(opens([0, 0, 30, 30], gets)).toBe(false)
    expect(floorIn([0, 0, 30, 30], gets)).toBe(null)
  })
  it('the server takes it, and the code waits for its name', () => {
    const q = { name: 'the_gate', kind: 'region' as const, x: 30, y: 25, rect: [10, 10, 50, 40] as [number, number, number, number], label: 'the gate' }
    expect(rightSpots([q])).toEqual([q])
    expect(isArea(q)).toBe(true)
    // the old islands have regions that are only a name, and those stay spots
    expect(isArea({ ...q, rect: undefined })).toBe(false)
    expect(codeFor('the_gate')[0]).toBe('yield wait_for("the_gate")')
  })
})
