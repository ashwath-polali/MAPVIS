import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { idea, isFigure, moveIdea, noFigures } from '../../src/paint/lessons.ts'
import { ends, type How } from '../../src/paint/moves.ts'
import { cant, PARTS, put } from '../../src/paint/words.ts'


const REAL = path.join(import.meta.dirname, 'real'), islands = fs.readdirSync(REAL).filter((d) => fs.existsSync(path.join(REAL, d, 'paint.txt'))), text = (d: string) => fs.readFileSync(path.join(REAL, d, 'paint.txt'), 'utf8')
const hint = (part: (typeof PARTS)[number], words: string) => idea(part, put('', part, words))

describe('a long thing', () => {
  it('has to say how it lies, because it comes back slanted when nobody says anything', () => {
    expect(hint('THINGS', 'surfboard: a short white one with an orange stripe')?.say).toBe('Say if the surfboard lies flat or stands up.')
    expect(hint('THINGS', 'skis: two red skis')?.say).toBe('Say if the skis lie flat or stand up.')
    for (const said of ['surfboard: a short white one, lying flat', 'surfboard: a short white one, the nose points to the right', 'spoon: a wooden spoon standing in a cup', 'pan: a flat iron pan', 'blackboard: a green blackboard with chalk on it']) expect(hint('THINGS', said)).toBeNull()
  })
})

describe('a hint for the words', () => {
  it('has nothing to say about islands that are finished, except where it went wrong there too', () => {
    const all = islands.flatMap((d) => PARTS.flatMap((p) => { const h = idea(p, text(d)); return h ? [`${d} ${p}: ${h.word ?? h.say}`] : [] }))
    // the first two have the words of our example, and nobody told it about steam yet. the knife did come back slanted
    expect(all).toEqual(['at-night ISLAND: steam', 'at-night THINGS: knife', 'bandstand-1 ISLAND: steam', 'bandstand-1 THINGS: knife', 'culinary-arts ISLAND: steaming', 'culinary-arts THINGS: raw_ceviche', 'drama-club THINGS: card_ropes', 'football ISLAND: firs, nearly black', 'football GAME: firs, nearly black'])
  })

  it.each([
    ['ISLAND', 'A red house with smoke over it.', 'smoke', 'A red house with a chimney.'],
    ['ISLAND', 'Black firs stand all around.', 'Black firs', 'Dark green firs stand all around.'],
    ['ISLAND', 'A stand with bright blue walls.', 'bright blue', 'A stand with teal walls.'],
    ['ISLAND', 'A big horn lies on the roof.', 'horn', 'A big horn lies on the roof. It is shiny brass.'],
    ['COVER', 'A stage and many fans in front of it.', 'fans', 'A stage and many empty seats in front of it.'],
    ['COVER', 'A pot in front of an orange sky.', 'sky', 'A pot full of soup.'],
    ['THINGS', 'team: three players in red shirts', 'players', 'runner: a player in a red shirt'],
    ['THINGS', 'mouse: a small gray mouse', 'mouse', 'mouse: a small gray computer mouse'],
    ['THINGS', 'toaster: a steel toaster with a lever\nfull toaster: a steel toaster with two slices in it', 'full toaster', 'toaster: a steel toaster with a lever, seen from the side\nfull toaster: a steel toaster with two slices in it, seen from the side'],
  ] as const)('%s: %s', (part, wrong, word, right) => {
    expect(hint(part, wrong)?.word).toBe(word)
    expect(hint(part, right)).toBeNull()
  })

  it('about the floor puts the sentence in with one click', () => {
    const place = 'A big gym with windows at the back. The floor is light wood.', h = hint('GAME', place)
    expect(h?.add).toBeTruthy()
    expect(hint('GAME', `${place} ${h!.add}`)).toBeNull()
  })

  it('knows a room without sun and a night, where no window has to let the evening in', () => {
    expect(hint('GAME', 'A big hall. The floor is even and empty.')?.say).toContain('window')
    for (const dark of ['There is no sun in here, only lamps.', 'It is late at night.']) expect(hint('GAME', `A big hall. The floor is even and empty. ${dark}`)).toBeNull()
  })

  it('keeps crowds out of a place, and says what to ask for instead', () => {
    expect(cant('GAME', 'a gym with a big crowd')).toEqual({ say: 'Crowds come out broken. Ask for empty seats.', word: 'crowd' })
    expect(cant('GAME', 'a gym with two boys')?.say).toBe('Leave people out. They walk in later.')
    expect(cant('GAME', 'a gym with long rows of empty seats')).toBeNull()
  })

  it('is one line on the page', () => {
    const said = [...fs.readFileSync(path.join(import.meta.dirname, '../../src/paint/lessons.ts'), 'utf8').matchAll(/say: (?:"([^"]+)"|'([^']+)')/g)].map((m) => m[1] ?? m[2])
    expect(said.length).toBeGreaterThan(8)
    for (const s of said) expect(s.length, s).toBeLessThanOrEqual(52)
  })
})

describe('a hint for a move', () => {
  const say = (does: string, how: How = 'once', look = '') => moveIdea({ does, how, look })?.say
  it("knows what can't go back by itself, and wants to hear what's left of it", () => {
    expect(say('bursts into a cloud of candy')).toBe("That doesn't go back by itself. Take Stays.")
    expect(say('melts slowly', 'stays')).toBe("Say what's left at the end.")
    expect(say('melts until only a small puddle is left', 'stays')).toBeUndefined()
    expect(say('swings to the left and to the right')).toBeUndefined()
  })
  it('wants one thing at a time, and what the button for the end wrote is none of them', () => {
    expect(say('opens its lid, then shakes and then closes it')).toBe('One thing at a time, or it does half of each.')
    const star = 'star, burst: swells up and bursts into a cloud of small bits of colorful paper and candy, and only the golden ring at the top is left'
    expect(say(ends(star, 'stays').split(': ')[1], 'stays')).toBeUndefined()
  })
  it("says who moves a thing around, and lets somebody run who has legs", () => {
    expect(say('runs to the right')).toBe('It stays in its place. Python moves it around.')
    expect(say('runs on the spot', 'again')).toBeUndefined()
    expect(say('runs to the right', 'again', 'a girl in a red shirt')).toBeUndefined()
  })
})

it('knows what a flat drawing makes flat', () => {
  for (const n of ['panther', 'big dragon', 'Panther mural', 'statue']) expect(isFigure(n), n).toBe(true)
  const box = (name?: string) => ({ kind: 'box' as const, x: 1, y: 1, w: 9, h: 9, color: '#fff', name }), stage = { line: 168, wall: '#fff', floor: '#000', shapes: [box('counter'), box('panther mural'), box()] }
  expect(noFigures(stage).shapes.map((s) => s.name)).toEqual(['counter', undefined])
  for (const n of ['shelf', 'dog house', 'fish tank', 'bear rug', undefined]) expect(isFigure(n), n).toBe(false)
})
