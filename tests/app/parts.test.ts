import { expect, it } from 'vitest'
import type { FileInfo, Spot } from '../../server/client.ts'
import { fits, spotsOf, was } from '../../src/app/parts.ts'

const spot = (name: string, x: number): Spot => ({ name, kind: 'point', x, y: 4 })
const island = (files: Record<string, string>, spots: Spot[] = []) => was({ files: Object.fromEntries(Object.entries(files).map(([n, sha]) => [n, { sha, bytes: 1, url: '' } as FileInfo])), spots })
const before = island({ 'idea.json': 'a', 'plan.json': 'b', 'paint.txt': 'c', 'map/scene.png': 'd', 'map/levels.png': 'e', 'small.webp': 'f' }, [spot('fire', 1)])

it('asks nobody when one draws and the other writes the idea', () => {
  const now = island({ 'idea.json': 'NEW', 'plan.json': 'b', 'paint.txt': 'c', 'map/scene.png': 'd', 'map/levels.png': 'e', 'small.webp': 'NEW' }, [spot('fire', 1)])
  expect(fits(['plan.json', 'small.webp'], before, now)).toBe(true)
  expect(fits(['idea.json'], before, now)).toBe(false)
})

it('asks when both changed something that got made out of the painting', () => {
  const now = island({ 'idea.json': 'a', 'plan.json': 'b', 'paint.txt': 'c', 'map/scene.png': 'NEW', 'map/levels.png': 'e', 'small.webp': 'f' }, [spot('fire', 1)])
  expect(fits(['map/levels.png'], before, now)).toBe(false)
  expect(fits([], before, now)).toBe(true)
  expect(fits(['paint.txt'], before, now)).toBe(true)
  expect(fits(['tool/stage.json'], before, now)).toBe(true)
})

it('sees a file that is new or gone', () => {
  const same = { 'idea.json': 'a', 'plan.json': 'b', 'paint.txt': 'c', 'map/scene.png': 'd', 'map/levels.png': 'e', 'small.webp': 'f' }
  expect(fits(['map/life.json'], before, island({ ...same, 'map/life.json': 'NEW' }, [spot('fire', 1)]))).toBe(false)
  expect(fits(['paint.txt'], before, island({ ...same, 'drafts/island.png': 'NEW' }, [spot('fire', 1)]))).toBe(false)
  expect(fits(['map/levels.png'], before, island({ 'idea.json': 'a' }, []))).toBe(false)
})

it('knows the same spots with their words in another order, and gives them back', () => {
  const same = island({}, [spot('fire', 1)])
  expect(island({}, [{ y: 4.2, x: 1, kind: 'point', name: 'fire', label: undefined, to: '' }]).spots).toBe(same.spots)
  expect(island({}, [spot('fire', 2)]).spots).not.toBe(same.spots)
  expect(spotsOf(same)).toEqual([spot('fire', 1)])
})
