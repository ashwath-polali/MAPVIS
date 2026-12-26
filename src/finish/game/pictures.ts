import { ofGame } from '../../app/computer.ts'
import type { IslandPage } from '../../app/island.ts'
import { stripIn } from '../../paint/moves.ts'
import { flat, H, W, type Stage } from '../../paint/stage.ts'
import { noFigures } from '../../paint/lessons.ts'
import { inYear } from '../../paint/years.ts'
import { cutOf } from '../Here.tsx'
import { floorOf, offOf, PLACES, type Cut, type Kept } from './kept.ts'

// the pictures of everybody and everything in a game. whoever draws asks for one, and hears when a new one is there

export type Pic = { pic: CanvasImageSource; w: number; h: number; /** how many pictures of a move lie next to each other in it */ many: number }
type Files = IslandPage['map']['files']

/** the whole pictures are as big as in the game, and only what isn't see-through counts for how big something is */
function trimmed(c: HTMLCanvasElement): Pic {
  const { width: w, height: h } = c, { data } = c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, w, h)
  let l = w, r = -1, t = h, b = -1
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > 100) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y }
  if (r < 0) return { pic: c, w, h, many: 1 }
  const out = Object.assign(document.createElement('canvas'), { width: r - l + 1, height: b - t + 1 })
  out.getContext('2d')!.drawImage(c, -l, -t)
  return { pic: out, w: out.width, h: out.height, many: 1 }
}
const load = async (b: Blob) => { const img = await createImageBitmap(b), c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }); c.getContext('2d', { willReadFrequently: true })!.drawImage(img, 0, 0); return c }

export class Pictures {
  private had = new Map<string, Pic | null>()
  /** Thor's sheet: fourteen pictures in eight directions */
  readonly thor = new Image()
  told = () => {}
  private file: IslandPage['file']
  private files: Files

  constructor(file: IslandPage['file'], files: Files) {
    this.file = file
    this.files = files
    this.thor.src = '/thor.png'
    void this.thor.decode().then(() => this.told(), () => {})
  }

  /** what was painted in the meantime. a picture that's new gets asked for again */
  now(file: IslandPage['file'], files: Files) {
    for (const key of [...this.had.keys()]) { const name = `art/${key}.png`; if (files[name]?.sha !== this.files[name]?.sha) this.had.delete(key) }
    this.file = file
    this.files = files
  }

  private ask(key: string, make: () => Promise<Pic | null>): Pic | null {
    const was = this.had.get(key)
    if (was !== undefined) return was
    this.had.set(key, null)
    void make().then((p) => { if (p) { this.had.set(key, p); this.told() } }, () => {})
    return null
  }

  /** the pictures that are a part of a bigger file. a finished game cuts them out in its code */
  cuts: Record<string, Cut> = {}
  private part([sheet, w, h, i, whole]: Cut, name: string): Pic | null {
    return this.ask(`cut ${name}`, async () => {
      const b = await this.file(`art/${sheet}.png`)
      if (!b) return null
      const all = await createImageBitmap(b), across = Math.max(1, Math.floor(all.width / w)), c = Object.assign(document.createElement('canvas'), { width: w, height: h })
      c.getContext('2d', { willReadFrequently: true })!.drawImage(all, -(i % across) * w, -Math.floor(i / across) * h)
      return whole ? { pic: c, w, h, many: 1 } : trimmed(c)
    })
  }

  /** somebody or something the way it stands still. null until it's here, and for good when there's none */
  of(kind: 'who' | 'thing', name: string): Pic | null {
    if (this.cuts[name] && !this.files[`art/${name}.png`]) return this.part(this.cuts[name], name)
    return this.ask(kind === 'who' || !this.files[`art/${name}.png`] ? `${kind} ${name}` : name, async () => { const c = await cutOf(kind === 'who' ? { who: name } : { thing: name }, this.file); return c && trimmed(c.pic) })
  }

  /** a picture nobody kept yet, only to look at */
  lend(name: string, c: HTMLCanvasElement): Pic { const p = trimmed(c); this.had.set(`thing ${name}`, p); return p }

  /** the strip of a move */
  move(who: string, move: string): Pic | null {
    const name = Object.keys(this.files).find((f) => stripIn(f)?.key === `${who}-${move}`), many = name ? stripIn(name)!.many : 0
    return name ? this.ask(name.slice(4, -4), async () => { const b = await this.file(name); if (!b) return null; const c = await load(b); return { pic: c, w: c.width / many, h: c.height, many } }) : null
  }

  /** the painting of the place, or null while there's none. a later school year can have one of its own */
  painting(sha: string | undefined, year?: number): CanvasImageSource | null {
    return sha ? this.ask(`stage ${sha}`, async () => { const b = await this.file(inYear('art/stage.png', year)); if (!b) return null; const c = await load(b); return { pic: c, w: c.width, h: c.height, many: 1 } })?.pic ?? null : null
  }

  /** one of the places every game can use */
  lent(name: string): CanvasImageSource | null {
    const at = PLACES[name]
    return at ? this.ask(`lent ${name}`, async () => { const r = await fetch(ofGame(`grapes/${at.from}/art/${name}.png`)); if (!r.ok || !/image/.test(r.headers.get('content-type') ?? '')) return null; const c = await load(await r.blob()); return { pic: c, w: c.width, h: c.height, many: 1 } })?.pic ?? null : null
  }
}

