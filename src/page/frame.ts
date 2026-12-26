import type { Pt } from '../blocks/draw/lines.ts'
import type { Room } from '../blocks/room.ts'
import type { On } from './marks.ts'
import { word } from './marks.ts'

const INK = '#14212a', FITS = '#fff6dc', OUT = '#ff9c7e'

/** where the painting ends: dots along its edge, and corners like in a camera. what sticks out has a line in another color under it */
export function frame(ctx: CanvasRenderingContext2D, on: On, { box, over }: Room, island: Room['box'], light: number) {
  const { dots } = on, [x0, y0] = on.toScreen(box.x0, box.y0), [x1, y1] = on.toScreen(box.x1, box.y1), far = 30 * dots
  const high = island.y0 < box.y0 - 0.5, wide = island.x0 < box.x0 - 0.5 || island.x1 > box.x1 + 0.5
  const line = (points: Pt[], color: string, w: number, gaps: number[] = []) => {
    ctx.setLineDash(gaps.map((g) => g * dots))
    for (const [more, c] of [[3, INK], [0, color]] as const) {
      ctx.lineWidth = (w + more) * dots
      ctx.strokeStyle = c
      ctx.beginPath()
      for (const p of points) ctx.lineTo(...p)
      ctx.stroke()
    }
    ctx.setLineDash([])
  }
  ctx.save()
  ctx.globalAlpha = light
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const [a, z, bad] of [[[x0, y0], [x1, y0], high], [[x0, y1], [x1, y1], false], [[x0, y0], [x0, y1], wide], [[x1, y0], [x1, y1], wide]] as [Pt, Pt, boolean][]) line([a, z], bad ? OUT : FITS, bad ? 3 : 2, bad ? [] : [0.1, 9])
  for (const [x, y, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) line([[x + sx * far, y], [x, y], [x, y + sy * far]], over && ((sy > 0 && high) || wide) ? OUT : FITS, 3)
  word(ctx, on, 'One painting', x0 + 14 * dots, y0 + 24 * dots)
  ctx.restore()
}
