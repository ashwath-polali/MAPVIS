import { readFileSync, readdirSync } from 'node:fs'
import { expect, it } from 'vitest'
import { write } from '../src/blocks/file.ts'
import { Hands } from '../src/blocks/hands.ts'
import type { Block, Plan } from '../src/blocks/plan.ts'
import { turned } from '../src/blocks/turn.ts'

/** the same up to a hundredth of a step */
const plain = (v: unknown) => JSON.parse(JSON.stringify(v, (_, n) => (typeof n === 'number' ? Math.round(n * 100) / 100 + 0 : n)))
const ours = new URL('../public/ours/', import.meta.url), isles = readdirSync(ours).filter((f) => f.endsWith('.json') && f !== 'things.json')

it('turns every kind of part along with its thing', () => {
  const b: Block = { kind: 'model', at: [0, 0], parts: [{ box: [1, 0, 0, 3, 1, 2] }, { cylinder: [2, 1, 0, 4, 1, 1] }, { beam: [[0, 0, 0], [4, 1, 2]] }, { shape: 'box', at: [2, 0, 0], size: [4, 1, 1] }] }, [box, tube, beam, shape] = turned(b).parts!
  expect(box.box).toEqual([-1, 1, 0, 0, 3, 2])
  expect(tube.cylinder).toEqual([-1, 2, 0, 4, 1, 1])
  expect(beam.beam).toEqual([[0, 0, 0], [-1, 4, 2]])
  expect([shape.at, shape.turn]).toEqual([[0, 2, 0], 90])
})

it('the things of our islands are the same again after four turns', () => {
  for (const f of isles.slice(0, 3)) {
    const plan = JSON.parse(readFileSync(new URL(f, ours), 'utf8')) as Plan, all = (p: Plan) => p.blocks.map((b) => turned(b, [0, 0]))
    let p = plan
    for (let i = 0; i < 4; i++) p = { ...p, blocks: all(p) }
    expect(plain(p.blocks.filter((b) => b.parts))).toEqual(plain(plan.blocks.filter((b) => b.parts)))
  }
})

it('undo brings back the side the island had', () => {
  const plan: Plan = { id: 'a', name: 'a', blocks: [{ kind: 'land', box: [-6, -4, 6, 4], h: 2 }, { kind: 'crate', at: [3, 1] }], spots: { host: [2, 1] } }, h = new Hands(plan)
  h.turnAll()
  expect(h.plan.spots!.host).toEqual([-1, 2])
  expect(h.plan.blocks.find((b) => b.kind === 'crate')!.at).toEqual([-1, 3])
  h.undo()
  expect(write(h.plan)).toBe(write(plan))
})
