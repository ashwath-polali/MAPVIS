import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { Hands } from '../src/blocks/hands.ts'
import { write } from '../src/blocks/file.ts'
import { blockOf, found, meant } from '../src/page/find.ts'
import type { Item } from '../src/page/find.ts'
import { fitted } from '../src/page/saying.ts'
import { TABS } from '../src/page/shelves.ts'

const isles = JSON.parse(readFileSync(new URL('../public/ours/things.json', import.meta.url), 'utf8')) as { id: string; name: string; things: Item[] }[]
const ours = isles.flatMap((o) => o.things.map((t) => ({ ...t, from: o.name }))), all = [...TABS.flatMap((t) => t.parts.flatMap((p) => p.items)), ...ours], names = (text: string) => found(text, all).map((i) => i.name)

it('finds things by their name, whatever else somebody writes', () => {
  expect(names('horn')[0]).toBe('horn')
  expect(names('a really big Horn!')[0]).toBe('horn')
  expect(names('trees').slice(0, 3)).toContain('Tree')
  expect(names('pot')).toContain('copper pot')
  expect(names('hou')).toContain('House')
})

it('finds everything from one island', () => expect(new Set(names('band'))).toContain('tuba'))
it('says nothing when there is nothing', () => {
  expect(names('zzzz')).toEqual([])
  expect(names('  ')).toEqual([])
  expect(names('giant')).not.toContain('House')
})

it('knows what somebody means', () => {
  expect(meant('a giant bone')).toEqual(['bone'])
  expect(meant('the glass')).toEqual(['glass'])
  expect(meant('big')).toEqual(['big'])
})

it('a block with words is as big as the words say, and the words go in the file', () => {
  const big = blockOf('giant bone'), small = blockOf('tiny bell'), side = (b: typeof big) => b.parts![0].size![0]
  expect(side(big)).toBeGreaterThan(side(blockOf('bone')))
  expect(side(small)).toBeLessThan(side(blockOf('bell')))
  expect(write({ id: 'a', name: 'a', blocks: [{ ...big, at: [0, 0] }] })).toContain('"name": "giant bone"')
})

it('the words fill the side of the block', () => {
  const long = (s: string) => s.length * 0.6
  expect(fitted('giant bone', 60, 60, long).lines).toEqual(['giant', 'bone'])
  expect(fitted('giant bone', 200, 30, long).lines).toEqual(['giant bone'])
  expect(fitted('a copper pot as big as a house', 90, 90, long).lines.join(' ')).toBe('a copper pot as big as a house')
})

it('things from our islands can be put on an island and taken away again', () => {
  const h = new Hands({ id: 'a', name: 'a', blocks: [{ kind: 'land', shape: [[-14, -8], [-3, -14], [10, -12], [14, 0], [9, 12], [-4, 13], [-13, 6]], h: 2 }] }), empty = write(h.plan)
  h.pencil = true
  for (const t of ours.filter((_, i) => i % 5 === 0)) {
    h.put(t.blocks, 524, 464)
    expect(h.plan.blocks.length, t.name).toBe(1 + t.blocks.length)
    expect(h.chosen.length).toBe(t.blocks.length)
    h.undo()
  }
  expect(write(h.plan)).toBe(empty)
})
