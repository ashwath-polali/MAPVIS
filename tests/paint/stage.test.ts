import { describe, expect, it } from 'vitest'
import { questions } from '../../src/paint/questions.ts'
import { COLORS, flat, H, hit, readStage, recolored, tinted, START, told, unsaid, W, wet, type Stage } from '../../src/paint/stage.ts'

const at = (s: Stage, x: number, y: number) => `#${[...flat(s).slice((y * W + x) * 4, (y * W + x) * 4 + 3)].map((v) => v.toString(16).padStart(2, '0')).join('')}`
const door = { kind: 'box' as const, x: 560, y: 90, w: 70, h: 110, color: COLORS['dark red'], name: 'door' }, clock = { kind: 'round' as const, x: 300, y: 20, w: 60, h: 60, color: COLORS.gold, name: 'clock' }
const gym: Stage = { ...START, shapes: [door, clock] }

describe('the flat drawing of a place', () => {
  it('draws water with waves and not with the lines of a floor, and the sun goes down behind it', () => {
    const sea: Stage = { ...START, floor: COLORS.teal, shapes: [{ kind: 'round', x: 300, y: 120, w: 90, h: 90, color: COLORS.gold, name: 'yellow sun' }] }, now = wet(sea, 'In front is calm blue green sea water.')
    expect([now.wet, wet(sea, 'A gym with blue mats.').wet, wet(gym, 'A gym by the sea.').wet, readStage(JSON.stringify(now))]).toEqual([true, undefined, undefined, now])
    expect([at(now, 345, 150), at(now, 345, 190) === COLORS.gold, at(gym, W / 2, H - 1) === at(gym, W / 2 + 3, H - 1), new Set(Array.from({ length: W }, (_, x) => at(now, x, START.line + 1))).size]).toEqual([COLORS.gold, false, false, 1])
  })

  it('is a wall and a floor with everything on it in its color', () => {
    expect(flat(gym)).toHaveLength(W * H * 4)
    expect(at(gym, 10, 10)).toBe(COLORS.cream)
    expect(at(gym, 590, 150)).toBe(COLORS['dark red'])
    expect(at(gym, 330, 50)).toBe(COLORS.gold)
    // the corner of a round thing is still the wall
    expect(at(gym, 302, 22)).toBe(COLORS.cream)
    expect(at({ ...gym, line: 100 }, 14, 120)).not.toBe(COLORS.cream)
  })
  it('knows what is under the pointer, and what is in front wins', () => {
    expect(hit(gym, 590, 150)).toBe(0)
    expect(hit(gym, 302, 22)).toBe(-1)
    expect(hit({ ...gym, shapes: [door, { ...door, name: 'sign', w: 20 }] }, 565, 95)).toBe(1)
  })
  it('comes back out of its file, and what makes no sense in there is left out', () => {
    expect(readStage(JSON.stringify(gym))).toEqual(gym)
    expect(readStage('no')).toBeNull()
    expect(readStage('{}')).toBeNull()
    const odd = readStage(JSON.stringify({ line: 1e9, wall: 'red', shapes: [null, 5, { x: 1 }, { ...door, color: 'url(x)' }, { ...door, x: 'a' }, { ...door, w: 1e9 }] }))!
    expect(odd).toMatchObject({ line: H, wall: START.wall, floor: START.floor })
    expect(odd.shapes).toHaveLength(1)
    expect(flat(odd)).toHaveLength(W * H * 4)
  })
})

describe('the drawing and the words', () => {
  it('a name on the drawing gets a sentence with its place and its color', () => {
    expect(told(gym, door)).toBe('At the back on the right is a dark red door.')
    expect(told(gym, clock)).toBe('At the back in the middle is a gold clock.')
    expect(told(gym, door, 'with a round window')).toBe('At the back on the right is a dark red door with a round window.')
    expect(told(gym, door, 'a green door with a bell')).toBe('At the back on the right is a green door with a bell.')
    expect(told(gym, door, 'old and heavy')).toBe('At the back on the right is a dark red door. It is old and heavy.')
    expect(told(gym, { ...door, name: 'red door' })).toBe('At the back on the right is a red door.')
    expect(told(gym, { ...door, name: 'bleachers', x: 10, y: 250, h: 130 })).toBe('In front on the left are dark red bleachers.')
    expect(told(gym, { ...door, name: 'counter', x: 0, y: 300, w: W, h: 84 })).toBe('In front is a dark red counter.')
  })
  it('asks about everything that is drawn and not in the words', () => {
    expect(unsaid(gym, 'A gym with a clock.').map((s) => s.name)).toEqual(['door'])
    const [q] = questions('GAME', 'A gym with a clock.', null, gym)
    expect([q.ask, q.must]).toEqual(['What does the door look like?', "The door isn't in it."])
    expect(q.put('A gym with a clock.', '')).toBe('A gym with a clock. At the back on the right is a dark red door.')
    expect(unsaid(gym, q.put('A gym with a clock.', 'with a round window'))).toEqual([])
    // what it is comes first, and what's on the left is still open
    expect(questions('GAME', '', null, gym).map((x) => x.id)).toEqual(['kind', 'drawn door', 'drawn clock', 'back', 'left', 'right', 'floor', 'sun'])
    expect(questions('GAME', q.put('A gym with a clock.', ''), null, gym).map((x) => x.id)).toEqual(['left', 'floor', 'sun'])
  })
  it('an answer never puts a box into the game, it only gives the ground and the sky their color', () => {
    for (const [where, said] of [['left', 'a shelf full of blue balls'], ['right', 'rows of wooden seats'], ['back', 'a big round clock'], ['back', ''], ['floor', 'light wood']]) expect(tinted(START, where, said)).toBe(START)
    expect(tinted(START, 'back', 'a wide orange sky')).toEqual({ ...START, wall: COLORS.orange })
    expect(tinted(START, 'back', 'the sky at night')).toEqual({ ...START, wall: COLORS['dark blue'] })
    expect(tinted(START, 'floor', 'no floor, calm blue green sea water')).toEqual({ ...START, floor: COLORS.teal })
    // and a color somebody picked himself stays
    expect(tinted({ ...START, floor: COLORS.green }, 'floor', 'the ocean').floor).toBe(COLORS.green)
  })

  it('another color on the drawing is another color in the words', () => {
    expect(recolored('On the right is a dark red door. The dark red door is old.', door, COLORS.orange)).toBe('On the right is an orange door. The orange door is old.')
    expect(recolored('On the right is a door.', door, COLORS.orange)).toBe('On the right is a door.')
  })
})
