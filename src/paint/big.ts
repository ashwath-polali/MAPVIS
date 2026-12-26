import { base, read } from '../finish/game/kept.ts'
import { nameFor } from '../finish/names.ts'
import type { Thing } from './words.ts'
// a thing that's big in the game gets a picture of its own, as big as it is there. on the sheet everything comes back 42 pixels big,
// and a ship that somebody pulled up from there is mush. nothing in here knows a browser or a server

/** a side longer than this is too long for a place on the sheet */
export const OVER = 100
/** what the quick painter cuts out can have this many pixels, and a whole picture can be this wide and this high */
const ALONE = 65536, WIDE = 688, HIGH = 380
/** in a picture wider than this it paints everything twice, side by side. so one of the two tries is half as big and gets doubled */
const TWICE = 480
/** the smallest side it ever painted for us */
const LEAST = 44
/** every big one comes in two tries, one generation each */
export const TRIES = 2
/** the scenes of all four years */
export const SCENES = ['tool/stage.json', 'tool/stage-2.json', 'tool/stage-3.json', 'tool/stage-4.json']

export type Sizes = Record<string, { w: number; h: number }>
export interface Big { name: string; look: string; /** how big it is in the game */ w: number; h: number; /** a picture from edge to edge, like a second background */ whole: boolean }

/** how big every picture is in the game. when a few things have the same one it's the biggest of them */
export function sizesIn(scenes: (string | null | undefined)[]): Sizes {
  const out: Sizes = {}
  for (const s of scenes) for (const t of s ? read(s).things : []) {
    if (t.plain || (t.kind !== 'box' && t.kind !== 'thing')) continue
    for (const n of new Set(t.kind === 'thing' ? [t.look ?? ''] : [nameFor(t.name), base(t.name)])) if (n && (!Object.hasOwn(out, n) || t.w * t.h > out[n].w * out[n].h)) out[n] = { w: t.w, h: t.h }
  }
  return out
}

// what somebody can say about it, and what the page writes for them
const FILLS = /[,.]?\s*\b(?:and |it |that )*fill(?:s|ing)? the whole (?:picture|screen|box)\b/i, NOTHING = /[,.]?\s*\b(?:and |with )*nothing behind (?:it|them)\b/i
/** a box about as big as the screen is a second background, and everything else gets cut out. the words come first */
const usually = (look: string, s: { w: number; h: number }) => /\b(background|backdrop)\b/i.test(look) || (s.w >= 560 && s.h >= 180)
const without = (look: string) => look.replace(FILLS, '').replace(NOTHING, '').trim()
/** the words with the other way in them */
export function turned(look: string, s: { w: number; h: number }, whole: boolean): string {
  const bare = without(look)
  return usually(bare, s) === whole ? bare : `${bare}, ${whole ? 'fills the whole picture' : 'with nothing behind it'}`
}
/** the same in the words of all the things */
export const turnedIn = (text: string, b: Big, whole: boolean): string => text.split('\n').map((l) => { const [, name, look] = /^([^:]{1,40}):\s*(.*?)\s*$/.exec(l) ?? []; return look && nameFor(name) === b.name ? `${name}: ${turned(look, b, whole)}` : l }).join('\n')

/** the things that are too big for the sheet */
export const bigOnes = (things: Thing[], all: Sizes): Big[] => things.flatMap(({ name, look }) => {
  const s = Object.hasOwn(all, name) ? all[name] : null
  return s && Math.max(s.w, s.h) > OVER ? [{ name, look, ...s, whole: NOTHING.test(look) ? false : FILLS.test(look) || usually(look, s) }] : []
})
/** and the ones that go on it */
export const little = (things: Thing[], all: Sizes): Thing[] => { const big = bigOnes(things, all); return big.length ? things.filter((t) => !big.some((b) => b.name === t.name)) : things }

/** how the painter gets asked for it: how big, and how big it is after it was doubled. both sides have to be a multiple of 4 */
export function papers(b: Big): { w: number; h: number; to?: [number, number] }[] {
  const four = (n: number, most: number) => Math.max(LEAST, Math.min(most, Math.round(n / 4) * 4)), down = b.whole ? Math.min(1, WIDE / b.w, HIGH / b.h) : Math.min(1, Math.sqrt(ALONE / (b.w * b.h)))
  const one = { w: four(b.w * down, WIDE), h: four(b.h * down, HIGH) }
  while (!b.whole && one.w * one.h > ALONE) one[one.w > one.h ? 'w' : 'h'] -= 4
  return [one, one.w > TWICE ? { w: Math.ceil(one.w / 8) * 4, h: Math.max(LEAST, Math.ceil(one.h / 8) * 4), to: [one.w, one.h] } : one]
}

/** the words for one. `is` is the thing the way the painter hears it, and side and light are the ones of the place */
export const saidOf = (b: Big, is: string, side: string, light: string, wish: string, people: boolean): string => {
  const none = `${people ? '' : 'no people, '}no words, no letters, no numbers`, what = without(is)
  return b.whole
    ? `One single picture that is filled from edge to edge: ${what}.${wish} Everything in it is there only once. ${light} Painterly pixel art with hard square pixels, dark outlines, rich shading and a lot of small detail everywhere. No frame, no empty edges, ${none}.`
    : `One single thing on an empty background, whole and as big as the picture${/\bfrom (?:\w+ ){0,2}(?:sides?|above|below|front|behind)\b/i.test(what) ? '' : `, seen ${side}`}: ${what}.${wish} The low golden sun is at the upper right: everything facing right has a bright peach and cream edge, the left side falls into teal and navy shade. Highly detailed pixel art with a clean dark outline, crisp square pixels, many shades and a lot of small detail on every part. Nothing else is there, no ground, no shadow under it, ${none}.`
}

/** a picture that was painted half as big, at its real size */
export function doubled(p: { w: number; h: number; rgba: Uint8Array }, [w, h]: [number, number]): { w: number; h: number; rgba: Uint8Array } {
  const rgba = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (Math.min(p.h - 1, y >> 1) * p.w + Math.min(p.w - 1, x >> 1)) * 4; rgba.set(p.rgba.subarray(i, i + 4), (y * w + x) * 4) }
  return { w, h, rgba }
}

/** the scene after a big picture came: everything that shows it stays as big as it was. a picture that's about right stays pixel for pixel */
export function fitted(scene: string, name: string, pic: { w: number; h: number }, most: { w: number; h: number }): string {
  const d = JSON.parse(scene), own = read(scene)
  if (!Array.isArray(d?.things)) return scene
  let any = false
  own.things.forEach((t, i) => {
    if (t.plain || !(t.kind === 'thing' ? t.look === name : t.kind === 'box' && [nameFor(t.name), base(t.name)].includes(name))) return
    const raw = d.things.find((o: { id?: unknown }) => o?.id === t.id) ?? d.things[i], k = Math.min(t.w / pic.w, t.h / pic.h), full = Math.min(most.w / pic.w, most.h / pic.h)
    // the biggest one is what it was painted for, so only a picture the painter couldn't make that big gets pulled
    const near = k / full > 0.9 && full > 0.8 && full < 1.3 ? 1 : Math.round(k * 100) / 100
    if (near === (raw.scale ?? 1)) return
    any = true
    if (near === 1) delete raw.scale
    else raw.scale = Math.max(0.1, near)
  })
  return any ? JSON.stringify(d) : scene
}
