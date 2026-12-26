import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { picture, SEA } from '../ui/sea.ts'
import { shown } from '../ui/shown.ts'
import { ISLES, near, SHORE, SIZE, type Isle, type Look } from './isles.ts'

// our ocean with the finished islands on it, and a camera that flies from one to the next.
// nothing gets drawn while the camera stands still

/** what's in the window: a spot of the ocean, how much of the ocean fits from left to right, and where in the window the spot lies */
interface View { x: number; y: number; w: number; fx: number; fy: number }

/** the way between two views: up a little, over, and down again. it's the one from van wijk and nuij that maps use */
function way(a: View, b: View): { long: number; at: (t: number) => View } {
  const rho = 1.15, r2 = rho * rho, r4 = r2 * r2, dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy
  const between = (t: number) => ({ fx: a.fx + (b.fx - a.fx) * t, fy: a.fy + (b.fy - a.fy) * t })
  if (d2 < 4) {
    const s = Math.log(b.w / a.w)
    return { long: Math.abs(s) / rho, at: (t) => ({ x: a.x + dx * t, y: a.y + dy * t, w: a.w * Math.exp(s * t), ...between(t) }) }
  }
  const d = Math.sqrt(d2), side = (w: number, sign: number) => {
    const n = (b.w * b.w - a.w * a.w + sign * r4 * d2) / (2 * w * r2 * d)
    return Math.log(Math.sqrt(n * n + 1) - n)
  }
  const from = side(a.w, 1), long = (side(b.w, -1) - from) / rho, up = Math.cosh(from)
  return {
    long,
    at: (t) => {
      const s = rho * t * long + from, u = (a.w / (r2 * d)) * (up * Math.tanh(s) - Math.sinh(from))
      return { x: a.x + u * dx, y: a.y + u * dy, w: (a.w * up) / Math.cosh(s), ...between(t) }
    },
  }
}

const paper = (w: number, h: number) => {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h })
  return [c, c.getContext('2d')!] as const
}
const PAD = 110, HOST = 0.4

/** the light water round an island, with the pattern of the sea on the right spot */
function shallow(light: CanvasImageSource, x: number, y: number, draw: (c: CanvasRenderingContext2D) => void) {
  // the soft edge gets made small, because blurring is the slowest thing on this page
  const all = SIZE + PAD * 2, less = Math.ceil(all / 4), [mask, m] = paper(less, less), [blur, b] = paper(less, less), [soft, s] = paper(all, all)
  m.scale(0.25, 0.25)
  m.translate(PAD, PAD)
  draw(m)
  for (const [wide, times] of [[10, 3], [4, 2]]) {
    b.filter = `blur(${wide}px)`
    for (let i = 0; i < times; i++) b.drawImage(mask, 0, 1.5)
  }
  s.drawImage(blur, 0, 0, less * 4, less * 4)
  s.globalCompositeOperation = 'source-in'
  const left = x - SIZE / 2 - PAD, top = y - SIZE / 2 - PAD
  s.translate(-left, -top)
  s.fillStyle = s.createPattern(light as HTMLImageElement, 'repeat')!
  s.fillRect(left, top, all, all)
  return soft
}

/** without a picture it's a dotted line on the light water, like the empty place in the middle */
interface Lies { isle: Pick<Isle, 'x' | 'y' | 'stands'>; pic: HTMLImageElement | HTMLCanvasElement | null; host: HTMLImageElement | null; water: HTMLCanvasElement }

class Camera {
  private now?: View
  private look?: Look
  private frame = 0
  private tide?: HTMLImageElement
  private lies: Lies[] = []
  private place?: HTMLCanvasElement
  private big?: ReturnType<typeof paper>
  /** this laptop can't fly, so it cuts from island to island */
  private slow = false
  private readonly shore = new Path2D(SHORE)
  private readonly box: HTMLElement
  private readonly ctx: CanvasRenderingContext2D

  /** the painting of an island that's in the game already. it lies where the empty place is for a new one */
  private readonly mine?: string

  constructor(box: HTMLElement, canvas: HTMLCanvasElement, mine?: string) {
    this.box = box
    this.mine = mine
    this.ctx = canvas.getContext('2d', { alpha: false })!
  }

