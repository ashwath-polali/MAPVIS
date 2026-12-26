import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { Cant, costs, editOrder, orders, PRICE, styleOrder, wanted, type Kind } from '../../src/paint/orders.ts'
import { onto, png } from '../../server/png.ts'
import { read } from '../../src/paint/words.ts'

// real/requests.json is what npm run paint sent, written down by record.mjs. ours have to be the same, letter by letter.
// the pictures of the game aren't in this repo. a computer that has them (record.mjs puts them there) holds every byte next to each other, and the others everything but the pictures

type Real = { what: Kind | 'style'; round: number; wish?: string; paid?: number; route: string; part?: string; person?: string; seed?: number; bytes: number; sha: string; shape: string; says: string; long?: number }
const REAL = path.join(import.meta.dirname, 'real'), PICTURES = path.join(REAL, 'pictures'), all_ = fs.existsSync(PICTURES), real: Record<string, Real[]> = JSON.parse(fs.readFileSync(path.join(REAL, 'requests.json'), 'utf8'))
const SIZES: Record<string, [number, number]> = { island: [512, 512], evening: [400, 224], sea: [512, 512], place: [688, 384] }
const gray = (w: number, h: number) => png({ w, h, rgba: new Uint8Array(w * h * 4) })
const ours = (name: string) => (all_ ? fs.readFileSync(path.join(PICTURES, 'style', `${name}.png`)) : gray(...SIZES[name] ?? [64, 64]))
const sha = (b: string) => createHash('sha256').update(b).digest('hex')
const print = (b: object) => (all_ ? sha(JSON.stringify(b)) : sha(JSON.stringify(b, (k, v) => (k === 'base64' ? '' : v)))), theirPrint = (r: Real) => (all_ ? r.sha : r.shape)

