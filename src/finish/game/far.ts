// what's far away goes slower than the ground, in a game that's longer than one screen. the painting of the place gets cut along the line of its ground, so nobody has to paint two
import { H, W, type Stage } from '../../paint/stage.ts'
import { OFF, type Kept } from './kept.ts'
import type { Pictures } from './pictures.ts'

/** only his own place can be cut, and on one screen nothing moves */
export const isFar = (k: Kept) => !k.scene && (k.long ?? 1) > 1 && (k.far !== undefined || !!k.layers?.length)

/** the painting in rows that are as high as its back, because that's how python cuts a picture. the first one is the back and all the others are the ground */
export const cuts = (place: Stage) => Array.from({ length: Math.ceil(H / tall(place)) }, (_, i) => ({ name: i ? (i > 1 ? `near_${i}` : 'near') : 'far', y: i * tall(place) - OFF.y }))
export const tall = (place: Stage) => Math.max(48, Math.min(H - 48, Math.round(place.line)))

/** everything behind the game, for a view that went so far along */
export function behind(ctx: CanvasRenderingContext2D, back: CanvasImageSource | null, k: Kept, place: Stage, pics: Pictures, long: number, cam: number) {
  /** the same strip again and again, and every other one is turned over. n is how many of them went by, like in the game */
  const strip = (wide: number, slow: number, draw: () => void) => {
    const gone = cam * (1 - slow)
    for (let n = Math.floor(-gone / wide); n * wide + gone < long; n++) { ctx.save(); ctx.translate(Math.round(n * wide + gone) + (n % 2 ? wide : 0), 0); if (n % 2) ctx.scale(-1, 1); draw(); ctx.restore() }
  }
  const line = tall(place), part = (from: number, to: number, color: string) => () => { if (back) ctx.drawImage(back, 0, from, W, to - from, 0, from - OFF.y, W, to - from); else { ctx.fillStyle = color; ctx.fillRect(0, from - OFF.y, W, to - from) } }
  strip(W, k.far ?? 1, part(0, line, place.wall))
  for (const l of k.layers ?? []) { const p = pics.of('thing', l.look); if (p) strip(p.w, l.slow, () => ctx.drawImage(p.pic, 0, l.y, p.w, p.h)) }
  strip(W, 1, part(line, H, place.floor))
}
