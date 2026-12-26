// pictures on the Paint page: the drawing with everything that has a name in it, and paintings without the blue behind them
import { dusk, lightOf } from '../blocks/draw/evening.ts'
import { full } from './full.ts'
import type { Drawing } from '../blocks/drawing.ts'
import { even } from '../blocks/draw/lines.ts'
import { PAPER } from '../blocks/draw/space.ts'
import { inked, paperFor, picture } from '../blocks/picture.ts'
import type { Plan } from '../blocks/plan.ts'
import { seen, type Seen } from './first.ts'
import { shallow } from './shore.ts'

export type Pix = ImageData
export const blank = (w: number, h: number) => new ImageData(w, h)

export function paper(w: number, h: number) {
  const c = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) })
  return [c, c.getContext('2d', { willReadFrequently: true })!] as const
}

/** every pixel of a picture */
export async function pixOf(from: Blob | string): Promise<Pix> {
  const b = typeof from === 'string' ? await fetch(from).then((r) => { if (!r.ok) throw new Error('a picture is missing'); return r.blob() }) : from
  const i = await createImageBitmap(b), [, c] = paper(i.width, i.height)
  c.drawImage(i, 0, 0)
  i.close()
  return c.getImageData(0, 0, c.canvas.width, c.canvas.height)
}
export function canvasOf(p: Pix) {
  const [c, ctx] = paper(p.width, p.height)
  ctx.putImageData(p, 0, 0)
  return c
}
/** something that only has the pixels of a picture, as one that a canvas takes */
export const imageOf = (p: { width: number; height: number; data: Uint8ClampedArray }): Pix => new ImageData(new Uint8ClampedArray(p.data), p.width, p.height)

/** the same canvas again and again, for something that looks different sixty times a second */
export function easel() {
  let last: ReturnType<typeof paper> | null = null
  return (p: Pix) => {
    if (last?.[0].width !== p.width || last[0].height !== p.height) last = paper(p.width, p.height)
    last[1].putImageData(p, 0, 0)
    return last[0]
  }
}
export const fileOf = (p: Pix, type = 'image/png'): Promise<Blob> => new Promise((ok, no) => canvasOf(p).toBlob((b) => (b ? ok(b) : no(new Error('no picture'))), type, 1))

/** the same picture not wider or taller than that */
export function smaller(p: Pix, most: number): Pix {
  const k = Math.min(1, most / Math.max(p.width, p.height)), [, c] = paper(p.width * k, p.height * k)
  c.imageSmoothingQuality = 'high'
  c.drawImage(canvasOf(p), 0, 0, c.canvas.width, c.canvas.height)
  return c.getImageData(0, 0, c.canvas.width, c.canvas.height)
}

const far = (d: Uint8ClampedArray, i: number, c: number[]) => Math.abs(d[i] - c[0]) + Math.abs(d[i + 1] - c[1]) + Math.abs(d[i + 2] - c[2])

/** the flat color behind an island, as far as it hangs together with the edge of the paper, and the shallow water that lies on it */
function around({ data: d, width: w, height: h }: Pix): { gone: Uint8Array; wet: number[]; back: number[]; blue: boolean } {
  const gone = new Uint8Array(w * h), next: number[] = [], back = [d[0], d[1], d[2]], blue = back[2] > back[0] + 60 && back[2] > back[1] + 40
  const go = (i: number) => { if (!gone[i] && far(d, i * 4, back) < 60) { gone[i] = 1; next.push(i) } }
  for (let x = 0; x < w; x++) { go(x); go((h - 1) * w + x) }
  for (let y = 0; y < h; y++) { go(y * w); go(y * w + w - 1) }
  for (let i = next.pop(); i !== undefined; i = next.pop()) {
    const x = i % w
    if (x > 0) go(i - 1)
    if (x < w - 1) go(i + 1)
    if (i >= w) go(i - w)
    if (i < w * (h - 1)) go(i + w)
  }
  return { gone, wet: blue ? shallow(d, gone, w, h) : [], back, blue }
}

/** a painting with the flat blue where the shallow water was, for everything that cuts it out later. it's null when there was none */
export function dried(p: Pix): Pix | null {
  if (p.data[3] < 128) return null
  const { wet, back } = around(p), out = new ImageData(new Uint8ClampedArray(p.data), p.width, p.height)
  for (const i of wet) out.data.set([...back, 255], i * 4)
  return wet.length ? out : null
}