/** the moves somebody painted for one of them */
export const movesOf = (files: Files, who: string | null): string[] => (who ? Object.keys(files).flatMap((f) => { const m = stripIn(f); return m && m.who === who ? [m.key.slice(who.length + 1)] : [] }) : [])

/** the flat drawing of the place, the same one the painter gets */
export function drawn(place: Stage, kept?: Kept, pics?: Pictures): HTMLCanvasElement {
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H }), ctx = c.getContext('2d')!
  ctx.putImageData(new ImageData(new Uint8ClampedArray(flat(noFigures(place))), W, H), 0, 0)
  if (kept) { const off = offOf(kept); ctx.imageSmoothingEnabled = false; ctx.translate(off.x, off.y); laid(ctx, kept, place, pics, W, off) }
  return c
}
/** what lies on the ground: a picture side by side, and the two colors of a board */
export function laid(ctx: CanvasRenderingContext2D, kept: Kept, place: Stage, pics: Pictures | undefined, wide: number, off = offOf(kept)) {
  const tile = kept.ground && pics?.of('thing', kept.ground.look), k = kept.ground?.scale ?? 1, g = kept.grid, f = floorOf(kept, place), top = place.line - off.y, low = H - off.y
  if (tile && tile.w * k > 3 && tile.h * k > 3) {
    const w = tile.w * k, h = tile.h * k
    ctx.save(); ctx.beginPath(); ctx.rect(-off.x, top, wide + off.x, low - top); ctx.clip()
    for (let y = top, j = 0; y < low; y = top + ++j * h) for (let x = -off.x, i = 0; x < wide; x = -off.x + ++i * w) ctx.drawImage(tile.pic, 0, 0, tile.w, tile.h, Math.round(x), Math.round(y), Math.round(w), Math.round(h))
    ctx.restore()
  }
  if (g?.colors) { const w = f.w / g.across, h = f.h / g.down; for (let j = 0; j < g.down; j++) for (let i = 0; i < g.across; i++) { const x = Math.round(f.x + i * w), y = Math.round(f.y + j * h); ctx.fillStyle = g.colors[(i + j) % 2]; ctx.fillRect(x, y, Math.round(f.x + (i + 1) * w) - x, Math.round(f.y + (j + 1) * h) - y) } }
}

// ---- its colors ----

/** one color of a picture with all its darker and lighter ones, like the coat of somebody */
export type Tint = { color: string; share: number; key: string }
const hsl = (r: number, g: number, b: number): [number, number, number] => {
  const x = Math.max(r, g, b) / 255, n = Math.min(r, g, b) / 255, d = x - n, l = (x + n) / 2, s = d ? d / (1 - Math.abs(2 * l - 1)) : 0
  const h = !d ? 0 : x === r / 255 ? ((g - b) / 255 / d + 6) % 6 : x === g / 255 ? (b - r) / 255 / d + 2 : (r - g) / 255 / d + 4
  return [h * 60, Math.min(1, s), l]
}
const rgb = (h: number, s: number, l: number): [number, number, number] => { const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2, [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]; return [r, g, b].map((v) => Math.round((v + m) * 255)) as [number, number, number] }
/** skin and brown hair are the same color, and only one of them is dark */
const keyOf = (r: number, g: number, b: number) => { const [h, s, l] = hsl(r, g, b); return s < 0.14 || l < 0.1 || l > 0.95 ? (l < 0.3 ? 'black' : l > 0.72 ? 'white' : 'gray') : `${Math.round(h / 32) % 11}${h > 10 && h < 50 && l < 0.42 ? ' dark' : ''}` }
const data = (c: HTMLCanvasElement) => c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height)
/** the colors somebody sees in a picture, the one there's most of first */
export function tintsOf(c: HTMLCanvasElement): Tint[] {
  const { data: d } = data(c), all = new Map<string, { n: number; most: Map<number, number> }>()
  let sum = 0
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 100) { sum++; const k = keyOf(d[i], d[i + 1], d[i + 2]), o = all.get(k) ?? { n: 0, most: new Map() }, v = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2]; o.n++; o.most.set(v, (o.most.get(v) ?? 0) + 1); all.set(k, o) }
  return [...all].filter(([, o]) => o.n > sum * 0.025).sort((a, b) => b[1].n - a[1].n).slice(0, 8).map(([key, o]) => ({ key, share: o.n / sum, color: `#${[...o.most].sort((a, b) => b[1] - a[1])[0][0].toString(16).padStart(6, '0')}` }))
}
/** the same picture with another color in the place of one of them. its shadows stay shadows */
export function tinted(c: HTMLCanvasElement, from: Tint, to: string): HTMLCanvasElement {
  const img = data(c), d = img.data, part = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number], [h0, s0, l0] = hsl(...part(from.color)), [h1, s1, l1] = hsl(...part(to))
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 100 && keyOf(d[i], d[i + 1], d[i + 2]) === from.key) {
    const [h, s, l] = hsl(d[i], d[i + 1], d[i + 2]), turn = ((h - h0 + 540) % 360) - 180, out = rgb((h1 + (s0 > 0.14 ? turn * 0.5 : 0) + 360) % 360, Math.max(0, Math.min(1, s1 * (s0 > 0.14 ? Math.min(1.4, s / s0) : 1))), Math.max(0.03, Math.min(0.97, l1 + (l - l0))))
    d[i] = out[0]; d[i + 1] = out[1]; d[i + 2] = out[2]
  }
  const o = Object.assign(document.createElement('canvas'), { width: c.width, height: c.height })
  o.getContext('2d', { willReadFrequently: true })!.putImageData(img, 0, 0)
  return o
}
