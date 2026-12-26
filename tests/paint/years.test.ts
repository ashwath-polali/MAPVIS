import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import type { Job, Review } from '../../server/client.ts'
import type { Scene } from '../../src/finish/code/files.ts'
import { read as scene } from '../../src/finish/game/kept.ts'
import { headOver, inFiles, keyOf, lacksIn, more, perYear, undrawn, withYears } from '../../src/paint/cards.ts'
import { needs } from '../../src/paint/ofgame.ts'
import { forYear, next, where, type Now } from '../../src/paint/where.ts'
import { body, PARTS, put, read } from '../../src/paint/words.ts'
import { inYear, later, whose } from '../../src/paint/years.ts'

const culinary = readFileSync(path.join(import.meta.dirname, 'real/culinary-arts/paint.txt'), 'utf8').replace(/\r/g, '')
const HALL = 'A long market hall with a floor of gray stone. At the back stands a wide counter with a green roof over it, and three paper lanterns hang from the dark beams.'
const TWO = put(put(culinary, 'GAME', HALL, 2), 'THINGS', 'cash box: a small green cash box with a brass lock\nfish crate: a wooden crate full of silver fish', 2)

describe('the names of a later year', () => {
  it('year 1 keeps the ones it always had', () => {
    expect(['art/stage.png', 'tool/stage.json', 'game'].map((n) => inYear(n, 1))).toEqual(['art/stage.png', 'tool/stage.json', 'game'])
    expect(['art/stage.png', 'tool/stage.json', 'game', 'GAME'].map((n) => inYear(n, 2))).toEqual(['art/stage-2.png', 'tool/stage-2.json', 'game-2', 'GAME-2'])
    expect([undefined, 0, 5, '2', 2.5].map((y) => inYear('stage', y as number))).toEqual(Array(5).fill('stage'))
    expect([1, 2, 4, 5, '3', null].map(later)).toEqual([undefined, 2, 4, undefined, undefined, undefined])
  })
  it('and they lead back to the year', () => {
    expect(whose('game-2')).toEqual({ name: 'game', year: 2 })
    expect(whose('things-4')).toEqual({ name: 'things', year: 4 })
    for (const n of ['game', 'island', 'host-2', 'game-5', 'moves soup_pot-2']) expect(whose(n)).toEqual({ name: n })
  })
})

describe('the words of a later year', () => {
  it('stand right behind the ones of year 1, and those stay what they were', () => {
    expect(TWO.split('\n').filter((l) => /^[A-Z]+( \d)?$/.test(l))).toEqual(PARTS.flatMap((p) => (body(culinary, p) || culinary.includes(`${p}\n`) ? [p, ...(p === 'GAME' || p === 'THINGS' ? [`${p} 2`] : [])] : [])))
    const was = read(culinary), now = read(TWO)
    expect({ ...now, others: undefined }).toEqual({ ...was, others: undefined })
    expect(now.others!.map((t) => t.name)).toEqual(['cash_box', 'fish_crate'])
    for (const p of PARTS) expect(body(TWO, p)).toBe(body(culinary, p))
  })
  it('get read with their year, and everything that has no years is the same', () => {
    const two = read(TWO, [], [], 2)
    expect(two.text.GAME).toBe(HALL)
    expect(two.things.map((t) => t.name)).toEqual(['cash_box', 'fish_crate'])
    expect(two.faults.GAME ?? two.faults.THINGS).toBeUndefined()
    expect(two.text.HOST).toBe(read(culinary).text.HOST)
    // nobody wrote anything for year 3 yet
    expect(read(TWO, [], [], 3)).toMatchObject({ things: [], faults: { GAME: [{}], THINGS: [{}] } })
  })
  it('go away with their heading, and the file is the old one again', () => {
    expect(put(put(TWO, 'GAME', '', 2), 'THINGS', ' ', 2).trimEnd()).toBe(culinary.trimEnd())
    expect(put(culinary, 'GAME', '', 2)).toBe(culinary)
  })
  it('never stand there without the heading the game knows', () => {
    expect(put('ISLAND\nA high island.\n', 'THINGS', 'cash box: a green cash box', 3)).toBe('ISLAND\nA high island.\n\nTHINGS\n\nTHINGS 3\ncash box: a green cash box\n')
  })
  it('a name is one picture in all years, and a thing of any year can move', () => {
    const first = read(culinary).things[0].name.replaceAll('_', ' ')
    expect(read(put(TWO, 'THINGS', `${first}: another one of these with a blue ribbon`, 2), [], [], 2).faults.THINGS?.[0].say).toContain('Year 1 has one called')
    expect(read(put(TWO, 'MOVES', 'cash box, open: its lid jumps open and coins shine in it'), [], ['cash_box']).faults.MOVES).toBeUndefined()
    expect(read(put(culinary, 'MOVES', 'cash box, open: its lid jumps open and coins shine in it'), [], []).faults.MOVES).toHaveLength(1)
  })
})