/** an island without what's around it, and without the thin blue rim that leaves */
export function cutOut(p: Pix): Pix {
  const { width: w, height: h } = p, out = new ImageData(new Uint8ClampedArray(p.data), w, h), d = out.data
  if (d[3] < 128) return out
  const { gone, wet, back, blue } = around(p)
  for (const i of wet) gone[i] = 1
  // what's between leaves has no way to the edge, and the game takes every blue like this for the sea, so nobody sees blue spots in a palm here that aren't there later
  const sea = (r: number, g: number, b: number) => b > 170 && b > r + 90 && b > g + 70, all = sea(back[0], back[1], back[2])
  for (let i = 0; i < w * h; i++) if (far(d, i * 4, back) < 24 || (all && sea(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]))) gone[i] = 1
  for (let i = 0; i < w * h; i++) {
    if (gone[i]) { d[i * 4 + 3] = 0; continue }
    const x = i % w, rim = (x > 0 && gone[i - 1]) || (x < w - 1 && gone[i + 1]) || (i >= w && gone[i - w]) || (i < w * (h - 1) && gone[i + w])
    if (blue && rim && d[i * 4 + 2] > d[i * 4] + 50 && d[i * 4 + 2] > d[i * 4 + 1] + 34) d[i * 4 + 3] = 0
  }
  return out
}

/** the drawing of an island, on the paper the painter gets */
export interface Drawn { pic: Pix; /** the same in its own light, when it's played in the evening or at night */ eve: Pix; sky: Pix; origin: [number, number]; names: Seen[]; /** how big a thing is by itself, how much of it something else covers, and what that is */ hides(name: string): { all: number; part: number; by: string | null }; /** it fits on no paper the painter takes */ big: boolean; /** which pixels belong to that name */ mask(name: string): Uint8Array; /** the number of the name of every pixel, counted from 1 */ whose: Uint16Array; /** the name under a pixel */ at(x: number, y: number): string | null; /** how much of the island a name covers, and how much of it is the blue that gets cut out */ share(name: string): [number, number] }

export function drawn(plan: Plan): Drawn {
  const { pic, eve, sky, origin, names, whose, big, far } = draw(plan), w = pic.width, much = names.map((): [number, number] => [0, 0]), d = pic.data
  let all = 0
  for (let i = 0; i < whose.length; i++) {
    if (!d[i * 4 + 3]) continue
    all++
    const m = much[whose[i] - 1], b = d[i * 4 + 2]
    // the same blue that python takes for the sea in the engine
    if (m) { m[0]++; if (b > 170 && b > d[i * 4] + 90 && b > d[i * 4 + 1] + 70) m[1]++ }
  }
  return {
    pic, eve, sky, origin, names, big, whose,
    hides: (name) => { const o = far[names.findIndex((n) => n.name === name)], most = o && [...o.by].sort((a, b) => b[1] - a[1])[0], gone = o ? [...o.by.values()].reduce((a, b) => a + b, 0) : 0; return { all: o?.all ?? 0, part: o?.all ? gone / o.all : 0, by: most && most[0] ? names[most[0] - 1].name : null } },
    share: (name) => { const m = much[names.findIndex((n) => n.name === name)]; return m && all ? [m[0] / all, m[1] / all] : [0, 0] },
    mask: (name) => { const k = names.findIndex((n) => n.name === name) + 1; return Uint8Array.from(whose, (n) => (k && n === k ? 1 : 0)) }, at: (x, y) => names[whose[y * w + x] - 1]?.name ?? null,
  }
}
/** an island that's too big for the painter still has to be looked at, so it gets a paper of its own */
function wider(d: Drawing): Pick<Plan, 'paper' | 'origin'> | null {
  if (d.plan.origin) return null
  const r = inked(d)
  try { paperFor(r, d.plan.size === 'small'); return null } catch {
    const w = 2 * Math.ceil((r.x1 - r.x0) / 2) + 16, h = 2 * Math.ceil((r.y1 - r.y0) / 2) + 16
    return { paper: [w, h], origin: [even(PAPER.cx - (r.x0 + r.x1) / 2 + w / 2), even(PAPER.cy - (r.y0 + r.y1) / 2 + h / 2)] }
  }
}
/** the lamps are on and the rest is dark. the painter sees the warm spots under them too */
function inItsLight(d: Drawing, rgba: Uint8ClampedArray, w: number, h: number, origin: [number, number], night: boolean): Uint8ClampedArray {
  const from = new Uint8ClampedArray(PAPER.w * PAPER.h * 4), to = new Uint8ClampedArray(from.length), dx = PAPER.cx - origin[0], dy = PAPER.cy - origin[1], out = rgba.slice(), y0 = Math.max(0, -dy), y1 = Math.min(h, PAPER.h - dy), x0 = Math.max(0, -dx), x1 = Math.min(w, PAPER.w - dx)
  for (let y = y0; y < y1; y++) from.set(rgba.subarray((y * w + x0) * 4, (y * w + x1) * 4), ((y + dy) * PAPER.w + x0 + dx) * 4)
  dusk(from, to, lightOf(d.blocks, d.floor), { x0: x0 + dx, y0: y0 + dy, x1: x1 + dx, y1: y1 + dy }, night)
  for (let y = y0; y < y1; y++) out.set(to.subarray(((y + dy) * PAPER.w + x0 + dx) * 4, ((y + dy) * PAPER.w + x1 + dx) * 4), (y * w + x0) * 4)
  return out
}

