// the close look before somebody keeps a painting. what's wrong with one is always small, and on our islands nobody saw it until hours later
import type { Extra } from './extra.ts'
import { isMany, right, short, spoken, type Seen } from './first.ts'
import type { Drawn } from './pics.ts'
import type { Box } from './piece.ts'
import { H, hit, START, W, type Shape, type Stage } from './stage.ts'

/** one thing to look at: what it's called, the question about it and where it is */
export interface Stop { name: string; ask: string; box: Box; /** nobody drew it. lit is what of it stands in the light, and gone is when somebody took it out */ extra?: Extra; lit?: Uint8Array; gone?: boolean; /** it's one of the squares the island was painted in from close up, and which one */ square?: number }
/** something nobody drew, and what was said about it */
export const undrawn = (e: Extra, out?: boolean): Stop => ({ name: `extra ${e.box}`, ask: out ? "It's gone." : "You didn't draw this.", box: e.box, extra: e, ...(out ? { gone: true } : { lit: e.mask }) })

/** the ground, and what hardly ever comes out wrong */
const GROUND = ['patch', 'plaza', 'path', 'pool', 'land', 'hill', 'ledge', 'quay', 'stream', 'dock', 'stairs', 'lights', 'line']
const MOST = 5

/** how much hangs together with one pixel, and where that is. afterwards it's gone from the mask */
function together(left: Uint8Array, w: number, i: number): { n: number; box: Box } {
  const h = left.length / w, next = [i]
  let n = 0, x0 = w, y0 = h, x1 = 0, y1 = 0
  left[i] = 0
  for (let k = next.pop(); k !== undefined; k = next.pop()) {
    const x = k % w, y = (k - x) / w
    n++
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y
    for (const [on, j] of [[x > 0, k - 1], [x < w - 1, k + 1], [y > 0, k - w], [y < h - 1, k + w]] as const) if (on && left[j]) { left[j] = 0; next.push(j) }
  }
  return { n, box: [x0, y0, x1 - x0 + 1, y1 - y0 + 1] }
}
/** the biggest piece of a thing that hangs together. firs stand all over an island, and one of them is enough to look at */
export function biggest(mask: Uint8Array, w: number): Box | null {
  const left = Uint8Array.from(mask)
  let best: Box | null = null, most = 0
  for (let i = 0; i < left.length; i++) if (left[i]) { const { n, box } = together(left, w, i); if (n > most) { most = n; best = box } }
  return best
}

/** where nothing stands, somebody looks at this much of the ground */
const SPOT = 72
const ground = (x: number, y: number, w: number, h: number): Stop => ({ name: '', ask: 'Is this right?', box: [Math.max(0, Math.min(w - SPOT, x - SPOT / 2)), Math.max(0, Math.min(h - SPOT, y - SPOT / 2)), SPOT, SPOT] })
const this_ = (name: string) => (isMany(name) ? `Are these ${name} right?` : `Is this ${name} right?`)
/** what somebody clicked on, on an island. of many trees it's this one */
export function clickedOn(d: Drawn, x: number, y: number): Stop {
  const { width: w, height: h } = d.pic, s = d.names.find((n) => n.name === d.at(x, y))
  return s && !GROUND.includes(s.kind) ? { name: s.name, ask: this_(short(d.names, s.name)), box: together(d.mask(s.name), w, y * w + x).box } : ground(x, y, w, h)
}
/** and in the place of the game */
export function clickedIn(stage: Stage | null, x: number, y: number): Stop {
  const s = stage?.shapes[hit(stage, x, y)]
  return s?.name ? { name: s.name, ask: this_(s.name), box: inside(s) } : ground(x, y, W, H)
}
/** the piece of a shape that's on the paper */
const inside = (s: Shape): Box => [Math.max(0, s.x), Math.max(0, s.y), Math.min(W, s.x + s.w) - Math.max(0, s.x), Math.min(H, s.y + s.h) - Math.max(0, s.y)]

/** the biggest things on an island that aren't its ground, from the left to the right. one with a name of its own comes before a tree */
export function onIsland(d: Drawn): Stop[] {
  const much = (s: Seen) => d.share(s.name)[0] * (s.own ? 1 : 0.25) / Math.sqrt(s.many)
  return d.names.filter((s) => !GROUND.includes(s.kind) && d.share(s.name)[0] > 0.002).sort((a, b) => much(b) - much(a)).slice(0, MOST)
    .flatMap((s): Stop[] => { const box = biggest(d.mask(s.name), d.pic.width); return box ? [{ name: spoken(s, s.name).name, ask: right(s, d.names), box }] : [] })
    .sort((a, b) => a.box[0] + a.box[2] / 2 - b.box[0] - b.box[2] / 2)
}

/** the floor first, because everybody walks on it and it got shadows from nothing every time. then the biggest things with a name */
export function onPlace(stage: Stage | null): Stop[] {
  const { line, shapes } = stage ?? START, big = new Map<string, Box>()
  for (const s of shapes) if (s.name) { const b = inside(s), was = big.get(s.name); if (b[2] > 0 && b[3] > 0 && (!was || was[2] * was[3] < b[2] * b[3])) big.set(s.name, b) }
  const things = [...big].filter(([name]) => !/\b(floor|wall|ceiling|sky)$/i.test(name)).sort(([, a], [, b]) => b[2] * b[3] - a[2] * a[3]).slice(0, MOST - 1).map(([name, box]): Stop => ({ name, ask: `${isMany(name) ? 'Are' : 'Is'} the ${name} right?`, box })).sort((a, b) => a.box[0] + a.box[2] / 2 - b.box[0] - b.box[2] / 2)
  return [...(line < H - 20 ? [{ name: 'floor', ask: 'Is the floor calm, without dark shadows?', box: [0, line, W, H - line] as Box }] : []), ...things]
}

/**
 * how much bigger everything gets and how far it moves, so a box stands in the middle and one painted pixel covers a whole number of pixels on the screen.
 * pic is where the picture lies on the sea and how big a pixel of it is there, middle is where the box should be, room is how much of the window it may
 * take up, and it all grows out of the point origin. everything is in the pixels of the sea
 */
export function camera(box: Box, pic: { x: number; y: number; s: number }, sea: { w: number; h: number }, win: { w: number; h: number; dots: number }, middle: [number, number], room: [number, number], origin: [number, number]): { k: number; x: number; y: number; dots: number } {
  const u = Math.max(win.w / sea.w, win.h / sea.h), now = pic.s * u * win.dots, fits = Math.min((room[0] * win.w * win.dots) / box[2], (room[1] * win.h * win.dots) / box[3])
  // twice as big at least, or it isn't a close look, and never so big that somebody only sees squares
  const dots = Math.max(Math.ceil(now * 1.4), Math.min(5 * Math.ceil(win.dots), Math.floor(fits))), k = dots / now
  // the corner of the picture lies on a pixel of the screen, so all of them come out the same size
  const at = (size: number, all: number, corner: number, to: number, mid: number, o: number) => { const from = (size - all * u) / 2, want = from + (mid - k * to) * u; return (Math.round(want * win.dots) / win.dots - from) / u - o - k * (corner - o) }
  return { k, dots, x: at(win.w, sea.w, pic.x, (box[0] + box[2] / 2) * pic.s, middle[0], origin[0]), y: at(win.h, sea.h, pic.y, (box[1] + box[3] / 2) * pic.s, middle[1], origin[1]) }
}
