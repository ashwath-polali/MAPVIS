import { PAPER } from '../blocks/draw/space.ts'
import { read } from '../blocks/file.ts'
import { inked } from '../blocks/picture.ts'
import { full } from '../paint/full.ts'

// makes the picture of an island for the lists. a big island takes a second, and in here nobody has to wait for it

const MOST = 484, ROUND = 22

const canvas = (w: number, h: number) => {
  const c = new OffscreenCanvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)))
  return [c, c.getContext('2d')!] as const
}

/** an island on its own shallow water and nothing behind it, so it can lie on any ocean */
function afloat(pic: CanvasImageSource, x: number, y: number, w: number, h: number) {
  const [out, ctx] = canvas(w + ROUND * 2, h + ROUND * 2), [one, a] = canvas(out.width / 4, out.height / 4)
  a.drawImage(pic, x, y, w, h, ROUND / 4, ROUND / 4, w / 4, h / 4)
  a.globalCompositeOperation = 'source-in'
  a.fillStyle = '#7cc4b4'
  a.fillRect(0, 0, one.width, one.height)
  ctx.globalAlpha = 0.05
  for (const far of [4, 9, 14, 19]) for (let i = 0; i < 8; i++) ctx.drawImage(one, Math.cos(i * 0.785) * far, Math.sin(i * 0.785) * far * 0.6 + 2, out.width, out.height)
  ctx.globalAlpha = 1
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(pic, x, y, w, h, ROUND, ROUND, w, h)
  const k = Math.min(1, MOST / Math.max(out.width, out.height))
  if (k === 1) return out
  const [less, b] = canvas(out.width * k, out.height * k)
  b.imageSmoothingQuality = 'high'
  b.drawImage(out, 0, 0, less.width, less.height)
  return less
}

const webp = (c: OffscreenCanvas) => c.convertToBlob({ type: 'image/webp', quality: 0.9 })

/** the painting when there is one, and the drawing until then */
async function small(painting: Blob | null, plan: string | null): Promise<Blob | null> {
  if (painting) {
    const p = await createImageBitmap(painting)
    return webp(afloat(p, 0, 0, p.width, p.height))
  }
  if (!plan) return null
  // with everything that grows by itself, the way it looks on every page
  const { d } = full(read(plan)), r = inked(d)
  if (r.x1 <= r.x0) return null
  const [paper, ctx] = canvas(PAPER.w, PAPER.h)
  ctx.putImageData(new ImageData(d.pixels as Uint8ClampedArray<ArrayBuffer>, PAPER.w, PAPER.h), 0, 0)
  return webp(afloat(paper, r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0))
}

export type SmallAsk = [no: number, painting: Blob | null, plan: string | null]
onmessage = async ({ data: [no, painting, plan] }: MessageEvent<SmallAsk>) => postMessage([no, await small(painting, plan).catch(() => null)])
