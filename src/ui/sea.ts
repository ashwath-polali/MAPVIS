// the ocean every page lies on. it's one picture of 1873 by 912 that covers the window, and islands lie on it at their own spot

export const SEA = { w: 1873, h: 912 }

const got = new Map<string, Promise<HTMLImageElement>>()
export const picture = (src: string): Promise<HTMLImageElement> => {
  let p = got.get(src)
  if (!p) {
    const i = new Image()
    i.src = src
    got.set(src, (p = i.decode().then(() => i)))
    p.catch(() => got.delete(src))
  }
  return p
}

/** something that lies in the water: the picture, its upper left corner and how big it is */
export interface Isle { pic: CanvasImageSource; w: number; h: number; x: number; y: number; s: number }

const paper = (w: number, h: number) => {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h })
  return [c, c.getContext('2d')!] as const
}
const SMALL = 4

/** the light water round islands, and the foam under their lower edge. shallow is the same sea, but light everywhere */
export function water(ctx: CanvasRenderingContext2D, shallow: CanvasImageSource, isles: Isle[], far = 100) {
  const { w, h } = SEA, [mask, m] = paper(Math.ceil(w / SMALL), Math.ceil(h / SMALL)), [soft, s] = paper(mask.width, mask.height)
  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = 1
  ctx.clearRect(0, 0, w, h)
  if (!isles.length) return
  for (const i of isles) m.drawImage(i.pic, i.x / SMALL, i.y / SMALL, (i.w * i.s) / SMALL, (i.h * i.s) / SMALL)
  for (const [wide, times] of [[far / 2.2, 3], [far / 5, 2]]) {
    s.filter = `blur(${wide / SMALL}px)`
    for (let i = 0; i < times; i++) s.drawImage(mask, 0, 2)
  }
  s.filter = 'none'
  ctx.globalAlpha = 0.86
  ctx.imageSmoothingEnabled = true
  ctx.drawImage(soft, 0, 0, w, h)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-in'
  ctx.drawImage(shallow, 0, 0, w, h)
  ctx.globalCompositeOperation = 'source-over'
}

/** pixel art at any size: square pixels twice as big first, and the browser makes them smaller smoothly */
export function sharp(canvas: HTMLCanvasElement, pic: CanvasImageSource, w: number, h: number, times = 2) {
  if (canvas.width !== w * times || canvas.height !== h * times) Object.assign(canvas, { width: w * times, height: h * times })
  const c = canvas.getContext('2d')!
  c.imageSmoothingEnabled = false
  c.clearRect(0, 0, canvas.width, canvas.height)
  c.drawImage(pic, 0, 0, canvas.width, canvas.height)
}