  async load() {
    const isles = Promise.all(ISLES.flatMap((i) => [shown(i.id), shown(`${i.id}-host`)]))
    isles.catch(() => {})
    const [tide, light] = await Promise.all([picture('/look/tide.webp'), picture('/look/tide-light.webp')])
    const empty = (x: number, y: number) => shallow(light, x, y, (c) => {
      c.translate(SIZE / 2, SIZE / 2)
      c.fill(this.shore)
    })
    this.place = empty(0, 0)
    this.tide = tide
    const show = () => {
      if (this.look) this.land()
      this.box.dataset.there = ''
    }
    const own = this.mine && (await picture(this.mine).catch(() => null))
    if (own) {
      const [c, g] = paper(SIZE, SIZE), k = Math.min(1, SIZE / Math.max(own.width, own.height)), w = own.width * k, h = own.height * k
      g.drawImage(own, (SIZE - w) / 2, (SIZE - h) / 2, w, h)
      this.lies = [{ isle: { x: 0, y: 0, stands: [0, 0] }, pic: c, host: null, water: shallow(light, 0, 0, (q) => q.drawImage(c, 0, 0)) }]
      this.place = undefined
      return show()
    }
    // nobody sees the islands from where the idea gets read back, so that one doesn't wait for them
    if (this.look?.room) show()
    const all = await isles
    this.lies = ISLES.map((isle, i) => {
      const pic = all[i * 2]
      return { isle, pic, host: all[i * 2 + 1], water: pic ? shallow(light, isle.x, isle.y, (c) => c.drawImage(pic, 0, 0)) : empty(isle.x, isle.y) }
    })
    show()
  }

  /** the questions are next to the picture, so it's smaller than the window. in a review it's all of it */
  private get size(): [w: number, h: number] { return [this.box.clientWidth || innerWidth, this.box.clientHeight || innerHeight] }

  /** a look fits every window. close up, a pixel of the painting is a whole number of pixels of the screen */
  private view({ x, y, zoom, at, room }: Look): View {
    const [W, H] = this.size, dots = devicePixelRatio || 1, bar = parseFloat(getComputedStyle(this.box).getPropertyValue('--bar')) || 0
    if (room) return { x, y, w: W / near(room, bar, [W, H]), fx: 0.5, fy: (H + bar) / 2 / H }
    let z = zoom * Math.min(W / SEA.w, H / SEA.h)
    if (z > 1.3) z = Math.round(z * dots) / dots
    return { x, y, w: W / z, fx: at[0], fy: at[1] }
  }

  fly(look: Look) {
    this.look = look
    if (!this.tide) return
    cancelAnimationFrame(this.frame)
    if (!this.now || this.slow || matchMedia('(prefers-reduced-motion: reduce)').matches) return this.land()
    delete this.box.dataset.still
    const { long, at } = way(this.now, this.view(look)), ms = Math.min(1700, Math.max(450, long * 620)), start = performance.now()
    let frames = 0
    const step = (time: number) => {
      const t = Math.min(1, Math.max(0, (time - start) / ms))
      if (t === 1) {
        this.slow = frames < ms / 90
        return this.land()
      }
      frames++
      this.now = at(t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)
      this.draw()
      this.frame = requestAnimationFrame(step)
    }
    this.frame = requestAnimationFrame(step)
  }

  /** the camera is there: a sharp picture, and the notes know where they belong */
  land = () => {
    if (!this.look || !this.tide) return
    cancelAnimationFrame(this.frame)
    this.now = this.view(this.look)
    const [ox, oy, z] = this.draw(true), { style } = this.box
    for (const [name, v] of [['--ox', ox], ['--oy', oy], ['--z', z]] as const) style.setProperty(name, String(v))
    this.box.dataset.still = ''
  }

  stop() {
    cancelAnimationFrame(this.frame)
  }

