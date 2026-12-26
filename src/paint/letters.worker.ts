import { read } from '../blocks/file.ts'
import { lettered, type Guide } from './letters.ts'

// two drawings of the whole island and one painting take a second or four, and in here nobody has to wait for them
export type Ask = { no: number; width: number; height: number; data: Uint8ClampedArray<ArrayBuffer>; plan: string; guide: Guide }
self.onmessage = ({ data: a }: MessageEvent<Ask>) => {
  const p = { width: a.width, height: a.height, data: a.data }
  try {
    const out = lettered(p, read(a.plan), a.guide, (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }))
    ;(self as unknown as Worker).postMessage({ no: a.no, data: out === p ? null : out.data }, out === p ? [] : [out.data.buffer])
  } catch (e) { console.error(e); (self as unknown as Worker).postMessage({ no: a.no, data: null }) }
}
