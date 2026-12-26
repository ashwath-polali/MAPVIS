import { describe, expect, it } from 'vitest'
import { once, shrinks, together } from '../../src/paint/shrink.ts'
import { read } from '../../src/paint/words.ts'

const LOOK = 'warm brown leather with thick light seams', named = ['middle finger', 'pointer', 'web', 'thumb', 'pinky']
const text = ['A baseball field with warm red dirt.', ...named.flatMap((n) => [`At the back on the right stands a ${n}.`, `It is ${LOOK}.`]), 'On the right stands an old sign.', 'On the left stands a bat.', 'Steps go down on the left to a stone landing.', 'All around are bushes.'].join(' ')

describe('words that are too long for the painter', () => {
  it('say it once when things look the same', () => {
    const now = once(text)
    expect(now.match(/warm brown leather/g)).toHaveLength(1)
    expect(now).toContain('The middle finger, the pointer, the web, the thumb and the pinky are warm brown leather with thick light seams.')
    for (const n of named) expect(now).toContain(`stands a ${n}.`)
  })
  it('and once where they are', () => {
    expect(together('On the left stands a bat. On the left stands an old sign. It is red. On the left stands a hut.')).toBe('On the left are a bat and a hut. On the left stands an old sign. It is red.')
  })
  it('then the smallest things at the end go, and never the way to the boat or the first words', () => {
    const all = [...shrinks(text)]
    expect(all[0]).toBe(text)
    for (let i = 1; i < all.length; i++) expect(all[i].length).toBeLessThanOrEqual(all[i - 1].length)
    expect(all.at(-1)).toMatch(/^A baseball field with warm red dirt\. .*Steps go down on the left to a stone landing\.$/)
  })
  it('so whoever answered every question can paint, and only somebody who wrote all of it himself hears about it', () => {
    const long = [text, ...['net', 'cap', 'ball', 'base', 'tent', 'pole', 'gate', 'cart'].flatMap((n, i) => [`${['On the left', 'In front', 'At the back'][i % 3]} stands a big old ${n}.`, `It is painted in faded colors number ${i} with thin cracks and a bit of moss on it.`])].join(' ')
    expect(long.length).toBeGreaterThan(950)
    expect(read(`ISLAND\n${long}\n`).faults.ISLAND).toBeUndefined()
    expect(read(`ISLAND\n${'The grass is very green and soft here. '.repeat(30)}\n`).faults.ISLAND?.[0]?.say).toMatch(/letters too long/)
  })
})
