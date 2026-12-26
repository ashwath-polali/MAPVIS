import { describe, expect, it } from 'vitest'
import type { Spot } from '../../server/client.ts'
import { linesFor } from '../../src/finish/Here.tsx'
import { asNow, frameAt, laid, movers, type Assets, type Sheet } from '../../src/finish/plays.ts'

const files = { 'art/pot.png': { sha: 'p' }, 'art/pot-boil-3.png': { sha: 'b' }, 'art/flag.png': { sha: 'f' }, 'art/flag-wave-2.png': { sha: 'w' } }
const spot = (name: string, x: number, y: number, here?: object) => ({ name, kind: 'point', x, y, ...(here && { meta: { here } }) }) as unknown as Spot
const size = (f: string): [number, number] => (f === 'art/pot-boil-3.png' ? [20, 30] : f === 'art/pot.png' ? [18, 24] : [40, 50])
const none = () => 0

describe('who moves all day', () => {
  it('is only a thing that has the move he picked', () => {
    const all = movers([spot('a', 1, 2, { thing: 'pot', plays: 'boil' }), spot('b', 3, 4, { thing: 'pot' }), spot('c', 5, 6, { thing: 'pot', plays: 'gone' }), spot('d', 7, 8, { who: 'mia' }), spot('e', 9, 9)], files)
    expect(all.map((m) => [m.id, m.at, m.x, m.y, m.many, m.fps])).toEqual([['pot', 'a', 1, 2, 3, 8]])
    expect(asNow(files, { thing: 'pot', plays: 'gone', fps: 5 })).toEqual({ thing: 'pot' })
  })
  it('has the same name in the map as in the lines of code', () => {
    const spots = [spot('a', 1, 2, { thing: 'pot' }), spot('b', 3, 4, { thing: 'pot', plays: 'boil', hidden: true })]
    expect(movers(spots, files).map((m) => m.id)).toEqual(['pot-2'])
    expect(linesFor({ thing: 'pot', plays: 'boil', hidden: true }, { spot: 'b' }, [{ thing: 'pot' }]).at(-1)).toBe('yield show("pot-2")')
    expect(linesFor({ thing: 'pot', plays: 'boil' }, { spot: 'b' }, [])).toEqual([])
  })
  it('stands still for a moment when it only moves now and then', () => {
    const f = { many: 3, fps: 2, rests: true } as Parameters<typeof frameAt>[0]
    expect([0, 1, 2, 2.6, 3.1, 3.6, 4.1].map((t) => frameAt(f, t))).toEqual([null, null, null, 0, 1, 2, null])
    expect(frameAt({ ...f, rests: false }, 1.6)).toBe(0)
  })
})

describe('the map with them in it', () => {
  const host = { id: 'host', group: 'people', x: 9, y: 9, framesAt: [[1, 1, 60, 70]] as [number, number, number, number][] }, had: Assets = { assets: [host], atlas: 'atlas.png' }, sheet: Sheet = { w: 100, h: 80, frames: { 'assets/host/south.png': [1, 1, 60, 70] } }
  const pot = movers([spot('a', 10, 20, { thing: 'pot', plays: 'boil' })], files)
  it('puts the pictures under the ones that are there, and nobody else moves', () => {
    const got = laid(had, sheet, pot, size, 27, none), [one, two] = got.assets.assets!
    expect(one).toBe(host)
    expect(two).toMatchObject({ id: 'pot', group: 'props', at: 'a', x: 10, y: 20, fps: 8, scale: 0.3103, frames: ['assets/pot/0.png', 'assets/pot/1.png', 'assets/pot/2.png'], framesAt: [[1, 81, 20, 30], [22, 81, 20, 30], [43, 81, 20, 30]] })
    expect(two).not.toHaveProperty('z')
    expect(got.sheet).toMatchObject({ w: 100, h: 112 })
    expect(got.sheet.frames['assets/host/south.png']).toEqual([1, 1, 60, 70])
    expect(got.cuts.map((c) => c.n)).toEqual([0, 1, 2])
    expect(got.gone).toEqual([])
  })
  it('comes out the same when nothing changed, and as it was when the thing is gone', () => {
    const got = laid(had, sheet, pot, size, 27, none), twice = laid(got.assets, got.sheet, pot, size, 27, none)
    expect(JSON.stringify(twice.assets)).toBe(JSON.stringify(got.assets))
    expect(twice.sheet).toMatchObject({ h: got.sheet.h, frames: got.sheet.frames })
    const back = laid(got.assets, got.sheet, [], size, 27, none)
    expect(back.assets).toEqual(had)
    expect(back.sheet.h).toBe(80)
    expect(back.sheet.frames).toEqual(sheet.frames)
    expect(back.gone).toEqual(['assets/pot/0.png', 'assets/pot/1.png', 'assets/pot/2.png'])
  })
  it('is drawn over the table it stands on, and hides when he wants that', () => {
    const [m] = movers([spot('a', 10, 20, { thing: 'pot', plays: 'boil', hidden: true })], files), got = laid(had, sheet, [m], size, 27, () => 13)
    expect(got.assets.assets![1]).toMatchObject({ z: 13, hidden: true })
  })
  it('waits with the still picture, and that one is only there once', () => {
    const got = laid(null, { w: 0, h: 0, frames: {} }, movers([spot('a', 10, 20, { thing: 'pot', plays: 'boil', rests: true, fps: 2 })], files), size, 27, none), [a] = got.assets.assets!
    expect(a.frames).toEqual([...Array(5).fill('assets/pot/still.png'), 'assets/pot/0.png', 'assets/pot/1.png', 'assets/pot/2.png'])
    expect(a.framesAt).toHaveLength(8)
    expect(got.cuts).toHaveLength(4)
    expect(got.sheet.frames['assets/pot/still.png']).toEqual([1, 1, 18, 24])
  })
  it('starts a new row before the sheet gets too wide for a small laptop', () => {
    const big = laid(null, { w: 0, h: 0, frames: {} }, Array.from({ length: 30 }, (_, i) => movers([spot(`s${i}`, i, i, { thing: 'flag', plays: 'wave' })], files)[0]), size, 27, none)
    expect(big.sheet.w).toBeLessThanOrEqual(2048)
    expect(new Set(big.cuts.map((c) => c.to.join())).size).toBe(60)
    expect(new Set(big.assets.assets!.map((a) => a.id)).size).toBe(30)
  })
})
