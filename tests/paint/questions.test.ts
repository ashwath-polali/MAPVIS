import { describe, expect, it } from 'vitest'
import type { Plan } from '../../src/blocks/plan.ts'
import { firstIsland, missing } from '../../src/paint/first.ts'
import { moveIdea } from '../../src/paint/lessons.ts'
import { described, doing, questions, twice } from '../../src/paint/questions.ts'
import { read, type Part } from '../../src/paint/words.ts'

const land = { kind: 'land', h: 6, shape: [[-15, -15], [15, -15], [15, 15], [-15, 15]] }
const dogs = { id: 'dogs', blocks: [land, { kind: 'model', name: 'bone', at: [-9, -9], parts: [{ box: [-3, -3, 0, 3, 3, 8] }] }, { kind: 'house', name: 'dog house', at: [-9, 9], size: [5, 5] }, { kind: 'barrel', name: 'food bowl 1', at: [9, 9] }, { kind: 'barrel', name: 'food bowl 2', at: [10, 9] }] } as unknown as Plan
const start = firstIsland(dogs, { about: 'dogs' })
/** answers everything the page asks, and gives back what the painter gets */
function talk(part: Part, replies: string[], plan: Plan | null = null, text = '') {
  const asked: string[] = []
  for (const r of replies) { const q = questions(part, text, plan)[0]; asked.push(q.ask); text = q.put(text, r) }
  return { text, asked }
}

describe('an answer', () => {
  const one = (reply: string, name = 'dog house') => described(start, dogs, name, reply).replace(start.split('On the left')[0], '')
  it('becomes a sentence, however somebody says it', () => {
    expect(start).toContain('On the left stands a dog house. In front stand two food bowls.')
    expect(one('red and round')).toContain('On the left stands a dog house. It is red and round. In front')
    expect(one('It has a round door.')).toContain('On the left stands a dog house. It has a round door. In front')
    expect(one('has a round door')).toContain('On the left stands a dog house. It has a round door. In front')
    expect(one('with a round door')).toContain('On the left stands a dog house with a round door. In front')
    expect(one('Made of old wood')).toContain('On the left stands a dog house made of old wood. In front')
    expect(one('a red dog house with a flag')).toContain('On the left stands a red dog house with a flag. In front')
    expect(one('red brick with a gray roof')).toContain('It is red brick with a gray roof.')
    expect(one('blue fronts and silver benches')).toContain('It has blue fronts and silver benches.')
    expect(one('thick glass')).toContain('It is thick glass.')
    expect(one('blue with a white rim', 'food bowl')).toContain('In front stand two food bowls. They are blue with a white rim.')
  })
  it('of nothing changes nothing', () => expect(described(start, dogs, 'dog house', '  ')).toBe(start))
  it('about something in a list says which one it is', () => {
    expect(described('On the left are a dog house and two food bowls.', dogs, 'food bowl', 'blue')).toBe('On the left are a dog house and two food bowls. The food bowls are blue.')
  })
})

