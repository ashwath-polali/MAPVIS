import { expect, it } from 'vitest'
import { walkOver } from '../../src/finish/legs.ts'

// the packed walk of the engine, the way the page starts it. it only has the files of the map, so this breaks when the engine asks for more
const W = 120, H = 90
const picture = (of: (x: number, y: number) => number[]) => ({ width: W, height: H, data: Uint8ClampedArray.from({ length: W * H * 4 }, (_, i) => of((i >> 2) % W, Math.floor((i >> 2) / W))[i & 3]) })
const map = { w: W, h: H, spawn: [30, 30], anchors: [], occluders: [], character: { heightPx: 24, hip: 2, hipDY: 1 }, speed: 66, yScale: 0.72 }
const island = (holes: (x: number, y: number) => boolean) => ({
  'map.json': new TextEncoder().encode(JSON.stringify(map)),
  'scene.png': picture(() => [120, 120, 120, 255]),
  'levels.png': picture((x, y) => (x >= 20 && x < 100 && y >= 20 && y < 70 && !holes(x, y) ? [40, 40, 40, 255] : [0, 0, 0, 255])),
})

it('finds nothing on a clean floor, and the hole in one that has a hole', async () => {
  expect(await walkOver(island(() => false))).toEqual({ wrong: [], look: [] })
  const { wrong } = await walkOver(island((x, y) => Math.abs(x - 60) + Math.abs(y - 45) < 2))
  expect(wrong.map((w) => w.say)).toContain("There's a hole of 5 pixels in the floor at 60,45.")
}, 60_000)
