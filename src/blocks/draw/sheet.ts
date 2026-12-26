import type { Sprite } from './pen.ts'
import type { Rect } from './space.ts'
import { PAPER, both, isEmpty } from './space.ts'

const FACE = Math.fround(1e-3), CARD = Math.fround(-4e-3)

export const WALK = 1, LIP = 2, WET = 4, FALL = 8

/** the whole paper. every pixel knows its color, how close it is and which block it belongs to */
export class Sheet {
  near = new Float32Array(PAPER.w * PAPER.h).fill(-1e6)
  rgb = new Float32Array(PAPER.w * PAPER.h * 3)
  sunny = new Float32Array(PAPER.w * PAPER.h)
  part = new Uint8Array(PAPER.w * PAPER.h)
  how = new Uint8Array(PAPER.w * PAPER.h)
  who = new Int16Array(PAPER.w * PAPER.h)
  flag = new Uint8Array(PAPER.w * PAPER.h)

  clear(r: Rect) {
    for (let y = r.y0; y < r.y1; y++) {
      const a = y * PAPER.w + r.x0, b = y * PAPER.w + r.x1
      this.near.fill(-1e6, a, b)
      this.part.fill(0, a, b)
      this.who.fill(0, a, b)
      this.flag.fill(0, a, b)
      this.how.fill(0, a, b)
    }
  }

  copy(from: Sheet, r: Rect) {
    for (let y = r.y0; y < r.y1; y++) {
      const a = y * PAPER.w + r.x0, b = y * PAPER.w + r.x1
      this.near.set(from.near.subarray(a, b), a)
      this.rgb.set(from.rgb.subarray(a * 3, b * 3), a * 3)
      this.sunny.set(from.sunny.subarray(a, b), a)
      this.part.set(from.part.subarray(a, b), a)
      this.how.set(from.how.subarray(a, b), a)
      this.who.set(from.who.subarray(a, b), a)
      this.flag.set(from.flag.subarray(a, b), a)
    }
  }

  /** lays a sprite over what is there, wherever it is closer */
  stamp(s: Sprite, who: number, r: Rect, flags?: Uint8Array) {
    const q = both(s, r)
    if (isEmpty(q)) return
    const { near, rgb, sunny, part, how, flag } = this, whos = this.who, w = s.x1 - s.x0
    for (let y = q.y0; y < q.y1; y++) {
      let i = (y - s.y0) * w + q.x0 - s.x0, p = y * PAPER.w + q.x0
      for (let x = q.x0; x < q.x1; x++, i++, p++) {
        if (!s.part[i]) continue
        const deep = s.near[i]
        if (deep <= Math.fround(near[p] + (s.how[i] & 2 ? CARD : FACE))) continue
        near[p] = deep
        rgb[3 * p] = s.rgb[3 * i]
        rgb[3 * p + 1] = s.rgb[3 * i + 1]
        rgb[3 * p + 2] = s.rgb[3 * i + 2]
        sunny[p] = s.sunny[i]
        part[p] = s.part[i]
        how[p] = s.how[i]
        whos[p] = who
        flag[p] = flags ? flags[i] : 0
      }
    }
  }
}
