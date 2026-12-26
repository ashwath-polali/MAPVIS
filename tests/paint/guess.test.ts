// somebody who hasn't seen the island gets its big things alone and picks out of four words
import fs from 'node:fs'
import { expect, it } from 'vitest'
import type { Plan } from '../../src/blocks/plan.ts'
import { alone, strange, unseen, wordOf, words, wrongly, type Saw } from '../../src/paint/guess.ts'
import { sight } from '../../src/paint/look.ts'
import { drawn } from '../../src/paint/pics.ts'

class Data { data: Uint8ClampedArray; width: number; height: number; constructor(a: number | Uint8ClampedArray, b: number, c?: number) { if (typeof a === 'number') { this.data = new Uint8ClampedArray(a * b * 4); this.width = a; this.height = b } else { this.data = a; this.width = b; this.height = c! } } }
;(globalThis as { ImageData?: unknown }).ImageData ??= Data

it('says what a thing is the way somebody would say it', () => {
  expect(['A giant trout', 'fallen king 2', 'tape_machine', 'Old umbrella', 'Reeds', 'glass'].map(wordOf)).toEqual(['a trout', 'a king', 'a tape machine', 'an umbrella', 'reeds', 'a glass'])
})
it('gives four different words, the right one among them, and always the same ones', () => {
  for (const name of ['A trout', 'boat house', 'snake', 'tower', 'a']) for (const box of [[0, 0, 90, 20], [0, 0, 20, 90], [0, 0, 50, 50]] as [number, number, number, number][]) {
    const four = words(name, box)
    expect(new Set(four).size).toBe(4)
    expect(four).toContain(wordOf(name))
    expect(words(name, box)).toEqual(four)
  }
  expect(words('boat house', [0, 0, 90, 20])).not.toContain('a boat')
  // an animal stands between animals
  expect(words('A trout', [0, 0, 60, 50]).filter((w) => /whale|snake|crocodile|bird|dragon|lizard|seal|turtle|dog|horse/.test(w)).length).toBe(3)
})
it('asks about the big things of a real island once, and again when one of them got changed', { timeout: 120000 }, () => {
  for (const f of fs.readdirSync('tests/paint/students')) {
    const { plan, idea } = JSON.parse(fs.readFileSync(`tests/paint/students/${f}`, 'utf8')) as { plan: Plan; idea: object }, pic = drawn(plan), all = strange(sight(plan, pic, idea))
    expect(all.length).toBeGreaterThan(0)
    expect(all.length).toBeLessThan(4)
    const s = all[0], seen: Record<string, Saw> = Object.fromEntries(all.map((x) => [x.name, { saw: wordOf(x.name), px: x.px }])), p = alone(pic, s)
    expect([unseen(all).length, unseen(all, seen).length, wrongly(all, seen).length]).toEqual([all.length, 0, 0])
    expect(wrongly(all, { ...seen, [s.name]: { saw: 'a snake', px: s.px } })).toEqual([s])
    expect(unseen(all, { ...seen, [s.name]: { saw: wordOf(s.name), px: s.px * 2 } })).toEqual([s])
    // only its own pixels, so what's around it doesn't tell anything
    let n = 0
    for (let i = 3; i < p.data.length; i += 4) if (p.data[i]) n++
    expect(n).toBeGreaterThan(100)
    expect(n).toBeLessThanOrEqual(s.px)
  }
})

it('says what a thing is and not what it has on it', () => {
  expect(words('old yellow school bus with a garden on its roof', [0, 0, 90, 40])).toContain('a school bus')
})
