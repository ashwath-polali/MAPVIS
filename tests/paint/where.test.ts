import { describe, expect, it } from 'vitest'
import type { Job, Review } from '../../server/client.ts'
import { drawing, next, where, type Now } from '../../src/paint/where.ts'

const WORDS = 'ISLAND\nA high green island with a round bandstand on the left and a waterfall at the back. Dark firs stand all around it, and a wooden dock lies in front.\n\nHOST\nA tall band leader in a plum coat with gold buttons. While waiting, he taps his stick on the stand.\n'
const review = (what: Partial<Review> = {}): Review => ({ id: 'r1', what: 'paint', answer: null, answeredBy: null, words: '', tries: 0, notes: [], ...what }) as Review
const job = (what: Partial<Job> = {}): Job => ({ id: 'j1', what: 'island', state: 'done', there: [1, 1], review: 'r1', from: { 'plan.json': { sha: 'p1', url: '' } }, pictures: [], ...what }) as Job
const now = (what: Partial<Now> = {}): Now => ({ words: WORDS, part: 'ISLAND', kinds: ['island'], plan: 'p1', drawn: true, group: true, jobs: [], notes: {}, wishes: false, ...what })
const asked = { id: 'r1', words: WORDS, plan: 'p1' }, yes = review({ answer: 'yes', tries: 2 })

