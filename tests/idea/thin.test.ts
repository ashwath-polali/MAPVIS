import { describe, expect, it } from 'vitest'
import { EMPTY, type Ask, type Idea } from '../../src/idea/idea.ts'
import { thin } from '../../src/idea/thin.ts'
import { BIG, GAMES } from './designed.ts'

const idea = (some: Partial<Idea>): Idea => ({ ...EMPTY, ...some })
const says = (ask: Ask, some: Partial<Idea>, school = true) => thin(ask, idea(some), school)?.says ?? null
const field = (ask: Ask, some: Partial<Idea>, school = true) => thin(ask, idea(some), school)?.field ?? null
const tidewell = { name: 'Mr. Tidewell', looks: 'green hair, a yellow rain coat and a hat with a feather', yes: true }

describe('thin answers', () => {
  it('says nothing about an empty answer, because that one is something to find out', () => {
    for (const ask of ['about', 'big', 'game', 'true', 'host'] as const) expect(thin(ask, EMPTY)).toBeNull()
  })

  it('wants a name for what the island is about', () => {
    for (const about of ['my island', 'a club', 'Test 2', 'the class']) expect(says('about', { about })).toBe('Which club, class or sport is it?')
    for (const about of ['Band', 'Chess Club', 'AP Biology', 'Girls Bowling', 'My cat']) expect(says('about', { about })).toBeNull()
    expect(says('about', { about: 'my island' }, false)).toBe('What would you call it?')
  })

  it('a giant thing in one word is too short', () => {
    for (const big of ['a pot', 'giant whale', "It's a really big tree", 'horn']) expect(says('big', { big })).toBe('What does it look like, and what is it made of?')
    for (const big of ['a golden horn on a round red roof', 'a whale built out of driftwood', 'copper pot over a fire']) expect(says('big', { big })).toBeNull()
  })

  it('only a kind of building could be anywhere', () => {
    expect(says('big', { big: 'A gym' })).toBe("A gym could be anywhere, so what's special about this one?")
    expect(says('big', { big: 'the school building' })).toBe("A building could be anywhere, so what's special about this one?")
    expect(says('big', { big: 'a big office.' })).toBe("An office could be anywhere, so what's special about this one?")
    for (const big of ['a basketball court on the roof of a brick warehouse', 'a red schoolhouse with a slide coming out of its bell tower', 'a castle made of books']) expect(says('big', { big })).toBeNull()
  })

  it('a quiz is no game', () => {
    for (const game of ['Answer questions about the club before the time is up.', 'A quiz about band', 'You do trivia with your friends', 'Take a test about biology', 'answer all the right questions']) expect(says('game', { game })).toMatch(/enough tests/)
    for (const game of ['Test how much your bridge can hold before it breaks.', 'Ask the right question before the thief gets away.']) expect(says('game', { game })).toBeNull()
  })

  it('a game in three words is too short', () => {
    for (const game of ['a race', 'play the trombone', 'Basketball']) expect(says('game', { game })).toBe('What do you do, and what can go wrong?')
  })

  it('asks what can go wrong when nothing can', () => {
    for (const game of ['Walk around and talk to the people there.', 'You explore the island and learn about the club.', 'Collect all the coins and win.', 'You click on things and they tell you something.', 'Find the trophies on the island.', 'You get to cook food for everybody.'])
      expect(says('game', { game })).toBe('What can go wrong?')
    for (const game of ['Win the race, and don’t run into a hurdle.', 'Score more ducks than the red team before time runs out.', 'Fix the code, or Thor never gets to the flag.', 'Hit every note in time.', 'Get to the top while the water is rising.'])
      expect(says('game', { game })).toBeNull()
  })

  it('a true thing needs somebody who told you', () => {
    expect(field('true', { true: [{ what: 'Jazz Band practices before school starts.', who: '' }] })).toBe('who-0')
    expect(says('true', { true: [{ what: 'Jazz Band practices before school starts.', who: '' }] })).toBe('Who told you that?')
    expect(says('true', { true: [{ what: 'Jazz Band practices before school starts.', who: 'Mr. Cain' }] })).toBeNull()
    expect(field('true', { true: [{ what: 'Nobody gets cut from the team.', who: 'Coach Wilson' }, { what: '', who: 'a senior' }] })).toBe('what-1')
    // nobody has to tell who told him on his own map
    expect(says('true', { true: [{ what: 'A cave behind the waterfall', who: '' }] }, false)).toBeNull()
  })

  it('what every school says is not one of the true things', () => {
    for (const what of ["It's really fun!", 'The teacher is nice and you learn a lot', 'You make lots of friends', 'It is the best club'])
      expect(says('true', { true: [{ what, who: 'Mr. Cain' }] })).toBe('Every school says that, so what is only true here?')
    expect(says('true', { true: [{ what: 'room 305', who: 'Mr. Cain' }] })).toBe('Can you say that in a whole sentence?')
    expect(says('true', { true: [{ what: 'We meet on Wednesdays in room 305.', who: "the club's president" }] })).toBeNull()
  })

  it('no names of students', () => {
    const what = 'We meet on Wednesdays in room 305.'
    for (const who of ['Jacob Smith', 'Emma', "Liam O'Neil"]) expect(field('true', { true: [{ what, who }] })).toBe('who-0')
    for (const who of ['Mr. Cain', 'Coach Wilson', 'Señora Lopez', "the school's website", 'a junior', 'Instagram', 'My mom', 'The course catalog']) expect(says('true', { true: [{ what, who }] })).toBeNull()
    expect(field('host', { host: { ...tidewell, name: 'Jacob Smith' } })).toBe('name')
    // somebody he made up can have any name
    expect(says('host', { host: { ...tidewell, name: 'Captain Finn', made: true } })).toBeNull()
    expect(says('host', { host: { ...tidewell, name: 'Finn', made: true } })).toBeNull()
  })

  it('whoever stands there has looks and said yes', () => {
    expect(says('host', { host: tidewell })).toBeNull()
    expect(field('host', { host: { ...tidewell, looks: '' } })).toBe('looks')
    expect(field('host', { host: { ...tidewell, looks: 'nice' } })).toBe('looks')
    expect(says('host', { host: { ...tidewell, yes: false } })).toBe('Did you ask Mr. Tidewell yet?')
    expect(field('host', { host: { name: '', looks: 'green hair and a yellow rain coat', yes: false } })).toBe('name')
  })

  it('every sentence is one short sentence', () => {
    const all = [says('about', { about: 'a club' }), says('big', { big: 'a gym' }), says('big', { big: 'a pot' }), says('game', { game: 'a quiz' }), says('game', { game: 'a race' }), says('game', { game: 'walk around and look at things' })]
    for (const s of all) expect(s!.split(/\s+/).length).toBeLessThanOrEqual(13)
  })

  it('says nothing about the giant things that are designed already', () => {
    expect(BIG.filter((big) => says('big', { big }))).toEqual([])
  })

  it('and about their games only when they really forgot to say what can go wrong', () => {
    const asked = GAMES.filter((game) => says('game', { game }))
    expect(asked.filter((game) => says('game', { game }) !== 'What can go wrong?')).toEqual([])
    expect(asked).toContain('Stick atoms together and see what you make.')
    expect(asked.length).toBeLessThanOrEqual(GAMES.length / 5)
  })
})
