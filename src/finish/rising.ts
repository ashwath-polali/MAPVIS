import { paper } from './stage.ts'

// the parts of the day an island comes up: the island half under water, the waves around it, and what splashes and flies

/** how much further up the middle comes out than the shore, how far down it's still there to see, and how many pixels of the painting one of a wave's is */
const DOME = 32, FADE = 74, CELL = 2, REACH = 330
/** the ocean lies flat, so what runs away from him is shorter than what runs along */
const FLAT = 0.72
/** foam and the water under it, as the pictures of the splashes have it, and the deep sea. all of them are abgr */
const CREAM = 0xffdcf1f8, MINT = 0xffd2e8c7
const DEEP = [30, 66, 78] as const

type Grid = { w: number; h: number; at: Float32Array }

/** how far every cell is away from the nearest one that counts. going up or down costs more, because the ocean lies flat */
function away(w: number, h: number, counts: (i: number) => boolean, down: number): Grid {
  const at = new Float32Array(w * h).fill(1e6), slant = Math.hypot(1, down)
  for (let i = 0; i < at.length; i++) if (counts(i)) at[i] = 0
  for (let y = 0; y < h; y++) for (let x = 0, i = y * w; x < w; x++, i++) {
    if (x) at[i] = Math.min(at[i], at[i - 1] + 1)
    if (y) at[i] = Math.min(at[i], at[i - w] + down, x ? at[i - w - 1] + slant : 1e6, x < w - 1 ? at[i - w + 1] + slant : 1e6)
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1, i = y * w + x; x >= 0; x--, i--) {
    if (x < w - 1) at[i] = Math.min(at[i], at[i + 1] + 1)
    if (y < h - 1) at[i] = Math.min(at[i], at[i + w] + down, x < w - 1 ? at[i + w + 1] + slant : 1e6, x ? at[i + w - 1] + slant : 1e6)
  }
  return { w, h, at }
}

/** a picture of an island that knows how high every pixel is, so the water can stand anywhere on it */
export class Rising {
  readonly sheet: HTMLCanvasElement
  /** how far it has to come up until nothing of it is under water any more, and how deep it can't be seen at all */
  readonly top: number
  readonly deep: number
  /** the lowest pixel of every column, and -1 where there's none */
  readonly foot: Int16Array
  readonly w: number
  readonly h: number
  private ctx: CanvasRenderingContext2D
  private out: ImageData
  private px: Uint32Array
  private spots: Uint32Array
  private high: Float32Array
  private full: Uint32Array
  private wet: Uint32Array
  private under: Uint32Array
  private edge: Float32Array
  private fades: Uint32Array
  private map: Float32Array

  constructor(pic: HTMLImageElement) {
    const w = (this.w = pic.naturalWidth), h = (this.h = pic.naturalHeight), c = paper(w, h), x = c.getContext('2d', { willReadFrequently: true })!
    x.drawImage(pic, 0, 0)
    const { data } = x.getImageData(0, 0, w, h), is = (i: number) => data[i * 4 + 3] > 60
    const foot = (this.foot = new Int16Array(w).fill(-1)), inside = away(w, h, (i) => !is(i) || i < w || i >= w * (h - 1) || i % w === 0 || i % w === w - 1, 1 / FLAT)
    for (let i = 0; i < w * h; i++) if (is(i)) foot[i % w] = (i / w) | 0
    const mid = inside.at.reduce((a, b) => Math.max(a, b), 1), cliff = Math.min(120, Math.max(46, h * 0.27)), n = inside.at.reduce((a, _, i) => a + (is(i) ? 1 : 0), 0)
    this.map = new Float32Array(w * h).fill(-1)
    this.spots = new Uint32Array(n)
    this.high = new Float32Array(n)
    this.full = new Uint32Array(n)
    this.wet = new Uint32Array(n)
    this.under = new Uint32Array(n)
    this.edge = new Float32Array(n)
    let top = 0
    for (let i = 0, k = 0; i < w * h; i++) {
      if (!is(i)) continue
      const u = i % w, v = (i - u) / w, [r, g, b, a] = data.subarray(i * 4, i * 4 + 4), d = inside.at[i] / mid
      // a cliff comes up from its foot, what's flat comes up all at once, and the middle a little earlier. the water never stands in a straight line
      const up = Math.max(0, Math.min(foot[u] - v, cliff) + DOME * d * (2 - d) + 1.7 * Math.sin(u * 0.061 + v * 0.023) + 1.2 * Math.sin(u * 0.137 - v * 0.071))
      this.spots[k] = i
      this.high[k] = this.map[i] = up
      this.full[k] = ((a << 24) | (b << 16) | (g << 8) | r) >>> 0
      this.wet[k] = ((a << 24) | ((b * 0.72) << 16) | ((g * 0.68) << 8) | (r * 0.6)) >>> 0
      this.under[k] = (((b * 0.34 + DEEP[2] * 0.66) << 16) | ((g * 0.34 + DEEP[1] * 0.66) << 8) | (r * 0.3 + DEEP[0] * 0.7)) >>> 0
      this.edge[k++] = 1.1 + Math.random() * 2.4
      top = Math.max(top, up)
    }
    this.top = Math.ceil(top)
    this.deep = this.top + FADE
    this.fades = Uint32Array.from({ length: FADE + 1 }, (_, i) => (Math.round(168 * (1 - i / FADE) ** 1.7) << 24) >>> 0)
    this.sheet = paper(w, h + this.deep)
    this.ctx = this.sheet.getContext('2d')!
    this.out = this.ctx.createImageData(w, h + this.deep)
    this.px = new Uint32Array(this.out.data.buffer)
  }

