import { describe, expect, it } from 'vitest'
import { edgeOf } from '../src/blocks/edge.ts'
import { read, write } from '../src/blocks/file.ts'
import { treeOf } from '../src/blocks/groups.ts'
import { Hands } from '../src/blocks/hands.ts'
import type { Block, Plan } from '../src/blocks/plan.ts'
import { usedOf } from '../src/blocks/room.ts'
import { sum } from '../src/ui/pro.tsx'

const box = (name: string, at: [number, number], size: [number, number, number] = [2, 2, 2], more: Partial<Block> = {}): Block => ({ kind: 'model', name, at, parts: [{ shape: 'box', at: [0, 0, 0], size, color: 'red' }], ...more })
const table = (...blocks: Block[]) => { const h = new Hands({ id: 'a', name: 'a', blocks: [{ kind: 'land', name: 'land', h: 2, box: [-12, -12, 12, 12] }, ...blocks] } as Plan); h.pencil = true; return h }

describe('groups', () => {
  it('several pieces are one thing with a name, and one step back takes that away', () => {
    const h = table(box('body', [0, 0]), box('arm', [3, 0]), box('tree', [-6, 0]))
    h.choose([1, 2]); h.toGroup('robot')
    expect(treeOf(h.plan).map((n) => n.name)).toEqual(['land', 'robot', 'tree'])
    expect(h.unit(2)).toEqual([1, 2])
    expect(read(write(h.plan)).groups).toEqual({ g1: { name: 'robot' } })
    h.undo()
    expect(h.plan.groups).toBe(undefined)
  })
  it('a double click goes in, and a copy is a robot of its own', () => {
    const h = table(box('body', [0, 0]), box('arm', [3, 0]))
    h.choose([1, 2]); h.toGroup('robot')
    expect(h.enter(2)).toBe(true); expect(h.chosen).toEqual([2]); h.leave(); expect(h.chosen).toEqual([1, 2])
    h.copy(); h.paste()
    expect(treeOf(h.plan).map((n) => n.name)).toEqual(['land', 'robot', 'robot 2'])
    h.remove()
    expect(Object.keys(h.plan.groups!)).toEqual(['g1'])
  })
  it('groups go into groups and come out again', () => {
    const h = table(box('a', [0, 0]), box('b', [3, 0]), box('c', [6, 0]))
    h.choose([1, 2]); h.toGroup('pair'); h.choose([1, 2, 3]); h.toGroup('all')
    const [, all] = treeOf(h.plan)
    expect([all.name, all.inside.map((n) => n.name)]).toEqual(['all', ['pair', 'c']])
    h.choose(h.unit(1)); h.ungroup()
    expect(treeOf(h.plan).map((n) => n.name)).toEqual(['land', 'pair', 'c'])
    h.putInto([3], [], 'g1')
    expect(treeOf(h.plan)[1].blocks.length).toBe(3)
  })
})

describe('exact numbers', () => {
  it('one is as tall as Thor, and a whole pull is one step', () => {
    const h = table(box('box', [2, 4], [2, 4, 6]))
    h.choose([1])
    expect(h.numbers()).toMatchObject({ x: 1, y: 2, up: 1, wide: 1, deep: 2, high: 3, turn: 0 })
    for (const v of [3.5, 4, 4.5]) h.setNumber('high', v, true)
    h.setNumber('high', 5)
    expect(h.plan.blocks[1].parts![0].size).toEqual([2, 4, 10])
    h.undo()
    expect(h.numbers()!.high).toBe(3)
  })
  it('a group grows as one, turns round its middle and moves by a number', () => {
    const h = table(box('a', [0, 0]), box('b', [4, 0]))
    h.choose([1, 2]); h.toGroup('two')
    h.setNumber('wide', h.numbers()!.wide! * 2)
    expect(h.plan.blocks.slice(1).map((b) => b.at)).toEqual([[-2, 0], [6, 0]])
    h.setNumber('turn', 90)
    expect(h.plan.blocks.slice(1).map((b) => b.at)).toEqual([[2, -4], [2, 4]])
    h.setNumber('x', 3)
    expect(h.plan.blocks[1].at).toEqual([6, -4])
  })
  it('left and right change places, and in a row everything has the same y', () => {
    const h = table(box('arm', [4, 1], [2, 1, 1], { group: 'g1' }), box('body', [0, 0], [2, 2, 2], { group: 'g1' }))
    h.plan.groups = { g1: { name: 'robot' } }
    h.enter(1); h.choose([1], 'g1'); h.flip(true)
    expect(h.plan.blocks.filter((b) => b.group === 'g1').length).toBe(3)
    expect(h.plan.blocks[h.chosen[0]].at).toEqual([1, 4])
    const r = table(box('a', [0, 0]), box('b', [4, 2]), box('c', [6, 4]))
    r.choose([1, 2, 3]); r.lineUp('x'); r.spaceOut()
    expect(r.plan.blocks.slice(1).map((b) => b.at)).toEqual([[0, 2], [3, 2], [6, 2]])
  })
  it('what is held stays, and what is hidden has no pixels', () => {
    const h = table(box('a', [0, 0]))
    const seen = () => h.drawing.sheet.who.includes(h.drawing.blocks[1].who)
    expect(seen()).toBe(true)
    h.flag([1], 'locked', true); h.choose([1]); h.remove(); h.nudge(1, 0)
    expect(h.plan.blocks[1].at).toEqual([0, 0])
    h.flag([1], 'locked', false); h.flag([1], 'hidden', true)
    expect(seen()).toBe(false)
    expect(h.drawing.problems).toEqual([])
  })
})

it('somebody can type sums, and the bar knows how much of a painting is used', () => {
  expect([sum('4'), sum('4+2'), sum(' 9 / 2'), sum('2*-3'), sum('a')]).toEqual([4, 6, 4.5, -6, null])
  expect(usedOf({ x0: 0, y0: 0, x1: 672, y1: 368 }).part).toBeCloseTo(1, 2)
  expect(usedOf({ x0: 0, y0: 0, x1: 300, y1: 200 }).part).toBeLessThan(0.5)
})

it('the line round something has every pixel once, and none of them is on it', () => {
  const h = table(box('a', [0, 0]), box('b', [1, 1], [2, 2, 5])), all = edgeOf(h.drawing, [1, 2]), { who, part } = h.drawing.sheet, mine = [1, 2].map((i) => h.drawing.blocks[i].who)
  expect(all.length).toBeGreaterThan(80)
  expect(new Set(all).size).toBe(all.length)
  expect(all.some((p) => part[p] > 0 && mine.includes(who[p]))).toBe(false)
})
