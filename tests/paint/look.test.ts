// the words come from what somebody really sees. the three islands are the ones where they were wrong
import fs from 'node:fs'
import path from 'node:path'
import { expect, it } from 'vitest'
import { read } from '../../src/blocks/file.ts'
import type { Plan } from '../../src/blocks/plan.ts'
import type { Idea } from '../../src/paint/first.ts'

class Data { data: Uint8ClampedArray; width: number; height: number; constructor(a: number | Uint8ClampedArray, b: number, c?: number) { if (typeof a === 'number') { this.data = new Uint8ClampedArray(a * b * 4); this.width = a; this.height = b } else { this.data = a; this.width = b; this.height = c! } } }
;(globalThis as { ImageData?: unknown }).ImageData ??= Data
const { drawn } = await import('../../src/paint/pics.ts'), { drawnSaid, giants, letter, looks, wanted } = await import('../../src/paint/look.ts'), { orders } = await import('../../src/paint/orders.ts'), { put, read: words } = await import('../../src/paint/words.ts')

const student = (name: string) => { const { plan, idea } = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'students', `${name}.json`), 'utf8')) as { plan: Plan; idea: Idea }, now = read(JSON.stringify(plan)); return { plan: now, idea, pic: drawn(now) } }
const png = new Uint8Array(40)
new DataView(png.buffer).setUint32(16, 512)
new DataView(png.buffer).setUint32(20, 512)
/** everything the painter reads about it */
const sent = (plan: Plan, text: string) => String(orders('island', { words: words(put('', 'ISLAND', text)), plan: { ...plan, exact: true } as never, file: () => png as never, ours: () => png as never } as never)[0].body.description)

it('the trout is first and has its own colors, and nothing on the picture is missing', { timeout: 60000 }, () => {
  const { plan, idea, pic } = student('fishing'), t = letter(plan, idea, pic)
  expect(t).toMatch(/^A green island about fishing\. [^.]*\btrout as long as the island jumping out of a mountain lake\. It is olive green\b/)
  for (const w of ['mountain with snow on its top', 'lies a lake', 'crooked pier', 'boat house', 'waterwheel', 'rowboat', 'old boot']) expect(t).toContain(w)
  expect(t).not.toMatch(/two reeds|a pool|lamp post|There is only one/)
  expect([...sent(plan, t)].length).toBeLessThan(1960)
})

it('a king that lies there lies there, and a floor of squares is a chess board with cracks and moss', { timeout: 60000 }, () => {
  const { plan, idea, pic } = student('chess'), t = letter(plan, idea, pic), all = sent(plan, t)
  expect(t).toMatch(/lies a fallen king as tall as a tower/)
  expect(t).toMatch(/a chess board of 8 by 8 squares/)
  expect(t).toMatch(/cracks and green moss/)
  expect(t).toMatch(/pale stone island/)
  for (const w of [/green island/, /stands? (a|the) (white|fallen) king/, /an open square/, /ivy on it/]) expect(t).not.toMatch(w)
  expect(all).not.toMatch(/stay calm|no cracks|moonlight|grass/)
  // everything is in it once
  for (const w of ['white knight', 'black rook', 'fallen king']) expect(t.split(w).length - 1, w).toBe(1)
})

it('whole things and never their parts, and a hole is no thing', { timeout: 60000 }, () => {
  const { plan, idea, pic } = student('synth'), t = letter(plan, idea, pic), all = sent(plan, t)
  expect(t).toMatch(/In front on the right [a-z]+ a giant synth keyboard that is the pier/)
  expect(t).toMatch(/14 white keys and ten black keys/)
  expect(t).toMatch(/patch cables in (?=.*pink)(?=.*teal)(?=.*(gold|yellow))/)
  for (const w of [/green island/, /grass/, /scoop/i, /dish post/, /wood side/, /white key \d/i, /lawn/]) expect(all).not.toMatch(w)
  expect(giants(plan, pic, idea).map((g) => g.is?.name)).toEqual(['keyboard pier'])
  expect(looks(plan, pic, idea).every((s) => s.px >= 150)).toBe(true)
})

it('three things with commas between them are three things', () => {
  expect(wanted('A white knight, a black rook and a fallen king, all as tall as towers')).toEqual(['A white knight as tall as a tower', 'a black rook as tall as a tower', 'a fallen king as tall as a tower'])
  expect(wanted('A giant synth keyboard that is the pier, so you walk in on the keys')).toHaveLength(1)
  expect(drawnSaid({ kind: 'patch', art: { top: { colors: ['#2a2036', '#5c8c44'] } } } as never)).toBe('dark cracks and green moss in it')
})

const READS: Record<string, [is: RegExp, never: RegExp]> = {
  lawn: [/green island[\s\S]*the grass is thick|green island[\s\S]*The grass is thick/, /lava|snow lies/], snow: [/snowy island[\s\S]*snow lies soft/i, /grass|green island/], lava: [/lava rock island[\s\S]*dark cracked lava rock/i, /grass|green island|lawn/],
  sand: [/sandy island[\s\S]*sand is real sand/i, /the grass is|green island|lawn/], stone: [/pale stone island[\s\S]*paving is old and worn/i, /the grass is|green island|lawn/], jungle: [/jungle island[\s\S]*moss is deep/i, /the grass is|green island|lawn/],
}
for (const [nature, [is, never]] of Object.entries(READS)) it(`an island out of ${nature} is one in every sentence`, { timeout: 30000 }, () => {
  const plan = read(JSON.stringify({ id: 'x', name: 'x', nature, blocks: [{ kind: 'land', h: 6, shape: [[-12, -12], [12, -12], [12, 12], [-12, 12]] }, { kind: 'model', name: 'Giant tuba', at: [0, 0], parts: [{ shape: 'tube', at: [0, 0, 0], size: [6, 6, 10], color: '#d9a441' }] }] })), all = sent(plan, letter(plan, { about: 'music', big: 'a giant tuba' }, drawn(plan)))
  expect(all).toMatch(is)
  expect(all).not.toMatch(never)
  expect(all).toMatch(/a giant tuba/)
})