  /** draws it as far down as it is */
  draw(down: number) {
    const { px, spots, high, full, wet, under, edge, fades, w } = this, by = Math.round(down), off = by * w
    px.fill(0)
    for (let k = 0; k < spots.length; k++) {
      const deep = by - high[k], i = spots[k] + off
      if (deep <= 0 || by < 1) px[i] = deep > -2.5 && by > 2 ? wet[k] : full[k]
      else if (deep < edge[k]) px[i] = deep < edge[k] * 0.6 ? CREAM : MINT
      else if (deep < FADE) px[i] = under[k] | fades[deep | 0]
    }
    this.ctx.putImageData(this.out, 0, 0)
  }

  /** where the water stands on it in that column, and null when all of it is under water there */
  shore(u: number, down: number): number | null {
    for (let v = this.foot[u]; v >= 0; v--) {
      const up = this.map[v * this.w + u]
      if (up >= down) return v + down
      if (up < 0 && v < this.foot[u] - 4) return null
    }
    return null
  }
}

/** waves that run away from an island. they have its shape at first, and it gets rounder on the way */
export class Waves {
  readonly sheet: HTMLCanvasElement
  /** how far the sheet goes past the picture on the left and on top */
  readonly left = REACH
  readonly above = Math.ceil(REACH * FLAT)
  readonly cell = CELL
  private ctx: CanvasRenderingContext2D
  private out: ImageData
  private px: Uint32Array
  /** the cells sorted by how far out they are, and where every distance starts in there */
  private cells: Uint32Array
  private from: Uint32Array
  private torn: Uint8Array

  constructor(pic: HTMLImageElement) {
    const { left, above } = this, w = Math.ceil((pic.naturalWidth + left * 2) / CELL), h = Math.ceil((pic.naturalHeight + above * 2) / CELL), c = paper(w, h), x = c.getContext('2d', { willReadFrequently: true })!
    x.drawImage(pic, left / CELL, above / CELL, pic.naturalWidth / CELL, pic.naturalHeight / CELL)
    const { data } = x.getImageData(0, 0, w, h), { at } = away(w, h, (i) => data[i * 4 + 3] > 120, 1 / FLAT), far = Math.floor(REACH / CELL), of = (i: number) => Math.min(far + 1, Math.floor(at[i]))
    this.from = new Uint32Array(far + 3)
    for (let i = 0; i < at.length; i++) if (at[i] > 0) this.from[of(i) + 1]++
    for (let i = 1; i < this.from.length; i++) this.from[i] += this.from[i - 1]
    const next = this.from.slice()
    this.cells = new Uint32Array(this.from[far + 2])
    for (let i = 0; i < at.length; i++) if (at[i] > 0) this.cells[next[of(i)]++] = i
    // foam has holes in it, a few cells long and always at the same places
    this.torn = Uint8Array.from(at, (_, i) => { const u = i % w, v = (i - u) / w; return Math.sin(u * 0.21 + Math.sin(v * 0.17) * 2.1) + Math.sin(v * 0.43 + u * 0.05) * 0.8 + Math.random() * 0.7 > 0.1 ? 1 : 0 })
    this.sheet = paper(w, h)
    this.ctx = this.sheet.getContext('2d')!
    this.out = this.ctx.createImageData(w, h)
    this.px = new Uint32Array(this.out.data.buffer)
  }

