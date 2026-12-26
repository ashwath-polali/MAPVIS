import { describe, expect, it } from 'vitest'
import { answered, asSentence, asThing, ASKS, EMPTY, MOST_TRUE, read, write, type Idea } from '../../src/idea/idea.ts'

const BAND: Idea = {
  about: 'Band', big: 'a golden horn on a round red roof', game: 'Hit every note in time.',
  true: [{ what: 'Jazz Band practices before school starts.', who: 'Mr. Cain' }], host: { name: 'Captain Finn', looks: 'a purple hat', yes: true },
}

describe('idea.json', () => {
  it('comes back the way it was written', () => {
    expect(read(write(BAND))).toEqual(BAND)
    expect(read(write(EMPTY))).toEqual(EMPTY)
    expect(read(write({ ...BAND, host: { ...BAND.host, made: true } })).host.made).toBe(true)
  })

  it('is an empty idea when somebody broke the file', () => {
    for (const file of [null, undefined, '', '{', 'null', '7', '[]', '"hi"', '{"true": "no", "host": null, "about": 5}']) expect(read(file)).toEqual(EMPTY)
  })

  it('keeps what it can read and leaves the rest', () => {
    const got = read('{"about": "Band", "big": 3, "true": [null, "x", {"what": "A tuba"}, {"who": 4}], "host": {"name": "Mr. Cain", "yes": "no"}}')
    expect(got).toEqual({ ...EMPTY, about: 'Band', true: [{ what: 'A tuba', who: '' }], host: { name: 'Mr. Cain', looks: '', yes: false } })
  })

  it('never gets longer than the page can show', () => {
    const got = read(JSON.stringify({ about: 'x'.repeat(999), true: Array.from({ length: 50 }, (_, i) => ({ what: `thing ${i}`, who: '' })) }))
    expect(got.about.length).toBeLessThan(100)
    expect(got.true.length).toBe(MOST_TRUE)
  })

  it('is written without spaces at the ends and without empty lines', () => {
    const got = read(write({ ...BAND, about: '  Band ', true: [{ what: ' ', who: '' }, ...BAND.true, { what: '', who: '' }] }))
    expect(got).toEqual(BAND)
  })
})

describe('the answers', () => {
  it('count as soon as there are words in them', () => {
    for (const ask of ASKS) expect([answered(EMPTY, ask), answered(BAND, ask)]).toEqual([false, true])
    expect(answered({ ...EMPTY, big: '   ' }, 'big')).toBe(false)
    expect(answered({ ...EMPTY, true: [{ what: '', who: 'Mr. Cain' }] }, 'true')).toBe(false)
  })

  it('fit behind "From far away you see"', () => {
    for (const s of ['A giant pot', 'It’s a giant pot.', "it's a giant pot!", 'There is a giant pot', 'the giant thing is a giant pot']) expect(asThing(s)).toBe('a giant pot')
    expect(asThing('Thor made of ice')).toBe('Thor made of ice')
    expect(asThing('BLHS in letters as big as trees')).toBe('BLHS in letters as big as trees')
    expect(asThing('')).toBe('')
  })

  it('turn into whole sentences', () => {
    expect(asSentence('hit every note in time')).toBe('Hit every note in time.')
    expect(asSentence(' Can you hit every note? ')).toBe('Can you hit every note?')
    expect(asSentence('')).toBe('')
  })
})