describe('where a painting is', () => {
  it('goes from words to kept', () => {
    expect(where(now({ words: undefined }))).toBe('loads')
    expect(where(now({ drawn: false }))).toBe('empty')
    expect(where(now())).toBe('words')
    expect(where(now({ review: review(), asked }))).toBe('asked')
    expect(where(now({ review: yes, asked }))).toBe('ready')
    expect(where(now({ review: yes, asked, jobs: [job({ state: 'painting' })] }))).toBe('painting')
    expect(where(now({ review: yes, asked, jobs: [job()] }))).toBe('here')
    expect(where(now({ review: yes, asked, jobs: [job()], notes: { kept: { island: 'j1' } } }))).toBe('kept')
  })

  it('a cover that somebody cut out of a painting is there, whatever they asked about its words before', () => {
    const cover = (what: Partial<Now>) => where(now({ part: 'COVER', kinds: ['cover'], had: true, free: true, review: yes, asked, ...what }))
    expect(cover({})).toBe('had')
    expect(cover({ jobs: [job({ what: 'cover', state: 'refused' })] })).toBe('had')
    expect(cover({ jobs: [job({ what: 'cover' })], notes: { aside: ['j1'] } })).toBe('had')
    expect(cover({ jobs: [job({ what: 'cover', state: 'painting' })] })).toBe('painting')
    expect(cover({ jobs: [job({ what: 'cover' })] })).toBe('here')
  })

  it('an island that came in finished is there already, until somebody paints it again', () => {
    expect(where(now({ had: true }))).toBe('had')
    expect(where(now({ had: true, drawn: false }))).toBe('had')
    // also when it's a copy, and what somebody kept there stayed on the first one
    expect(where(now({ had: true, notes: { kept: { island: 'on the other one' } } }))).toBe('had')
    expect(where(now({ had: true, words: undefined }))).toBe('loads')
    expect(where(now({ had: true, review: review(), asked }))).toBe('asked')
    expect(where(now({ had: true, jobs: [job({ state: 'painting' })] }))).toBe('painting')
    expect(where(now({ had: true, jobs: [job()], notes: { kept: { island: 'j1' } } }))).toBe('kept')
  })

  it("somebody who only looks sees what's in the game, and not a try from the way there", () => {
    expect(where(now({ had: true, jobs: [job()], review: yes, asked }))).toBe('here')
    expect(where(now({ had: true, looks: true, jobs: [job()], review: yes, asked }))).toBe('had')
    expect(where(now({ had: true, looks: true, drawn: false, review: yes, asked }))).toBe('had')
    expect(where(now({ had: true, looks: true, words: undefined }))).toBe('loads')
    // and with all of them put aside there's only the one in the game
    expect(where(now({ had: true, jobs: [job()], notes: { aside: ['j1'] }, review: yes, asked }))).toBe('had')
    // nothing painted yet is still nothing
    expect(where(now({ looks: true, drawn: false }))).toBe('empty')
  })

  it('a yes is only good for the words and the drawing that got it', () => {
    const other = WORDS.replace('waterfall', 'tower')
    expect(where(now({ review: yes, asked, words: other }))).toBe('words')
    expect(where(now({ review: yes, asked, plan: 'p2' }))).toBe('words')
    // another space or line doesn't make other words
    expect(where(now({ review: yes, asked, words: WORDS.replace('green island', 'green\nisland ') }))).toBe('ready')
    // and what somebody writes about the person has nothing to do with the island
    expect(where(now({ review: yes, asked, words: WORDS.replace('plum', 'green') }))).toBe('ready')
    expect(where(now({ review: yes, asked, words: WORDS.replace('plum', 'green'), part: 'HOST', kinds: ['host', 'breathing', 'busy', 'face'] }))).toBe('words')
    // the drawing of the island can change without the person having to ask again
    expect(where(now({ review: yes, asked, plan: 'p2', part: 'HOST', kinds: ['host', 'breathing', 'busy', 'face'] }))).toBe('ready')
  })

  it("words that weren't there yet when somebody asked didn't get the yes with the others", () => {
    expect(where(now({ review: yes, asked, part: 'COVER', kinds: ['cover'] }))).toBe('words')
    expect(where(now({ review: review(), asked, part: 'COVER', kinds: ['cover'] }))).toBe('words')
  })

  it('not yet stays until something changed', () => {
    const no = review({ answer: 'not yet', words: 'The lawn looks empty.' })
    expect(where(now({ review: no, asked }))).toBe('no')
    expect(where(now({ review: no, asked, plan: 'p2' }))).toBe('words')
    expect(where(now({ review: no, asked, words: WORDS.replace('waterfall', 'tower') }))).toBe('words')
  })

  it('counts how many paintings the yes was good for, and one that was refused is not one', () => {
    const aside = { aside: ['j1', 'j2'] }
    expect(where(now({ review: yes, asked, jobs: [job()], notes: aside }))).toBe('ready')
    expect(where(now({ review: yes, asked, jobs: [job(), job({ id: 'j2' })], notes: aside }))).toBe('words')
    expect(where(now({ review: yes, asked, jobs: [job(), job({ id: 'j2', state: 'refused' })], notes: aside }))).toBe('ready')
    // each kind has its own tries
    expect(where(now({ review: yes, asked, part: 'HOST', kinds: ['host', 'breathing', 'busy', 'face'], jobs: [job(), job({ id: 'j2' })], notes: aside }))).toBe('ready')
  })

  it('an island that was built on after it got painted stays the way it is, until somebody wants to paint it again', () => {
    const kept = { kept: { island: 'j1' } }
    expect(where(now({ review: yes, asked, jobs: [job()], notes: kept, plan: 'p2' }))).toBe('kept')
    expect(where(now({ review: yes, asked, jobs: [job()], notes: kept, plan: 'p2', wishes: true }))).toBe('words')
    expect(where(now({ review: yes, asked, jobs: [job()], notes: kept, wishes: true }))).toBe('ready')
  })

  it('a try that came to nothing leaves the one from before where it was', () => {
    const n = (what: Partial<Now>) => now({ review: yes, asked, jobs: [job(), job({ id: 'j2', state: 'refused', say: 'There are none left.' })], ...what })
    expect(where(n({}))).toBe('here')
    expect(next(n({}))).toMatchObject({ job: { id: 'j1' }, no: { say: 'There are none left.' } })
    expect(where(n({ notes: { kept: { island: 'j1' } } }))).toBe('kept')
    // somebody who didn't want that one either has nothing yet
    expect(where(n({ notes: { aside: ['j1'] } }))).toBe('ready')
    expect(next(n({ jobs: [job({ state: 'refused' }), job({ id: 'j2' })] })).no).toBeUndefined()
  })

  it('the person comes in four steps, one after the other', () => {
    const kinds: Now['kinds'] = ['host', 'breathing', 'busy', 'face'], host = job({ what: 'host', from: {} }), breath = job({ id: 'j2', what: 'breathing', from: {} })
    const at = (jobs: Job[], kept: object) => where(now({ review: yes, asked, part: 'HOST', kinds, jobs, notes: { kept } }))
    expect(at([host], {})).toBe('here')
    expect(at([host], { host: 'j1' })).toBe('ready')
    expect(at([host, breath], { host: 'j1' })).toBe('here')
    expect(at([host, breath], { host: 'j1', breathing: 'j2' })).toBe('ready')
    expect(at([host, breath, job({ id: 'j3', what: 'busy' }), job({ id: 'j4', what: 'face' })], { host: 'j1', breathing: 'j2', busy: 'j3', face: 'j4' })).toBe('kept')
  })

  it("six sides that breathe and two that don't are not done, and one cover of two is", () => {
    const kinds: Now['kinds'] = ['host', 'breathing', 'busy', 'face'], host = job({ what: 'host', from: {} }), at = (there: [number, number]) => where(now({ review: yes, asked, part: 'HOST', kinds, jobs: [host, job({ id: 'j2', what: 'breathing', from: {}, there })], notes: { kept: { host: 'j1' } } }))
    expect(at([6, 8])).toBe('some')
    expect(at([8, 8])).toBe('here')
    const cover = 'COVER\nA copper pot seen from very close, so it fills the whole picture.', words = `${WORDS}\n\n${cover}`
    expect(where(now({ words, review: yes, asked: { ...asked, words }, part: 'COVER', kinds: ['cover'], jobs: [job({ what: 'cover', from: {}, there: [1, 2] })] }))).toBe('here')
  })

  it('nobody has to say yes to an own map, and a lost one waits until somebody looks it up', () => {
    expect(where(now({ group: false }))).toBe('ready')
    expect(where(now({ group: false, jobs: [job({ state: 'lost' })] }))).toBe('lost')
    // unless they took a free one instead
    const cover = (notes: Now['notes']) => where(now({ part: 'COVER', kinds: ['cover'], had: true, free: true, jobs: [job({ what: 'cover', state: 'lost' })], notes }))
    expect([cover({}), cover({ aside: ['j1'] })]).toEqual(['lost', 'had'])
  })
})

