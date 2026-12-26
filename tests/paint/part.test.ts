import { describe, expect, it } from 'vitest'
import type { Job } from '../../server/client.ts'
import { next, where, type Now } from '../../src/paint/where.ts'

/** what a browser has and node doesn't */
class Data { data: Uint8ClampedArray; width: number; height: number; constructor(a: Uint8ClampedArray | number, b: number, c?: number) { [this.data, this.width, this.height] = typeof a === 'number' ? [new Uint8ClampedArray(a * b * 4), a, b] : [a, b, c!] } }
;(globalThis as { ImageData?: unknown }).ImageData ??= Data
const { news } = await import('../../src/paint/part.ts'), { clickedIn, clickedOn } = await import('../../src/paint/close.ts'), { START } = await import('../../src/paint/stage.ts')

const flat = (w: number, h: number, c = 100) => { const p = new ImageData(w, h); for (let i = 0; i < w * h; i++) p.data.set([c, c, c, 255], i * 4); return p }

describe('only one thing gets painted again', () => {
  it('finds what is new and goes one pixel over it, and says when nothing is', () => {
    const was = flat(40, 30), now = flat(40, 30)
    expect(news(was, now)).toBeNull()
    for (const [x, y] of [[10, 12], [14, 15]]) now.data.set([1, 2, 3, 255], (y * 40 + x) * 4)
    const got = news(was, now)!
    expect(got.box).toEqual([9, 11, 7, 6])
    expect(got.mask.reduce((a, b) => a + b)).toBe(18)
    expect(news(was, flat(20, 30))).toBeNull()
  })
  it('sees a pixel that went away, and not the color under one that was never there', () => {
    const was = flat(9, 9), now = flat(9, 9)
    now.data[(4 * 9 + 4) * 4 + 3] = 0
    expect(news(was, now)!.box).toEqual([3, 3, 3, 3])
    const a = flat(9, 9), b = flat(9, 9)
    a.data.set([1, 1, 1, 0], 0); b.data.set([200, 9, 9, 0], 0)
    expect(news(a, b)).toBeNull()
  })

  it('a click finds the thing under it, or the ground', () => {
    const shapes = [{ kind: 'box' as const, x: -20, y: 40, w: 100, h: 60, color: '#000000', name: 'long shelf' }, { kind: 'box' as const, x: 300, y: 40, w: 50, h: 60, color: '#000000', name: 'windows' }]
    expect(clickedIn({ ...START, shapes }, 30, 50)).toEqual({ name: 'long shelf', ask: 'Is this long shelf right?', box: [0, 40, 80, 60] })
    expect(clickedIn({ ...START, shapes }, 310, 50).ask).toBe('Are these windows right?')
    expect(clickedIn({ ...START, shapes }, 680, 380)).toEqual({ name: '', ask: 'Is this right?', box: [616, 312, 72, 72] })
    expect(clickedIn(null, 0, 0)).toMatchObject({ name: '', box: [0, 0, 72, 72] })
    // two trees with the same name: only the one somebody clicked on
    const trees = Uint8Array.from('1100011110000000001100011'.split(''), Number), d = { pic: { width: 5, height: 5 }, names: [{ name: 'willow', kind: 'tree' }], at: (x: number, y: number) => (trees[y * 5 + x] ? 'willow' : null), mask: () => Uint8Array.from(trees) }
    expect(clickedOn(d as never, 0, 0)).toEqual({ name: 'willow', ask: 'Is this willow right?', box: [0, 0, 4, 2] })
    expect(clickedOn(d as never, 3, 3).box).toEqual([3, 3, 2, 2])
  })
})

describe('where one thing on a painting is', () => {
  const job = (id: string, state: Job['state'], more: Partial<Job> = {}): Job => ({ id, map: 'm', what: 'island', wish: '', by: 'coral', review: 'r', cost: 25, state, say: '', at: '', there: [1, 1], pictures: [], from: { 'plan.json': { sha: 'p', url: '' } }, ...more })
  const piece = { of: 'a', box: [1, 2, 3, 4] as [number, number, number, number] }
  const now = (jobs: Job[], more: Partial<Now> = {}): Now => ({ words: 'x', part: 'ISLAND', kinds: ['island'], plan: 'p', drawn: true, group: true, review: { id: 'r', answer: 'yes', tries: 1 } as Now['review'], jobs, notes: {}, wishes: false, ...more })
  it('goes on with the old painting when the new one never came', () => {
    const a = job('a', 'done')
    expect(where(now([a]))).toBe('here')
    expect(where(now([a, job('b', 'painting', { piece })]))).toBe('painting')
    for (const state of ['refused', 'lost'] as const) {
      expect(where(now([a, job('b', state, { piece })]))).toBe('here')
      expect(next(now([a, job('b', state, { piece })])).job!.id).toBe('a')
      expect(next(now([a, job('b', state, { piece })])).no!.id).toBe('b')
    }
    expect(where(now([a, job('b', 'lost')]))).toBe('lost')
  })
  it('takes nothing away from what the yes is good for', () => {
    expect(next(now([job('a', 'done')])).tries).toBe(0)
    expect(next(now([job('b', 'done', { piece }), job('c', 'done', { piece })])).tries).toBe(1)
  })
})