describe('where a painting of a later year is', () => {
  const review = { id: 'r1', what: 'paint', answer: 'yes', answeredBy: null, words: '', tries: 1, notes: [] } as unknown as Review
  const job = (more: Partial<Job>): Job => ({ id: 'j1', what: 'game', state: 'done', there: [1, 1], review: 'r1', from: {}, pictures: [], ...more }) as Job
  const files = { 'drafts/stage-guide.png': 'g1', 'drafts/stage-guide-2.png': 'g2' }
  const now = (year: number | undefined, more: Partial<Now> = {}): Now => forYear({ words: TWO, part: 'GAME', kinds: ['game'], stage: files[inYear('drafts/stage-guide.png', year) as keyof typeof files], drawn: true, group: true, jobs: [], notes: {}, wishes: false, review, asked: { id: 'r1', words: TWO, stage: 'g1', guides: files }, ...more }, year)

  it('is its own, whatever year 1 has', () => {
    const jobs = [job({ id: 'a' }), job({ id: 'b', year: 2, state: 'painting' })]
    expect([undefined, 2].map((y) => where(now(y, { jobs })))).toEqual(['here', 'painting'])
    const notes = { kept: { game: 'a', 'game-2': 'c' } } as Now['notes']
    expect(where(now(undefined, { jobs, notes }))).toBe('kept')
    expect(where(now(2, { jobs: [jobs[0], job({ id: 'c', year: 2 })], notes }))).toBe('kept')
    expect(where(now(2, { jobs: [jobs[0]], notes: { kept: { game: 'a' } } }))).toBe('ready')
  })
  it('has its own tries', () => {
    const jobs = [job({ id: 'a' })]
    expect(next(now(undefined, { jobs })).tries).toBe(0)
    expect(next(now(2, { jobs })).tries).toBe(1)
  })
  it('needs a yes to its own words and its own drawing', () => {
    expect(where(now(2))).toBe('ready')
    expect(where(now(2, { stage: 'g3' }))).toBe('words')
    expect(where(now(2, { words: put(TWO, 'GAME', `${HALL} A cat sleeps on it.`, 2) }))).toBe('words')
    // and nobody has to ask for year 1 again because of that
    expect(where(now(undefined, { words: put(TWO, 'GAME', `${HALL} A cat sleeps on it.`, 2) }))).toBe('ready')
    expect(where(now(undefined, { asked: { id: 'r1', words: TWO, stage: 'g1' } }))).toBe('ready')
  })
})

