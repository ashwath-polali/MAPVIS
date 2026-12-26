import { describe, expect, it } from 'vitest'
import { linesOf, nameOf, without } from '../../src/paint/lines.ts'

const ISLAND = "A green island about music theory. On the right stands a wooden metronome as tall as a house. There is only one wooden metronome. It is dark brown wood. On the left stands a giant bone. Mr. Cole's hut is made of red bricks."

describe('the words for the painter as a list', () => {
  const lines = linesOf(ISLAND, 'ISLAND')
  it('has one line for every thing, with everything that belongs to it', () => {
    expect(lines.map((l) => nameOf(l.text, 'ISLAND')[0])).toEqual(['Green island about music theory', 'Wooden metronome as tall as a house', 'Giant bone', "Mr. Cole's hut is made of red bricks"])
    expect(lines[1].text).toMatch(/dark brown wood\.$/)
  })
  it('is about the tree, wherever it stands', () => {
    expect(nameOf('A tree stands at the back on the right.', 'ISLAND')[0]).toBe('Tree')
    expect(nameOf('Along the edge grow four palm trees.', 'ISLAND')[0]).toBe('Four palm trees')
    expect(nameOf('The floor is light wood with dark lines.', 'GAME')[0]).toBe('Floor is light wood with dark lines')
  })
  it('knows where every line is, so a change lands in the right place', () => {
    for (const l of lines) expect(ISLAND.slice(l.from, l.to)).toBe(l.text)
  })
  it('closes the gap when a line goes', () => {
    const [, metronome] = lines
    expect(without(ISLAND.slice(0, metronome.from), ISLAND.slice(metronome.to), 'ISLAND')).toMatch(/^A green island about music theory\. On the left stands/)
    expect(without('a pot: gold\n', '\na spoon: long', 'THINGS')).toBe('a pot: gold\na spoon: long')
  })
  it('keeps the name of a thing apart from how it looks', () => {
    expect(linesOf('golden stick: a long stick\n\npaper note: a black note', 'THINGS').map((l) => nameOf(l.text, 'THINGS'))).toEqual([['golden stick', 'a long stick'], ['paper note', 'a black note']])
  })
  it('gives every sentence about a person its own line', () => {
    expect(linesOf('Curly gray hair. He has a friendly smile. While waiting, he nods.', 'HOST')).toHaveLength(3)
  })
})
