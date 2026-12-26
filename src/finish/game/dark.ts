// a game in the dark, the way the real one draws it: one dark sheet over all of the screen, and every light is cut out of it in three steps
import { HIGH, WIDE } from './kept.ts'

/** a light: its middle, and how far it goes */
export type Lamp = { x: number; y: number; far: number }
const NIGHT = '#03050c'
/** from the edge to the middle: how far a step goes, and how much of the dark it takes away */
const STEPS: [number, number][] = [[1, 0.27], [0.971, 0.44], [0.786, 1]]
/** while somebody builds it's never so dark that he can't find his own things */
export const BUILDS = 0.72

export class Dark {
  private sheet: HTMLCanvasElement | null = null
  over(ctx: CanvasRenderingContext2D, much: number, x: number, wide: number, lamps: Lamp[]) {
    const c = (this.sheet ??= document.createElement('canvas')), g = c.getContext('2d')!
    if (c.width !== wide || c.height !== HIGH) { c.width = wide; c.height = HIGH }
    g.globalCompositeOperation = 'source-over'
    g.fillStyle = NIGHT
    g.fillRect(0, 0, wide, HIGH)
    g.globalCompositeOperation = 'destination-out'
    for (const l of lamps) for (const [r, takes] of STEPS) { g.globalAlpha = takes; g.beginPath(); g.arc(Math.round(l.x - x), Math.round(l.y), Math.min(WIDE, l.far) * r, 0, 7); g.fill() }
    g.globalAlpha = 1
    ctx.save()
    ctx.globalAlpha = much
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(c, x, 0, wide, HIGH)
    ctx.restore()
  }
}