describe('the cards on the left', () => {
  const ALL = PARTS.map((part) => ({ part, name: part[0] + part.slice(1).toLowerCase() })), box = (id: string, name: string) => ({ id, kind: 'box', name, x: 100, y: 200, w: 40, h: 36, color: '#2f918b' })
  const of = (year: number, more: object, ...things: object[]): Scene => ({ year, kept: scene(JSON.stringify({ things, ...more })) }), words = (file: string) => perYear((y) => read(file, [], [], y))
  const ONE = [of(1, {}, box('t1', 'pan')), of(2, {}, box('t1', 'pan')), of(3, { scene: 'market' })]

  it('stay the way they are as long as all years look the same', () => {
    const cards = withYears(ALL, more(ONE, [], words(culinary)))
    expect(cards).toBe(ALL)
    expect(ALL.map((_, i) => headOver(cards, i)).join('')).toBe('')
  })
  it('a year with a place of its own or something new in it gets its own ones', () => {
    const scenes = [of(1, {}, box('t1', 'pan')), of(2, { stage: 2 }, box('t1', 'pan'), box('t2', 'cash box')), of(3, {}, box('t1', 'fish crate')), of(4, { stage: 4, scene: 'deck' })], cards = withYears(ALL, more(scenes, [], words(culinary)))
    expect(cards.map(keyOf)).toEqual(['ISLAND', 'GAME', 'THINGS', 'GAME-2', 'THINGS-2', 'THINGS-3', 'MOVES', 'HOST', 'COVER', 'TROPHY'])
    expect(cards.map((_, i) => headOver(cards, i))).toEqual(['', 'Year 1', '', 'Year 2', '', 'Year 3', 'All years', '', '', ''])
    expect(cards.slice(1, 6).map((x) => x.name)).toEqual(['Game, Year 1', 'Things, Year 1', 'Game, Year 2', 'Things, Year 2', 'Things, Year 3'])
    // the painted ones are gone from the list, and their card is there as long as somebody has words for them
    expect(more(scenes.slice(0, 2), ['pan', 'cash_box'], words(culinary))).toEqual([{ year: 2, part: 'GAME' }])
    expect(more(scenes.slice(0, 2), ['pan', 'cash_box', 'fish_crate'], words(TWO)).map(keyOf)).toEqual(['GAME-2', 'THINGS-2'])
    // the one somebody has open doesn't close under his hands
    expect(more(ONE, [], words(culinary), 'THINGS-2').map(keyOf)).toEqual(['THINGS-2'])
  })
  it('a thing stands on one list, and that is the one of the first year with it in it', () => {
    const scenes = [of(1, {}, box('t1', 'pan')), of(2, {}, box('t1', 'pan'), box('t2', 'cash box')), of(3, {}, box('t1', 'cash box'), box('t2', 'kite'))], on = (y: number, file = '') => lacksIn(scenes, y, scenes[y - 1].kept, [], read(file, [], [], y)).map((n) => n.name)
    expect([1, 2, 3].map((y) => on(y))).toEqual([['pan'], ['cash box'], ['kite']])
    // it has its words somewhere else already
    expect(on(3, 'THINGS\nkite: a red kite with a long tail\n')).toEqual([])
    // and on an island with one year it's the same list as before
    expect(lacksIn(scenes.slice(0, 1), undefined, scenes[0].kept, [], read(culinary))).toEqual(needs(scenes[0].kept, []))
  })
  it('a painting takes the place of a drawing in every year, and goes into the file of its own', () => {
    const scenes = [of(1, { drawn: ['pan'] }), of(2, { drawn: ['pan', 'kite'] }), of(3, {})]
    expect(undrawn(scenes, ['pan']).map((s) => [s.year, s.kept.drawn])).toEqual([[1, undefined], [2, ['kite']]])
    expect(undrawn(scenes, ['bench'])).toEqual([])
    expect(inFiles({ 'art/stage.png': 1 }, 2)).toEqual({ 'art/stage-2.png': 1 })
    expect(inFiles({ 'art/stage.png': 1, 'art/pan.png': 2 })).toEqual({ 'art/stage.png': 1, 'art/pan.png': 2 })
    expect(inFiles({ 'art/pan.png': 2 }, 2)).toEqual({ 'art/pan.png': 2 })
  })
})