it('a drawing is its blocks, whatever else gets written down in its file', () => {
  const plan = (what: object) => JSON.stringify({ id: 'x', blocks: [{ kind: 'land', h: 6 }], ...what })
  expect(drawing(plan({ life: [{ kind: 'sway' }], fix: [1] }))).toBe(drawing(plan({})))
  expect(drawing(plan({ blocks: [{ kind: 'land', h: 7 }] }))).not.toBe(drawing(plan({})))
  expect([drawing(null), drawing(''), drawing('{')]).toEqual([undefined, undefined, undefined])
})

describe('a move', () => {
  const words = `${WORDS}\n\nTHINGS\nstar: a paper star full of candy\n\nMOVES\nstar, burst: bursts into small pieces and stays gone`
  const move = (what: Partial<Job> = {}) => job({ what: 'moves', from: { 'art/star.png': { sha: 's1', url: '' } }, ...what })
  const at = (what: Partial<Now> = {}) => where(now({ words, part: 'MOVES', kinds: ['moves'], plan: 's1', small: 10, ...what }))
  it('needs a picture of the thing first', () => expect(at({ drawn: false })).toBe('empty'))

  it('is good with any yes, as long as that one has moves left', () => {
    expect(at()).toBe('words')
    expect(at({ review: review() })).toBe('asked')
    expect(at({ review: yes })).toBe('ready')
    expect(at({ review: yes, small: 0 })).toBe('words')
    expect(at({ review: review({ answer: 'not yet', words: 'The lawn looks empty.' }) })).toBe('words')
    expect(at({ group: false })).toBe('ready')
  })

  it('comes back, gets kept, and can be painted again when the thing looks different', () => {
    const kept = { kept: { moves: 'j1' } }
    expect(at({ review: yes, jobs: [move({ state: 'painting' })] })).toBe('painting')
    expect(at({ review: yes, jobs: [move()] })).toBe('here')
    expect(at({ review: yes, jobs: [move()], notes: kept })).toBe('kept')
    expect(at({ review: yes, jobs: [move()], notes: kept, wishes: true })).toBe('ready')
    expect(at({ review: yes, jobs: [move()], notes: kept, plan: 's2' })).toBe('ready')
  })
})

describe('more than one try', () => {
  const done = [job(), job({ id: 'j2' })]
  it('somebody who took the first one after all is done, and the second one stays there', () => {
    expect(where(now({ review: yes, asked, jobs: done, notes: { aside: ['j1'] } }))).toBe('here')
    expect(where(now({ review: yes, asked, jobs: done, notes: { kept: { island: 'j1' }, aside: ['j2'] } }))).toBe('kept')
  })
  it('with no try left another one needs another yes', () => {
    expect(where(now({ review: yes, asked, jobs: done, notes: { kept: { island: 'j2' }, aside: ['j1'] }, wishes: true }))).toBe('words')
    const again = { ...yes, id: 'r2' } as Review
    expect(where(now({ review: { ...again, answer: null } as Review, asked: { ...asked, id: 'r2' }, jobs: done, notes: { kept: { island: 'j2' }, aside: ['j1'] }, wishes: true }))).toBe('asked')
    expect(where(now({ review: again, asked: { ...asked, id: 'r2' }, jobs: done, notes: { kept: { island: 'j2' }, aside: ['j1'] }, wishes: true }))).toBe('ready')
  })
})
