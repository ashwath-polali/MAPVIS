import { describe, expect, it } from 'vitest'
import CAST from '../../src/finish/cast.json'
import { hereOf, linesFor } from '../../src/finish/Here.tsx'

describe('the lines for island.py', () => {
  it('puts a student on a spot, and he can talk', () => {
    expect(linesFor({ who: 'girl-braids', does: 'cheers' }, { spot: 'the_corner' }, [])).toEqual([
      'person("girl-braids", at="the_corner", does="cheers")', '', '@on_talk("girl-braids")', 'def girl_braids():', '    yield say("Go Panthers!", who="girl-braids")'])
  })
  it('gives the same one a name of his own the second time', () => {
    const had = [{ who: 'boy-hoodie' }, { thing: 'chest' }, { who: 'girl-braids' }]
    expect(linesFor({ who: 'boy-hoodie' }, { spot: 'the_gate' }, had)[0]).toBe('person("boy-hoodie-2", "boy-hoodie", at="the_gate")')
    expect(linesFor({ thing: 'chest' }, { spot: 'the_gate' }, had)).toEqual(['thing("chest-2", "chest", at="the_gate")'])
  })
  it('says how something hidden shows up', () => {
    expect(linesFor({ thing: 'chest', hidden: true }, { spot: 'by_the_tree' }, [])).toEqual(['thing("chest", at="by_the_tree", hidden=True)', '# and when everybody should see it:', 'yield show("chest")'])
    expect(linesFor({ thing: 'ball', rolls: true }, { spot: 'the_field' }, [])).toEqual(['thing("ball", at="the_field", rolls=True)'])
  })
  it('lets somebody walk or run along a line', () => {
    expect(linesFor({ who: 'boy-letterman' }, { line: 'the_round' }, [])).toEqual(['person("boy-letterman", walks="the_round")'])
    expect(linesFor({ who: 'boy-letterman', runs: true }, { line: 'the_round' }, [])).toEqual(['person("boy-letterman", walks="the_round", pace="run")'])
  })
  it('knows who is on a spot, and that nobody is on most of them', () => {
    expect(hereOf({ meta: { here: { who: 'boy-hoodie' } } })).toEqual({ who: 'boy-hoodie' })
    expect(hereOf({ meta: { role: 'fire' } })).toBeUndefined()
    expect(hereOf(undefined)).toBeUndefined()
  })
  it('has only names that work in python', () => {
    for (const n of [...CAST.students, ...CAST.things]) expect(n.replaceAll('-', '_')).toMatch(/^[a-z][a-z0-9_]*$/)
    expect(new Set([...CAST.students, ...CAST.things]).size).toBe(CAST.students.length + CAST.things.length)
  })
})