  private draw(sharp = false): [number, number, number] {
    const { ctx, now, tide } = this, [W, H] = this.size, dots = devicePixelRatio || 1, { canvas } = ctx
    if (canvas.width !== Math.round(W * dots) || canvas.height !== Math.round(H * dots)) Object.assign(canvas, { width: Math.round(W * dots), height: Math.round(H * dots) })
    const v = now!, z = W / v.w, even = (n: number) => (sharp ? Math.round(n * dots) / dots : n)
    const ox = even(v.fx * W - v.x * z), oy = even(v.fy * H - v.y * z)
    ctx.setTransform(z * dots, 0, 0, z * dots, ox * dots, oy * dots)
    ctx.imageSmoothingEnabled = z < 1.3
    ctx.imageSmoothingQuality = sharp ? 'high' : 'low'
    ctx.fillStyle = ctx.createPattern(tide!, 'repeat')!
    ctx.fillRect(-ox / z, -oy / z, W / z, H / z)

    const seen = (x: number, y: number, r: number) => (x + r) * z + ox > 0 && (x - r) * z + ox < W && (y + r) * z + oy > 0 && (y - r) * z + oy < H
    const HALF = SIZE / 2, all = this.lies.filter(({ isle }) => seen(isle.x, isle.y, HALF + PAD))
    if (this.place && seen(0, 0, HALF + PAD)) {
      ctx.drawImage(this.place, -HALF - PAD, -HALF - PAD)
      this.line(z)
    }
    for (const { isle, water } of all) ctx.drawImage(water, isle.x - HALF - PAD, isle.y - HALF - PAD)
    for (const { isle, pic, host } of all) {
      const x = isle.x - HALF, y = isle.y - HALF
      if (pic) sharp && (z * dots) % 1 ? this.even(pic, x, y) : ctx.drawImage(pic, x, y)
      else this.line(z, isle.x, isle.y)
      if (!pic || !host) continue
      const [hx, hy] = isle.stands, w = host.width * HOST, h = host.height * HOST
      ctx.fillStyle = 'rgba(14, 22, 30, .32)'
      ctx.beginPath()
      ctx.ellipse(x + hx, y + hy - 0.5, w * 0.4, w * 0.15, 0, 0, 7)
      ctx.fill()
      ctx.drawImage(host, x + hx - w / 2, y + hy - h, w, h)
    }
    return [ox, oy, z]
  }

  /** a painting whose pixels aren't whole ones on the screen gets big first and then small again, so they all look the same */
  private even(pic: Lies['pic'], x: number, y: number) {
    const [big, g] = this.big ??= paper(SIZE * 3, SIZE * 3), { ctx } = this
    g.imageSmoothingEnabled = false
    g.clearRect(0, 0, SIZE * 3, SIZE * 3)
    g.drawImage(pic!, 0, 0, SIZE * 3, SIZE * 3)
    ctx.save()
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(big, x, y, SIZE, SIZE)
    ctx.restore()
  }

  /** the dotted line round a place that's empty */
  private line(z: number, x = 0, y = 0) {
    const { ctx } = this, thick = Math.max(4, Math.min(6, this.size[1] / 150)) / z
    ctx.save()
    ctx.translate(x, y)
    ctx.lineCap = 'butt'
    ctx.lineJoin = 'round'
    ctx.setLineDash([])
    ctx.lineWidth = thick * 2.2
    ctx.strokeStyle = 'rgba(14, 26, 34, .28)'
    ctx.stroke(this.shore)
    ctx.setLineDash([thick * 4, thick * 3])
    ctx.lineWidth = thick
    ctx.strokeStyle = '#fff0cd'
    ctx.stroke(this.shore)
    ctx.restore()
  }
}

/** something in words that lies on a spot of the ocean. it's only there while the camera stands still */
export const Pin = ({ x, y, className = '', children }: { x: number; y: number; className?: string; children: ReactNode }) => (
  <div className={`pin ${className}`} style={{ '--x': x, '--y': y } as CSSProperties}>{children}</div>
)

export function Voyage({ look, mine, children }: { look: Look; mine?: string; children?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), [camera, setCamera] = useState<Camera>(), key = JSON.stringify(look)
  useEffect(() => {
    const c = new Camera(box.current!, canvas.current!, mine)
    setCamera(c)
    // without the pictures there's still a dark sea, and all the questions work
    const load = () => c.load().catch(() => addEventListener('online', load, { once: true }))
    void load()
    // the window can get another size, and so can the picture when the questions go away
    const sized = new ResizeObserver(c.land)
    sized.observe(box.current!)
    return () => (sized.disconnect(), removeEventListener('online', load), c.stop())
  }, [])
  // before the browser paints, so the note of the last island never shows on the next one
  useLayoutEffect(() => camera?.fly(look), [camera, key])
  return (
    <div className="voyage" ref={box}>
      <canvas ref={canvas} />
      <div className="glow" />
      {children}
    </div>
  )
}
