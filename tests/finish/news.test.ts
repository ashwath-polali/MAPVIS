import { beforeEach, expect, it, vi } from 'vitest'
import { news, rests, saw } from '../../src/finish/news.ts'

const kept = new Map<string, string>(), day = 86_400_000, ago = (days: number) => new Date(Date.now() - days * day).toISOString()
beforeEach(() => { kept.clear(); vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) }) })
const yes = { what: 'game', rev: 7, answer: 'yes', answeredAt: ago(1) }, isle = { id: 'a', may: ['look', 'build'], spot: 'chess', reviews: [yes] }

it('comes up once for every version, for whoever builds on it or says yes', () => {
  expect(news(isle)).toBe(yes)
  expect(news({ ...isle, may: ['look', 'answer'] })).toBe(yes)
  expect(news({ ...isle, may: ['look'] })).toBe(null)
  saw('a', yes)
  expect(news(isle)).toBe(null)
  expect(news({ ...isle, id: 'b' })).toBe(yes)
  expect(news({ ...isle, reviews: [{ ...yes, rev: 9 }, yes] })?.rev).toBe(9)
})

it('needs a yes for the game that is not weeks old, and a place on the ocean', () => {
  expect(news({ ...isle, reviews: [{ ...yes, what: 'paint' }] })).toBe(null)
  expect(news({ ...isle, reviews: [{ ...yes, answer: 'not yet' }] })).toBe(null)
  expect(news({ ...isle, reviews: [{ ...yes, answeredAt: ago(15) }] })).toBe(null)
  expect(news({ ...isle, spot: null })).toBe(null)
  // somebody asked again already, and still never saw the first one
  expect(news({ ...isle, reviews: [{ what: 'game', rev: 8, answer: null, answeredAt: null }, yes] })).toBe(yes)
})

it('goes on without a place to keep it', () => {
  vi.stubGlobal('localStorage', { getItem: () => 'nonsense', setItem: () => { throw new Error('full') } })
  expect(news(isle)).toBe(yes)
  expect(() => saw('a', yes)).not.toThrow()
})

it('is done when it lies in the game the way it is, and not while somebody still changes it', () => {
  const said = { what: 'game', answer: 'yes', still: true }
  expect(rests({ live: null, reviews: [said] })).toBe(false)
  expect(rests({ live: 1, reviews: [] })).toBe(true)
  // one of the first islands has no yes from anybody, so only the server knows that somebody changed it
  expect(rests({ live: 1, works: false, reviews: [] })).toBe(true)
  expect(rests({ live: 1, works: true, reviews: [] })).toBe(false)
  expect(rests({ live: 1, reviews: [{ ...said, what: 'paint', answer: 'not yet' }] })).toBe(true)
  expect(rests({ live: 2, reviews: [said] })).toBe(true)
  expect(rests({ live: 2, reviews: [{ ...said, still: false }] })).toBe(false)
  expect(rests({ live: 2, reviews: [{ ...said, answer: null }, said] })).toBe(false)
  // the game changed a little thing on it after the yes, and there's no draft
  expect(rests({ live: 2, works: false, reviews: [{ ...said, still: false }] })).toBe(true)
  expect(rests({ live: 2, works: true, reviews: [{ ...said, still: false }] })).toBe(false)
})
