import { expect, it } from 'vitest'
import { Drawing } from '../src/blocks/drawing.ts'
import { hintsFor } from '../src/blocks/hints/hints.ts'
import type { Block } from '../src/blocks/plan.ts'
import { Walk } from '../src/blocks/walk/walk.ts'

const hints = (...blocks: Block[]) => {
  const d = new Drawing()
  d.draw({ id: 'a', name: 'a', blocks })
  return hintsFor(d, new Walk(d))
}
const land = (r: number): Block => ({ kind: 'land', h: 2, shape: Array.from({ length: 24 }, (_, i) => [r * Math.cos((i / 24) * 6.283), r * Math.sin((i / 24) * 6.283)]) })

it('an island that no painting can hold has to get smaller', () => {
  expect(hints(land(20)).map((h) => h.id)).not.toContain('big')
  expect(hints(land(34)).find((h) => h.id === 'big')).toMatchObject({ must: true })
})

it('a name with an article sounds right in a hint', () => {
  const pot: Block = { kind: 'model', name: 'a giant pot', at: [30, 0], parts: [{ box: [-1, -1, 0, 1, 1, 2] }] }
  expect(hints(land(10), pot).map((h) => h.text)).toContain('The giant pot stands in the water.')
})
