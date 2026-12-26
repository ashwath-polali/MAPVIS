import { shrunk } from '../blocks/picture.ts'

// makes the small picture of an island for the list, so nobody has to wait for it

export type ShotAsk = { no: number; w: number; h: number; wide: number; high: number; rgba: ArrayBuffer }
declare const FileReaderSync: { new (): { readAsDataURL(b: Blob): string } }

onmessage = async ({ data: { no, w, h, wide, high, rgba } }: MessageEvent<ShotAsk>) => {
  const p = shrunk(new Uint8ClampedArray(rgba), { x0: 0, y0: 0, x1: w, y1: h }, wide, high, w), c = new OffscreenCanvas(p.w, p.h)
  c.getContext('2d')!.putImageData(new ImageData(p.rgba, p.w, p.h), 0, 0)
  postMessage([no, new FileReaderSync().readAsDataURL(await c.convertToBlob({ type: 'image/webp', quality: 0.86 }))])
}
