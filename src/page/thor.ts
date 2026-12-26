import type { Pt } from '../blocks/draw/lines.ts'
import { PAPER, STEP } from '../blocks/draw/space.ts'
import type { Walk } from '../blocks/walk/walk.ts'
import type { View } from './view.ts'

const FAST = 66, FLAT = 0.72
/** the eight drawings of a run come after the six of a walk, and they cover this much ground */
const RUN = { first: 6, many: 8, long: 21.6 }
const W = 72, H = 78, TALL = 16 / 67, WAYS = ['1,0', '1,1', '0,1', '-1,1', '-1,0', '-1,-1', '0,-1', '1,-1']
const sheet = new Image()
sheet.src = '/thor.png'

/** Thor on the island, as big as he is in the game */
export class Thor {
  at: Pt
  private way = 2
  /** the ground he has covered since he last stood still. it picks the drawing, so his feet don't slide */
  private gone = 0
  /** the spots he still walks to after a click */
  private trip: Pt[] = []
  private small = document.createElement('canvas')

  readonly walk: Walk

  constructor(walk: Walk) {
    this.walk = walk
    this.at = walk.start ?? [PAPER.cx, PAPER.cy]
  }

  /** a click where he can't get to, and when that was */
  private missed: { p: Pt; at: number } | null = null
  private red: HTMLCanvasElement | null = null

  /** if there's floor under this pixel that he can walk to: 2 he can, 1 he can't, 0 no floor */
  private lit([x, y]: Pt) {
    const { floors: f, lit } = this.walk
    let best = 0
    for (let v = -3; v <= 3; v++) for (let u = -5; u <= 5; u++) { const i = Math.round(x) + u - f.r.x0, j = Math.round(y) + v - f.r.y0; if (i >= 0 && j >= 0 && i < f.w && j < f.h) best = Math.max(best, lit[j * f.w + i]) }
    return best
  }

  /** walks to a spot by himself. where he can't get to he stays where he is, and the spot gets a cross */
  goTo(p: Pt) {
    if (this.lit(p) === 2) return void ((this.trip = this.walk.way(this.at, p)), (this.missed = null))
    this.trip = []
    this.missed = { p, at: performance.now() }
  }

  /** the floor he never gets to, in red */
  private barred(): HTMLCanvasElement {
    if (this.red) return this.red
    const { floors: f, lit } = this.walk, c = document.createElement('canvas')
    c.width = f.w, c.height = f.h
    const ctx = c.getContext('2d')!, img = ctx.createImageData(f.w, f.h)
    for (let y = 0, i = 0; y < f.h; y++) for (let x = 0; x < f.w; x++, i++) if (lit[i] === 1) img.data.set((x + y) % 4 < 2 ? [226, 74, 58, 150] : [226, 74, 58, 80], 4 * i)
    ctx.putImageData(img, 0, 0)
    return (this.red = c)
  }

  /** dx and dy are what the arrow keys say, and they call a trip off */
  go(dx: number, dy: number, seconds: number) {
    const [x, y] = this.at
    this.move(dx, dy, seconds)
    const far = Math.hypot(this.at[0] - x, (this.at[1] - y) / FLAT)
    this.gone = far > FAST * seconds * 0.05 ? this.gone + far : 0
  }

  private move(dx: number, dy: number, seconds: number) {
    if (dx || dy) this.trip = []
    const [to] = this.trip
    if (to) return this.follow(to, seconds)
    if (!dx && !dy) return
    this.way = WAYS.indexOf(`${dx},${dy}`)
    this.at = this.walk.step(this.at, dx, dy, seconds)
  }

  private follow(to: Pt, seconds: number) {
    const x = to[0] - this.at[0], y = to[1] - this.at[1], far = Math.hypot(x, y / FLAT), go = FAST * seconds
    if (far > 0.5) this.way = (Math.round(Math.atan2(y, x) / (Math.PI / 4)) + 8) % 8
    if (far <= go) (this.at = to), this.trip.shift()
    else this.at = [this.at[0] + (x * go) / far, this.at[1] + (y * go) / far]
  }

  paint(ctx: CanvasRenderingContext2D, view: View) {
    const { zoom } = view, [fx, fy] = [Math.round(this.at[0]), Math.round(this.at[1])], w = Math.ceil(W * TALL), h = Math.ceil(H * TALL), { near, part } = this.walk.d.sheet
    const { floors } = this.walk, [rx, ry] = view.toScreen(floors.r.x0, floors.r.y0)
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(this.barred(), rx, ry, floors.w * zoom, floors.h * zoom)
    if (this.missed && performance.now() - this.missed.at < 1400) {
      const [mx, my] = view.toScreen(...this.missed.p), r = 5 * zoom
      ctx.strokeStyle = '#ffece0'
      for (const [wide, color] of [[3 * zoom, '#2a1c2c'], [1.4 * zoom, '#f0604c']] as const) { ctx.lineWidth = wide, ctx.strokeStyle = color; ctx.beginPath(); ctx.moveTo(mx - r, my - r * 0.6); ctx.lineTo(mx + r, my + r * 0.6); ctx.moveTo(mx + r, my - r * 0.6); ctx.lineTo(mx - r, my + r * 0.6); ctx.stroke() }
    }
    this.small.width = w * zoom
    this.small.height = h * zoom
    const c = this.small.getContext('2d')!, x0 = fx - (w >> 1), y0 = fy - h + 2, foot = this.walk.close(fx, fy)
    const pic = this.gone ? RUN.first + (Math.floor((this.gone / RUN.long) * RUN.many) % RUN.many) : 0
    c.drawImage(sheet, pic * W, this.way * H, W, H, 0, 0, w * zoom, h * zoom)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const p = (y + y0) * PAPER.w + x + x0
        if (part[p] === 3 && near[p] > foot + (fy - y - y0) / STEP + 0.4) c.clearRect(x * zoom, y * zoom, zoom, zoom)
      }
    const [sx, sy] = view.toScreen(x0, y0)
    ctx.fillStyle = '#1d354055'
    const [ax, ay] = view.toScreen(fx, fy)
    ctx.beginPath()
    ctx.ellipse(ax, ay, 4.5 * zoom, 2 * zoom, 0, 0, 7)
    ctx.fill()
    ctx.drawImage(this.small, Math.round(sx), Math.round(sy))
  }
}

/** he only stands there, next to something, so everybody sees how big it is. x and y are where his feet are on the paper */
export function besideIt(ctx: CanvasRenderingContext2D, view: View, x: number, y: number) {
  const { zoom } = view, [sx, sy] = view.toScreen(x, y), w = W * TALL * zoom, h = H * TALL * zoom
  ctx.fillStyle = 'rgba(10, 20, 28, .4)'
  ctx.beginPath()
  ctx.ellipse(sx, sy, 4.5 * zoom, 2 * zoom, 0, 0, 7)
  ctx.fill()
  ctx.imageSmoothingEnabled = true
  ctx.drawImage(sheet, 0, 2 * H, W, H, sx - w / 2, sy - h + 2 * zoom, w, h)
  ctx.imageSmoothingEnabled = false
}
