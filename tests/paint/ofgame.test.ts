import { expect, test } from 'vitest'
import { read } from '../../src/finish/game/kept.ts'
import { filled, needs } from '../../src/paint/ofgame.ts'

const box = (id: string, name: string, more: object = {}) => ({ id, kind: 'box', name, x: 100, y: 200, w: 20, h: 20, color: '#2f918b', ...more })
const game = (things: object[], more: object = {}) => read(JSON.stringify({ v: 2, floor: null, walls: [], ...more, things }))

test('all of the same in a game are one thing to paint, and what is painted already is none', () => {
  const k = game([box('t1', 'paper lantern'), box('t2', 'paper lantern 2'), box('t3', 'soup'), box('t4', 'wall', { plain: true }), { id: 't5', kind: 'thing', name: 'apple', look: 'apple', x: 1, y: 1, w: 9, h: 9 }])
  expect(needs(k, ['soup'])).toEqual([{ name: 'paper lantern', ids: ['t1', 't2'] }])
})

test('what somebody drew himself can still get painted', () => {
  const k = game([{ id: 't1', kind: 'thing', name: 'my dragon', look: 'dragon', x: 1, y: 1, w: 9, h: 9 }], { drawn: ['dragon'] })
  expect(needs(k, ['dragon'])).toEqual([{ name: 'dragon', ids: ['t1'] }])
})

test('boxes without a name get asked about once for all that look the same', () => {
  const k = game([box('t1', 'thing'), box('t2', 'thing 2'), box('t3', 'thing 3', { w: 80 })])
  expect(needs(k, []).map((n) => [n.name, n.ids.length])).toEqual([['', 2], ['', 1]])
})

test('the list of things has everything from the game in it, and what got taken out stays out', () => {
  const all = needs(game([box('t1', 'soup pot'), box('t2', 'dragon')]), []), one = filled('Soup pot: my own words, exactly like this', all, [])
  expect(one.text).toBe('Soup pot: my own words, exactly like this\ndragon:')
  expect(filled('soup pot: a pot', all, one.had).text).toBe('soup pot: a pot')
})