describe('the questions', () => {
  it('go through the biggest things, and what has an answer never comes back', () => {
    const { text, asked } = talk('ISLAND', ['white and as tall as a tree', 'red with a round door', 'blue with a white rim'], dogs, start)
    expect(asked).toEqual(['What does the bone look like?', 'What does the dog house look like?', 'What do the food bowls look like?'])
    expect(questions('ISLAND', text, dogs)).toEqual([])
    expect(missing(dogs, text)).toEqual([])
    expect(read(`ISLAND\n${text}\n`).faults.ISLAND).toBeUndefined()
  })
  it('start with what is missing', () => {
    const q = questions('ISLAND', 'A high green island with a dog house and two food bowls and a lot of grass.', dogs)[0]
    expect([q.name, q.must]).toEqual(['bone', "The bone isn't in it."])
    expect(q.put('An island.', 'white')).toBe('An island. At the back stands a bone. It is white.')
    expect(q.put('An island.', '')).toBe('An island. At the back stands a bone.')
    // and when there's no room for one more sentence nobody asks
    const full = `A high green island with a dog house and two food bowls. ${'The grass is long and soft. '.repeat(31)}`
    expect([full.length < 950, missing(dogs, full), missing(dogs, full.slice(0, 500))]).toEqual([true, [], ['bone']])
  })
  it('make a place, a person, a cover and a trophy that the painter can use', () => {
    const place = talk('GAME', ['a big gym with a high ceiling', 'a long wall with three windows', 'a shelf full of balls', 'two doors', 'light wood with white lines', 'the windows at the back'])
    expect(place.text).toBe('A big gym with a high ceiling, seen from the front and a little from above. At the back is a long wall with three windows. On the left is a shelf full of balls. On the right are two doors. The floor is light wood with white lines, even and empty, without dark shadows. Warm evening sun comes in through the windows at the back.')
    const host = talk('HOST', ['a tall sailor with a purple hat', 'a yellow rain coat and green boots', 'a big friendly smile', 'he winds up a rope and hangs it back'])
    expect(host.text).toBe('A tall sailor with a purple hat, wearing a yellow rain coat and green boots. They have a big friendly smile. While waiting, he winds up a rope and hangs it back.')
    const cover = talk('COVER', ['the orange leather of a basketball', 'two black lines and a silver chain']), trophy = talk('TROPHY', ['a small gold pot with a lid'])
    const all = read(`GAME\n${place.text}\n\nHOST\n${host.text}\n\nCOVER\n${cover.text}\n\nTROPHY\n${trophy.text}\n`)
    for (const p of ['GAME', 'HOST', 'WAITING', 'COVER', 'TROPHY'] as const) expect([p, all.faults[p]]).toEqual([p, undefined])
    expect(questions('GAME', place.text, null)).toEqual([])
    expect(questions('HOST', host.text, null)).toEqual([])
    expect(cover.text).toBe('The orange leather of a basketball, seen from very close, so it fills the whole picture. On it are two black lines and a silver chain.')
    expect(questions('COVER', cover.text, null)).toEqual([])
  })
  it('ask for the ground when a place is outside', () => {
    const at = (text: string) => questions('GAME', text, null).find((q) => q.id === 'floor')!
    expect(at('A big gym.').ask).toBe('What does the floor look like?')
    expect(at('A wide beach at the sea.').ask).toBe("What's on the ground?")
    expect(at('A wide beach.').put('A wide beach.', 'flat sand with a few shells')).toBe('A wide beach. The ground is flat sand with a few shells, even and empty, without dark shadows.')
    for (const q of [at('A big gym.'), at('A wide beach.')]) expect(q.put('It.', 'no floor, calm blue green sea water')).toBe('It. The ground is calm blue green sea water, even and empty, without dark shadows.')
    expect(questions('GAME', 'A wide beach at the back, on the left and on the right. The ground is sand. Warm evening sun comes in.', null)).toEqual([])
  })
  it('hear it when a place has no sun', () => {
    const sun = questions('GAME', 'A room at the back, with a door on the left and on the right and a stone floor.', null)[0]
    expect(sun.id).toBe('sun')
    expect(['nowhere', 'there is no sun', 'only lamps', 'at night', 'through a hole in the roof', 'an open door'].map((r) => sun.put('', r))).toEqual(['There is no sun in here, only lamps.', 'There is no sun in here, only lamps.', 'There is no sun in here, only lamps.', 'It is late at night, and only the lamps are on.', 'Warm evening sun comes in through a hole in the roof.', 'Warm evening sun comes in through an open door.'])
    for (const r of ['nowhere', 'at night', 'an open door']) expect(questions('GAME', sun.put('A room at the back, with a door on the left and on the right and a stone floor.', r), null)).toEqual([])
  })
  it('put a face in front of what somebody does', () => {
    const face = (who: string, r: string) => questions('HOST', `${who}, wearing a red coat. While waiting, they fold a map and put it away again.`, null)[0].put(`${who}, wearing a red coat. While waiting, they fold a map.`, r)
    expect(face('A tall woman', 'a big smile')).toBe('A tall woman, wearing a red coat. She has a big smile. While waiting, they fold a map.')
    expect(face('A tall man', 'smiling')).toBe('A tall man, wearing a red coat. He is smiling. While waiting, they fold a map.')
    expect(face('A sailor', 'has round red cheeks')).toBe('A sailor, wearing a red coat. They have round red cheeks. While waiting, they fold a map.')
    expect(face('A sailor', 'friendly')).toBe('A sailor, wearing a red coat. They look friendly. While waiting, they fold a map.')
  })
  it('say in one short line what the painter needs, with an answer that fits the thing', () => {
    const tuba = { id: 'x', blocks: [land, { kind: 'model', name: 'giant tuba', at: [0, 0], parts: [{ cylinder: [0, 0, 0, 5, 9] }, { ball: [0, 0, 9, 4] }] }, { kind: 'model', name: 'crate', at: [9, 9], parts: [{ box: [-1, -1, 0, 1, 1, 2] }] }] } as unknown as Plan
    const all = questions('ISLAND', firstIsland(tuba, {}), tuba)
    expect(all.map((q) => [q.name, q.like, q.why])).toEqual([['giant tuba', 'shiny brass with a few dents', 'What is it made of?'], ['crate', 'dark wood with a gold edge', "It's a box, so say more."]])
    const more = (['GAME', 'HOST', 'COVER', 'TROPHY'] as const).flatMap((p) => questions(p, '', null))
    for (const q of [...all, ...more, ...questions('THINGS', '', null), ...questions('THINGS', 'pot:', null), ...questions('THINGS', 'chef:', null)]) { expect(q.why, q.ask).toBeTruthy(); expect(q.why!.length, q.why).toBeLessThanOrEqual(46) }
  })
  it('ask what a thing does, as often as somebody likes', () => {
    const q = doing('soup_pot', []), one = 'soup pot, boil: boils over the edge'
    expect([q.ask, q.like]).toEqual(['What does the soup pot do?', 'boils over and puffs steam'])
    expect(doing('fish_eggs', []).ask).toBe('What do the fish eggs do?')
    expect(q.put('', 'Boils over the edge.')).toBe(one)
    expect(doing('soup_pot', ['boil']).put(one, 'boils until it is dry')).toBe(`${one}\nsoup pot, boil_2: boils until it is dry`)
    // somebody can say the name too
    expect(doing('star', []).put('', 'burst: swells up and pops')).toBe('star, burst: swells up and pops')
    expect(q.put(one, '  ')).toBe(one)
  })
  it('have an example for each thing that works the way it is', () => {
    for (const name of ['soup_pot', 'tennis_ball', 'bell', 'balloon', 'chest', 'flag', 'candle', 'clock', 'toaster', 'owl', 'fish', 'drum', 'spoon']) {
      const q = doing(name, []), { moves, faults } = read(`THINGS\n${name}: a small one made of wood\n\nMOVES\n${q.put('', q.like!)}`)
      expect(faults.MOVES, q.like).toBeUndefined()
      expect(moves.map((m) => m.who), q.like).toEqual([name])
      expect(moveIdea(moves[0]), q.like).toBeNull()
    }
  })
  it('ask for one thing after the other', () => {
    expect(questions('THINGS', 'chef:', null)[0].why).toBe('One person on each line.')
    const { text, asked } = talk('THINGS', ['a soup pot', 'copper with two handles', 'spoon', 'long and made of wood'])
    expect(asked).toEqual(['What moves in your game?', 'What does the soup pot look like?', 'What else moves?', 'What does the spoon look like?'])
    expect(text).toBe('soup pot: copper with two handles\nspoon: long and made of wood')
    expect(read(`THINGS\n${text}\n`).things.map((t) => t.name)).toEqual(['soup_pot', 'spoon'])
    expect(talk('THINGS', ['soup pot', '']).text).toBe('')
    expect(['Soup pot', 'the soup_pot', 'spoons', 'pot', ' '].map((r) => twice(text, r))).toEqual([true, true, false, false, false])
  })
})