  /** all of them as they are now: how far out each one is, and how strong it was when it started */
  draw(waves: [out: number, strong: number][]) {
    const { px, cells, from, torn } = this
    px.fill(0)
    for (const [out, strong] of waves) {
      const r = Math.floor(out / CELL), left = strong * Math.max(0, 1 - out / REACH) ** 1.1
      for (let d = Math.max(0, r - 15); d <= r && d < from.length - 2; d++) {
        const back = r - d, crest = back < 2, a = crest ? 0.8 : back === 7 || back === 8 ? 0.3 : 0.24 * (1 - back / 16), ink = ((Math.round(255 * a * left) << 24) | ((crest ? CREAM : MINT) & 0xffffff)) >>> 0
        for (let k = from[d]; k < from[d + 1]; k++) if (!crest || torn[cells[k]]) px[cells[k]] = ink
      }
    }
    this.ctx.putImageData(this.out, 0, 0)
  }
}

type Cut = { x: number; y: number; w: number; h: number; ax: number; ay: number }
export type Cuts = Record<string, Cut>
/** the same steps and times as in the game */
const KINDS = {
  ring: [['ring-1', 220], ['ring-2', 380]],
  small: [['splash', 170], ['ring-1', 160], ['ring-2', 320]],
  wide: [['splash-wide', 210], ['ring-1', 120], ['ring-2', 340]],
  blow: [['blow', 460], ['blow-thin', 620]],
} satisfies Record<string, [string, number][]>
type Bit = { kind: keyof typeof KINDS; x: number; y: number; t: number; face: number }
type Gull = { x: number; y: number; vx: number; vy: number; t: number; beat: number }

/** splashes and gulls, at spots on the ocean */
export class Spray {
  private bits: Bit[] = []
  private gulls: Gull[] = []
  private sheet: HTMLImageElement
  private cuts: Cuts
  private dark: HTMLCanvasElement

  constructor(sheet: HTMLImageElement, cuts: Cuts) {
    this.sheet = sheet
    this.cuts = cuts
    this.dark = paper(sheet.naturalWidth, sheet.naturalHeight)
    const x = this.dark.getContext('2d')!
    x.drawImage(sheet, 0, 0)
    x.globalCompositeOperation = 'source-in'
    x.fillStyle = '#0c1d33'
    x.fillRect(0, 0, this.dark.width, this.dark.height)
  }

  at(x: number, y: number, kind: Bit['kind']) { this.bits.push({ kind, x, y, t: 0, face: Math.random() < 0.5 ? -1 : 1 }) }
  fly(x: number, y: number, vx: number, vy: number) { this.gulls.push({ x, y, vx, vy, t: 0, beat: Math.random() * 8 }) }

  /** to says where a spot of the ocean is on the page */
  draw(ctx: CanvasRenderingContext2D, dt: number, zoom: number, to: (x: number, y: number) => [number, number]) {
    const put = (name: string, x: number, y: number, face: number, from: CanvasImageSource = this.sheet, tall = 1) => {
      const { x: sx, y: sy, w, h, ax, ay } = this.cuts[name], [px, py] = to(x, y)
      ctx.setTransform(zoom * face, 0, 0, zoom * tall, px, py)
      ctx.drawImage(from, sx, sy, w, h, -ax, -ay, w, h)
    }
    this.bits = this.bits.filter((b) => {
      b.t += dt * 1000
      const steps: [string, number][] = KINDS[b.kind]
      let i = 0, t = b.t
      while (i < steps.length && t >= steps[i][1]) t -= steps[i++][1]
      if (i >= steps.length) return false
      const [name, ms] = steps[i], k = t / ms
      ctx.globalAlpha = i === steps.length - 1 ? 1 - k * k : 1
      put(name, b.x, b.y - (name === 'blow' ? Math.round(k * 5) : name === 'blow-thin' ? 5 + Math.round(k * 6) : 0), b.face)
      return true
    })
    this.gulls = this.gulls.filter((g) => {
      g.t += dt
      g.beat += (dt * 1000) / 78
      const name = `gull-${Math.floor(g.beat) % 8}`, face = g.vx < 0 ? -1 : 1, x = g.x + g.vx * g.t, y = g.y + g.vy * g.t, high = 14 + Math.min(90, g.t * 46)
      ctx.globalAlpha = 0.3 * Math.min(1, g.t * 3)
      put(name, x - high * 0.8, y + high * 0.2, face, this.dark, 0.6)
      ctx.globalAlpha = Math.min(1, g.t * 5)
      put(name, x, y - high, face)
      return g.t < 9
    })
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
  }
}
