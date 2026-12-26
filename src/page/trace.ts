/** a photo that lies half see-through with the drawing, to draw after it. it never leaves this browser */
export interface Trace { pic: HTMLCanvasElement; /** its middle, and how wide it is, in pixels of the paper */ x: number; y: number; wide: number; /** how well it can be seen, from 0 to 1 */ see: number; /** over the island and not under it */ over: boolean }

const KEY = 'mapvis.trace.', MOST = 900

function small(img: CanvasImageSource, w: number, h: number): HTMLCanvasElement {
  const k = Math.min(1, MOST / Math.max(w, h)), c = document.createElement('canvas')
  Object.assign(c, { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) })
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  return c
}
/** the photo out of a file. it throws when that isn't one */
export async function traceOf(file: Blob, x: number, y: number): Promise<Trace> {
  const img = await createImageBitmap(file), pic = small(img, img.width, img.height)
  img.close()
  return { pic, x, y, wide: 220, see: 0.6, over: false }
}
export function keepTrace(id: string, t: Trace | null) {
  try {
    if (!t) return localStorage.removeItem(KEY + id)
    const { pic, ...rest } = t
    localStorage.setItem(KEY + id, JSON.stringify({ ...rest, data: pic.toDataURL('image/webp', 0.75) }))
  } catch {
    // no room in the browser only means that it's gone after a reload
  }
}
export async function oldTrace(id: string): Promise<Trace | null> {
  try {
    const { data, ...rest } = JSON.parse(localStorage.getItem(KEY + id) ?? 'null') ?? {}
    if (!data) return null
    const img = new Image()
    img.src = data
    await img.decode()
    return { ...rest, pic: small(img, img.width, img.height) }
  } catch {
    return null
  }
}
export function paintTrace(ctx: CanvasRenderingContext2D, t: Trace, toScreen: (x: number, y: number) => [number, number], zoom: number, chosen: boolean, dots: number) {
  const h = (t.wide * t.pic.height) / t.pic.width, [x, y] = toScreen(t.x - t.wide / 2, t.y - h / 2)
  ctx.save()
  ctx.globalAlpha = t.see
  ctx.imageSmoothingEnabled = true
  ctx.drawImage(t.pic, x, y, t.wide * zoom, h * zoom)
  ctx.restore()
  if (!chosen) return
  ctx.strokeStyle = '#8fdcc6'
  ctx.lineWidth = 2 * dots
  ctx.strokeRect(x, y, t.wide * zoom, h * zoom)
}
/** if a spot of the paper is on it */
export const onTrace = (t: Trace, x: number, y: number) => Math.abs(x - t.x) < t.wide / 2 && Math.abs(y - t.y) < (t.wide * t.pic.height) / t.pic.width / 2
