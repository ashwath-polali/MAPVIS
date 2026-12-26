import { expect, it } from 'vitest'
import { patches } from '../../src/finish/brush.ts'

it('the ground somebody paints comes out as patches the game takes, with three corners or more', () => {
  const w = 80, h = 60, of = new Uint8Array(w * h), put = (x0: number, y0: number, x1: number, y1: number, k: number) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) of[y * w + x] = k }
  put(10, 10, 40, 30, 4)
  // strips where two paints met, one pixel wide
  put(50, 5, 51, 45, 1)
  put(5, 50, 60, 51, 2)
  const all = patches(of, w, h)
  expect(all.length).toBeGreaterThan(0)
  for (const p of all) expect(p.length, p.join()).toBeGreaterThanOrEqual(7)
  // the big one is still where it was
  const sand = all.find((p) => p[0] === 'sand')!.slice(1) as number[], xs = sand.filter((_, i) => i % 2 === 0), ys = sand.filter((_, i) => i % 2)
  expect([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]).toEqual([10, 39, 10, 29])
})