/** the drawing itself needs a hundred megabytes, and in here all of it is gone again afterwards. whose says which name a pixel belongs to, and 0 is none */
function draw(plan: Plan) {
  // the painter only paints what he sees, so he gets full edges and broken cliffs and not the plain drawing
  const { d, own } = full(plan, wider)
  const clear = picture(d, null), sky = picture(d), { w, h, origin } = clear, names = seen(plan), whose = new Uint16Array(w * h), number = new Map<number, number>()
  for (const [i, b] of d.blocks.entries()) { const k = names.findIndex((s) => s.who.includes(i)); if (k >= 0) number.set(b.who, k + 1) }
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const at = (y - origin[1] + PAPER.cy) * PAPER.w + x - origin[0] + PAPER.cx; if (d.sheet.part[at]) whose[i] = number.get(d.sheet.who[at]) ?? 0 }
  // every thing on its own, to know how much of it is behind something else
  const far = names.map(() => ({ all: 0, by: new Map<number, number>() })), last = new Uint16Array(PAPER.w * PAPER.h)
  for (const { k, s } of d.pieces.flatMap((p) => { const k = number.get(p.who); return k && !p.front ? [{ k, s: p.s }] : [] }).sort((a, b) => a.k - b.k)) for (let y = s.y0, i = 0; y < s.y1; y++) for (let x = s.x0; x < s.x1; x++, i++) {
    const at = y * PAPER.w + x
    if (!s.part[i] || last[at] === k || x < 0 || y < 0 || x >= PAPER.w || y >= PAPER.h) continue
    last[at] = k
    const o = far[k - 1], top = d.sheet.part[at] ? number.get(d.sheet.who[at]) ?? 0 : 0
    o.all++
    if (top !== k) o.by.set(top, (o.by.get(top) ?? 0) + 1)
  }
  const pic = new ImageData(new Uint8ClampedArray(clear.rgba), w, h), blue = new ImageData(new Uint8ClampedArray(sky.rgba), w, h)
  if (!plan.time) return { pic, eve: pic, sky: blue, origin, names, whose, big: !!own, far }
  const eve = new ImageData(inItsLight(d, pic.data, w, h, origin, plan.time === 'night') as Uint8ClampedArray<ArrayBuffer>, w, h)
  // the water round it stays the flat blue that gets cut out
  for (let i = 0; i < eve.data.length; i += 4) if (eve.data[i + 3] >= 128) blue.data.set(eve.data.subarray(i, i + 3), i)
  return { pic, eve, sky: blue, origin, names, whose, big: !!own, far }
}

/** one thing in full light, a line round it, and everything else dark */
export function lit(p: Pix, mask: Uint8Array): Pix {
  const { width: w, height: h } = p, out = new ImageData(new Uint8ClampedArray(p.data), w, h), d = out.data
  for (let i = 0; i < w * h; i++) {
    if (mask[i]) continue
    const x = i % w, near = (x > 0 && mask[i - 1]) || (x < w - 1 && mask[i + 1]) || (i >= w && mask[i - w]) || (i < w * (h - 1) && mask[i + w])
    if (near) d.set([247, 234, 208, 255], i * 4)
    else { d[i * 4] *= 0.5; d[i * 4 + 1] *= 0.52; d[i * 4 + 2] *= 0.6 }
  }
  return out
}
/** the middle of the pixels of a thing, and its top */
export function topOf(mask: Uint8Array, w: number): [number, number] | null {
  let n = 0, sx = 0, top = Infinity
  for (let i = 0; i < mask.length; i++) if (mask[i]) { n++; sx += i % w; if (top === Infinity) top = Math.floor(i / w) }
  return n ? [sx / n, top] : null
}
