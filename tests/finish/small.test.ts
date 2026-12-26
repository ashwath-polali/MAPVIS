import { describe, expect, it } from 'vitest'
import { further } from '../../src/finish/further.ts'
import { quick, without, wordFor, type Place } from '../../src/finish/life.ts'
import { small, SMALL, type On } from '../../src/finish/small.ts'

// sea on the left, a yard in front, and a house in the middle that he walks behind
const house = (x: number, y: number) => x >= 60 && x < 100 && y >= 30 && y < 70
const on: On = {
  w: 200, h: 150, solid: (x) => x >= 20, floor: (x, y) => (x >= 20 && y >= 60 && !house(x, y) ? 1 : 0), row: (x, y) => (house(x, y) ? 75 : 0),
  trees: [[150, 20, 170, 50], [30, 70, 44, 90]],
}
const put = (way: Parameters<typeof small>[0], a: [number, number], b = a) => ({ name: `${way} 1`, ...small(way, a, b, on)! }) as Place
const full = {
  sum: 1, middle: [100, 75], sheet: { w: 9, h: 9, still: 1 }, cells: [], still: [], flows: [], lights: [], stars: [0, 1, 2],
  sways: [{ at: [160, 30], parts: [], way: [0], time: 1, sheds: { from: [[160, 30]], cells: [7, 8] } }],
  vents: [{ at: [1, 1], kind: 'steam', every: 1 }], loose: [{ from: [[1, 1]], cells: [3] }, { from: [[5, 5]], cells: [4] }], homes: { gulls: [[1, 1], [2, 2], [3, 3]], cats: [[4, 4], [5, 5]], flowers: [[9, 9]] }, snow: [0, 0, 9, 9],
} as unknown as Parameters<typeof without>[0]

describe('an animal where somebody clicks', () => {
  it('sits on the roof in front of it, and on the ground like everybody else', () => {
    expect(put('cat', [80, 40])).toEqual({ name: 'cat 1', kind: 'cat', x: 80, y: 40, foot: [80, 75] })
    expect(put('cat', [130, 100])).toEqual({ name: 'cat 1', kind: 'cat', x: 130, y: 100 })
  })
  it('a pull is the way a cat walks there and back', () => expect(put('cat', [130, 100], [160, 104]).to).toEqual([160, 104]))
  it('a bird gets a second spot on the same roof, because the game wants two for each', () => {
    const { foot, next } = put('bird', [70, 30])
    expect(foot).toEqual([70, 75])
    expect(next![0]).not.toBe(70)
    // still up on the edge of the roof, and not somewhere on its side
    expect(house(next![0], next![1] + 1) && !house(next![0], next![1] - 4)).toBe(true)
  })
  it('pigeons sit on the ground, and none of them in the sea or behind the house', () => {
    const { spots } = put('pigeons', [30, 110])
    expect(spots!.length).toBeGreaterThan(2)
    expect(spots!.every(([x, y]) => on.floor(x, y) && on.row(x, y) <= y)).toBe(true)
    expect(small('pigeons', [80, 40], [80, 40], on)).toBeNull()
  })
})

describe('leaves, snow and sparks', () => {
  it('leaves have the colors of the tree under them, or of the closest one', () => {
    expect(put('leaves', [145, 25], [175, 60]).of).toEqual([150, 20, 170, 50])
    expect(put('leaves', [50, 100], [90, 130])).toMatchObject({ of: [30, 70, 44, 90], over: [[50, 100], [90, 100], [90, 130], [50, 130]] })
    expect(small('leaves', [0, 0], [15, 40], on)).toBeNull()
  })
  it('a click lets it snow everywhere, and a pull over a part of it', () => {
    expect(put('snow', [80, 80]).box).toEqual([0, 0, 200, 150])
    expect(put('snow', [120, 90], [40, 10]).box).toEqual([40, 10, 120, 90])
  })
})

describe('what the page shows until python is done', () => {
  const now = (p: Place) => quick(p, full) as unknown as Record<string, any>
  it('is only the new one, in the words of the game', () => {
    expect(now(put('cat', [80, 40], [95, 40])).homes).toEqual({ cats: [[80, 40, 0, 95, 40, 75]] })
    expect(now(put('bird', [70, 30])).homes.gulls).toEqual([[70, 30, 75], [70, 30, 75]])
    expect(now(put('pigeons', [130, 110])).homes.pigeons[0].length).toBe(5)
    expect(now(put('sparks', [130, 110])).vents).toEqual([{ at: [130, 110], kind: 'embers', every: 0.9 }])
    expect(now(put('snow', [1, 1])).snow).toEqual([0, 0, 200, 150])
    // the steam and the leaves that were there already aren't there twice
    for (const w of SMALL) expect(now(put(w, [130, 110])).loose.length).toBe(w === 'leaves' ? 1 : 0)
  })
  it('leaves take the pictures of the closest tree, and wait for python when no tree has any', () => {
    const [l] = now(put('leaves', [140, 90], [180, 120])).loose
    expect(l.cells).toEqual([7, 8])
    expect(l.from.every(([x, y]: number[]) => x >= 140 && x <= 180 && y >= 90 && y <= 120)).toBe(true)
    expect(quick(put('leaves', [140, 90], [180, 120]), { ...full, sways: [], loose: [] })).toBeNull()
  })
  it('has a word for every one of them', () => expect(SMALL.map((w) => wordFor(put(w, [130, 110]).kind))).toEqual(['Sparks', 'Cat', 'Bird', 'Pigeons', 'Leaves', 'Snow']))
})

describe('when somebody takes one away', () => {
  const box: [number, number, number, number] = [0, 0, 1, 1]
  it('it is gone right away, and the others stay', () => {
    const names = [{ name: 'a', kind: 'perch', box, gulls: [0, 2] }, { name: 'b', kind: 'cat', box, cats: [1] }, { name: 'c', kind: 'snow', box, snow: [0] }, { name: 'd', kind: 'leaves', box, loose: [1] }]
    const left = without(full, names, new Set(['a', 'b', 'c', 'd'])) as unknown as Record<string, any>
    expect(left.homes).toEqual({ gulls: [[2, 2]], cats: [[4, 4]], flowers: [[9, 9]] })
    expect(left.snow).toBeUndefined()
    expect(left.loose).toEqual([{ from: [[1, 1]], cells: [3] }])
    expect(without(full, names, new Set(['nobody']))).toMatchObject({ snow: [0, 0, 9, 9], homes: full.homes, loose: full.loose })
  })
  it('and everything goes along when the island lies somewhere else on its paper', () => {
    const all = SMALL.map((w) => put(w, [130, 110], w === 'cat' || w === 'leaves' ? [160, 130] : [130, 110])), f = further(10, -4), there = f.life(all)
    expect(there[1]).toMatchObject({ x: 140, y: 106, to: [170, 126] })
    expect(there[3].spots![0]).toEqual([all[3].spots![0][0] + 10, all[3].spots![0][1] - 4])
    expect(there[4].over![0]).toEqual([140, 106])
    expect(there[5].box).toEqual([10, -4, 210, 146])
    expect(further(-10, 4).life(there)).toEqual(all)
  })
})
