import { describe, expect, it } from 'vitest'
import { DARKER, darker, skinOf, tone, type Pix } from '../../src/paint/skin.ts'

const HAIR = [60, 40, 30], EYES = [20, 16, 24], PANTS = [40, 44, 70], TAN = [214, 149, 104]
/** somebody out of blocks: hair, a face with eyes, a coat with hands next to it, and pants */
function somebody(face: number[], { coat = [30, 120, 110], beard = 0 } = {}): Pix {
  const w = 40, h = 60, data = new Uint8ClampedArray(w * h * 4), fill = (x0: number, y0: number, x1: number, y1: number, c: number[]) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) data.set([...c, 255], (y * w + x) * 4) }
  fill(8, 0, 32, 8, HAIR); fill(8, 8, 32, 24, face); fill(12, 12, 16, 16, EYES); fill(24, 12, 28, 16, EYES); fill(8, 24 - beard, 32, 24, [192, 113, 87])
  fill(8, 24, 32, 44, coat); fill(4, 38, 8, 44, face); fill(32, 38, 36, 44, face); fill(10, 44, 30, 60, PANTS)
  return { width: w, height: h, data }
}
const at = (p: Pix, x: number, y: number) => [...p.data.subarray((y * p.width + x) * 4, (y * p.width + x) * 4 + 3)]

describe('darker skin', () => {
  it('is only for the face and the hands', () => {
    const p = somebody(TAN), skin = skinOf(p)!, dark = darker(p, skin, DARKER)
    expect(skin.main).toEqual(TAN)
    expect([at(dark, 20, 18), at(dark, 5, 40)]).toEqual([[136, 82, 56], [136, 82, 56]])
    expect([at(dark, 20, 4), at(dark, 13, 13), at(dark, 20, 30), at(dark, 20, 50)]).toEqual([HAIR, EYES, [30, 120, 110], PANTS])
    // the painted one stays what it was
    expect(at(p, 20, 18)).toEqual(TAN)
    expect(darker(p, skin, 0).data).toEqual(p.data)
  })

  it('leaves a coat alone that has nearly the same color', () => {
    const salmon = [232, 150, 112], p = somebody(TAN, { coat: salmon })
    expect(at(darker(p, skinOf(p)!, 3), 20, 34)).toEqual(salmon)
  })

  it('starts from the skin and not from a beard, however big that one is', () => expect(skinOf(somebody(TAN, { beard: 7 }))!.main).toEqual(TAN))

  it('has nothing to choose for somebody who is as dark as that, and for somebody without a face', () => {
    expect(skinOf(somebody([137, 82, 54]))).toBeNull()
    expect(skinOf(somebody([150, 156, 166]))).toBeNull()
    expect(skinOf({ width: 4, height: 4, data: new Uint8ClampedArray(64) })).toBeNull()
  })

  it('goes from the painted one to the darkest one in even steps', () => {
    const skin = skinOf(somebody(TAN))!, all = Array.from({ length: DARKER + 1 }, (_, n) => tone(skin, n)), light = all.map((c) => c[0] + c[1] + c[2])
    expect([all[0], all[DARKER]]).toEqual([TAN, [136, 82, 56]])
    expect(light).toEqual([...light].sort((a, b) => b - a))
    expect(new Set(light).size).toBe(DARKER + 1)
  })
})
