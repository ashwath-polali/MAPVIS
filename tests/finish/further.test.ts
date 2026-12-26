import { describe, expect, it } from 'vitest'
import { hostThere, painted } from '../../server/gray.ts'
import { further } from '../../src/finish/further.ts'
import { whoStands } from '../../src/finish/standin.ts'
import CAST from '../../src/finish/cast.json'

describe('when the island lies somewhere else on its paper', () => {
  const f = further(10, -4)
  it('everything somebody put there by hand goes along', () => {
    expect(f.fix({ walk: [{ box: [1, 2, 3, 4] }, { poly: [[0, 0], [5, 5]] }], block: [{ oval: [7, 8, 30, 20] }], stairs: { a: [[1, 1], [2, 2]] }, other: 'stays' } as any)).toEqual({ walk: [{ box: [11, -2, 13, 0] }, { poly: [[10, -4], [15, 1]] }], block: [{ oval: [17, 4, 30, 20] }], stairs: { a: [[11, -3], [12, -2]] }, other: 'stays' })
    expect(f.life([{ name: 'a', kind: 'flame', x: 3, y: 9, far: 30 }, { name: 'b', kind: 'water', outline: [[1, 1]], flow: [[2, 2]] }])).toEqual([{ name: 'a', kind: 'flame', x: 13, y: 5, far: 30 }, { name: 'b', kind: 'water', outline: [[11, -3]], flow: [[12, -2]] }])
    expect(f.patches([['sand', 5, 5, 9, 9]] as any)).toEqual([['sand', 15, 1, 19, 5]])
    expect(f.spots([{ name: 's', kind: 'region', x: 5, y: 6, rect: [1, 1, 4, 4], stand: [9, 9], label: 'The gate' }])).toEqual([{ name: 's', kind: 'region', x: 15, y: 2, rect: [11, -3, 14, 0], stand: [19, 5], label: 'The gate' }])
  })
  it('and there and back again is where it was', () => {
    const spots = [{ name: 's', kind: 'trigger' as const, x: 5, y: 6, poly: [[1, 2], [3, 4], [5, 6]] as [number, number][] }]
    expect(further(-10, 4).spots(f.spots(spots))).toEqual(spots)
  })
})

describe('somebody stands there until the host has a picture', () => {
  it('the same one every time, and what the idea says decides if it is a boy or a girl', () => {
    for (const id of ['a', 'chess-club', 'b7', '12345']) {
      expect(whoStands(id)).toBe(whoStands(id))
      expect(CAST.students).toContain(whoStands(id))
      expect(whoStands(id, 'A tall woman with gray hair')).toMatch(/^girl/)
      expect(whoStands(id, 'his green vest and a cap')).not.toMatch(/^girl/)
    }
  })
  it('and he is not the painted host', () => {
    expect(hostThere({ 'map/assets/host/south-0.png': 1, 'tool/standin.json': 1 })).toBe(false)
    expect(hostThere({ 'map/assets/host/south-0.png': 1 })).toBe(true)
    expect(hostThere({ 'drafts/host/south.png': 1, 'tool/standin.json': 1 })).toBe(true)
    expect(painted({ 'map/scene.png': 1, 'tool/gray.json': 1 })).toBe(false)
  })
})