describe.each(Object.entries(real))('%s', (name, all) => {
  const at = (n: string) => path.join(REAL, name, n)
  const file = (n: string) => { const host = /host\//.test(n), f = host ? path.join(PICTURES, name, n.replace(/^drafts\//, '')) : at(n.replace(/^drafts\//, '')); return host && !all_ ? gray(80, 80) : fs.existsSync(f) ? fs.readFileSync(f) : null }
  const words = read(fs.readFileSync(at('paint.txt'), 'utf8')), plan = JSON.parse(fs.readFileSync(at('plan.json'), 'utf8'))

  it('has nothing wrong in its words', () => expect(words.faults).toEqual({}))

  // of some islands only the paintings are written down that get asked for in a way of their own
  for (const what of (Object.keys(PRICE) as Kind[]).filter((k) => all.some((r) => r.what === k))) for (const round of [1, 2]) {
    it(`${what}${round > 1 ? ' once more with a wish' : ''} is the request npm run paint sends`, () => {
      const theirs = all.filter((r) => r.what === what && r.round === round), wish = theirs[0].wish
      const mine = () => orders(what, { words, plan, wish, round, file, ours, person: theirs[0].person, onto })
      // npm run paint stops there, and here the words of an island get shorter by themselves
      if (theirs[0].long && what === 'island') return expect([...(mine()[0].body as { description: string }).description].length).toBeLessThanOrEqual(2000)
      if (theirs[0].long) return expect(mine).toThrow(`${theirs[0].long} letters too long`)
      const sent = mine().map((o) => ({ route: o.route, says: o.body.description, print: print(o.body) }))
      expect(sent.map((o) => o.says)).toEqual(theirs.map((t) => t.says).sort((a, b) => sent.findIndex((o) => o.says === a) - sent.findIndex((o) => o.says === b)))
      expect(sent.map((o) => o.print).sort()).toEqual(theirs.map(theirPrint).sort())
      const paid = mine().reduce((n, o) => n + o.price, 0), style = all.some((r) => r.what === 'style' && r.round === round) && what === 'host' ? 0.25 : 0
      expect([paid + style, costs(what, words.things)]).toEqual([theirs[0].paid, paid])
    })
  }
})

it('shows PixelLab our person the same way', () => {
  const o = styleOrder(ours), theirs = Object.values(real).flat().find((r) => r.what === 'style')!
  expect([o.route, print(o.body)]).toEqual([theirs.route, theirPrint(theirs)])
})

it('turns a complaint into something a painter can do', () => {
  expect(wanted('the pot is way too small')).toBe('Very important: the pot is much bigger.')
  expect(wanted('the roof looks like a hat')).toBe('Very important, because an earlier try got this wrong: the roof looks like a hat. Paint it right this time.')
  expect(editOrder(ours('evening'), 'too dark').body.description).toMatch(/^Much brighter\. Keep everything else/)
})

it('says no when something is missing', () => {
  const words = read('')
  for (const kind of ['island', 'game', 'things', 'breathing', 'busy'] as const) expect(() => orders(kind, { words, file: () => null, ours, onto })).toThrow(Cant)
})

describe('an island where nobody laid a floor', () => {
  const words = read('ISLAND\nA beach. In the middle stands a giant wave.\n'), file = () => gray(600, 432)
  const ask = (blocks: object[]) => orders('island', { words, plan: { blocks: blocks as never }, file, ours, onto })[0].body as { description: string; reference_images: { usage_description: string }[] }
  const beach = [{ kind: 'land', top: 'sand' }, { kind: 'hill' }, { kind: 'path' }, { kind: 'tree', of: 'palm' }, { kind: 'tree', of: 'palm' }, { kind: 'barrel' }, { kind: 'model', name: 'a giant wave made of stone, curling over the beach', parts: [{ shape: 'ball' }] }]

  it('gets words about its own ground and none about stone slabs', () => {
    const b = ask(beach)
    expect(b.description).toContain('The sand is real sand with soft ripples, shells and tufts of beach grass, and the grass is thick and soft with little flowers in it. The paths are worn smooth')
    expect(b.description).not.toMatch(/slabs|plain .*box/)
    expect(b.reference_images[0].usage_description).toContain('Hills, paths, trees, barrels, giant wave stay in the same place')
    expect(b.reference_images[0].usage_description).toMatch(/Its plain sand, lawns, cliffs, palm trees, paths, barrels and walls are only placeholders/)
    expect(ask([...beach, { kind: 'plaza' }]).description).toContain('big slabs in one flat color')
  })

  it('says that the cliffs have ledges already, and not when somebody turned that off', () => {
    const says = (edges?: 'bare') => orders('island', { words, plan: { blocks: beach, ...(edges ? { edges } : {}) } as never, file, ours, onto })[0].body.description as string
    expect(says()).toContain('broken into ledges with roots and grass hanging over their edges')
    expect(says('bare')).not.toContain('broken into ledges')
  })

  it('says which thing is still a box, and never gets longer than the painter reads', () => {
    const rack = { kind: 'model', name: 'wooden rack with five surfboards', says: true, parts: [{ shape: 'box', color: 'grey' }] }
    expect(ask([...beach, rack]).description).toContain('The plain grey box is the wooden rack with five surfboards.')
    const long = (n: number) => orders('island', { words: read(`ISLAND\n${'A beach with sand. '.repeat(n)}\n`), plan: { blocks: [...beach, rack] as never }, file, ours, onto })[0].body.description as string
    for (const n of [30, 40, 50, 55, 60]) expect([...long(n)].length).toBeLessThanOrEqual(2000)
    expect(long(60)).toContain('The cliffs are real rock')
    expect(() => long(90)).toThrow(/letters too long/)
    for (const r of ask([...beach, rack, ...Array.from({ length: 30 }, (_, i) => ({ kind: 'model', name: `very long name of a thing number ${i}` }))]).reference_images) expect(r.usage_description.length).toBeLessThanOrEqual(500)
  })
})

describe('a sheet of things', () => {
  type Sheet = { description: string; view: string; item_descriptions: string[]; size: number }
  const sheet = (things: string, game = 'A room seen from the front and a little from above.', only?: string[]) => orders('things', { words: read(`GAME\n${game}\n\nTHINGS\n${things}\n`), file: () => null, ours, onto, only })[0].body as Sheet

  it('is seen from the side when its things say so, also when the place is seen from above', () => {
    expect(sheet('buoy: a red buoy, seen from the side\nfin: a gray fin, seen from the side')).toMatchObject({ view: 'sidescroller', description: expect.stringContaining('seen straight from the side') })
    expect(sheet('buoy: a red buoy, seen from the side\nfin: a gray fin')).toMatchObject({ view: 'top-down', description: expect.stringContaining('a little from above') })
    expect(sheet('pan: an iron pan, seen from above', 'A wall seen from the front.')).toMatchObject({ view: 'top-down' })
  })

  it('has long things level, when they lie', () => {
    const level = 'level from the left edge to the right edge'
    const board = sheet('board: a short white surfboard with an orange stripe, seen straight from the side, the nose points to the right')
    expect(board.item_descriptions[0]).toMatch(/points to the right$/)
    const named = sheet('surfboard: a short white one with an orange stripe, the nose points to the right')
    expect(named.item_descriptions[0]).toMatch(/points to the right, lying flat and level$/)
    expect(named.description).toContain(level)
    expect(sheet('surfboard: a short white one, lying flat').item_descriptions[0]).toMatch(/lying flat$/)
    expect(sheet('sword: a silver sword standing straight up').description).not.toContain(level)
    expect(sheet('pan: an iron pan with a handle').description).not.toContain(level)
  })

  it('has only the things that somebody was not happy with the second time', () => {
    const two = sheet('buoy: a red buoy\nfin: a gray fin\nboard: a white board', undefined, ['fin', 'board', 'whale'])
    expect(new Set(two.item_descriptions)).toEqual(new Set(['a gray fin', 'a white board']))
    expect(() => sheet('buoy: a red buoy', undefined, ['whale'])).toThrow(/nothing to paint/)
  })
})

it('tells the painter the name of a thing that forgot to say it', () => {
  const sheet = (t: string) => orders('things', { words: read(`THINGS\n${t}\n`), file: () => null, ours, onto })[0].body.item_descriptions as string[]
  expect(sheet('storm cloud: big, dark gray and heavy, flat at the bottom')[0]).toBe('a storm cloud, big, dark gray and heavy, flat at the bottom')
  expect(sheet('surfboard: a short white surfboard with an orange stripe')[0]).toBe('a short white surfboard with an orange stripe')
  expect(sheet('mess: a black iron pan full of brown crumbs')[0]).toBe('a black iron pan full of brown crumbs')
})
it('the painter hears how many squares the board of the game has and what lies on its floor', () => {
  const words = read('GAME\nA hall with a high window.\n\nTHINGS\ngrass tile: a square of short grass\nking: a white chess king\n'), lies = (kept: object | null) => (orders('game', { words, file: (n) => (n === 'tool/stage.json' ? kept && Buffer.from(JSON.stringify(kept)) : gray(640, 360)), ours, onto })[0].body as { description: string }).description
  const both = lies({ v: 2, grid: { across: 8, down: 6, colors: ['#eeeeee', '#222222'] }, ground: { look: 'grass_tile' } })
  expect(both).toContain('exactly 8 by 6 squares')
  expect(both).toContain('laid with grass tile')
  expect(both).toMatch(/no king/)
  expect(both).not.toMatch(/no grass tile/)
  // squares without colors only help him build, nobody sees them
  expect(lies({ v: 2, grid: { across: 8, down: 6 } })).not.toContain('squares')
  expect(lies(null)).toContain('no grass tile')
})
