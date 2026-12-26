import { describe, expect, it } from 'vitest'
import type { Spot } from '../../server/client.ts'
import { put } from '../../src/finish/put.ts'
import { asks, farOf, floorOf, fromServer, wrongs, type Stairs, type Walk } from '../../src/finish/wrong.ts'

const post = (name: string, x: number, y: number, more: Partial<Spot> = {}): Spot => ({ name, kind: 'post', x, y, r: 14, ...more })
/** a map of 100 by 60 with floor where the letters say so. a letter is ten pixels wide and high */
const map = (...rows: string[]) => Uint8Array.from({ length: 100 * 60 }, (_, i) => ({ '.': 0, a: 40, b: 50, c: 60 })[rows[Math.floor(i / 1000)][Math.floor((i % 100) / 10)]]!)

describe('what is wrong with an island', () => {
  it('says nothing about the far side of a river', () => {
    const say = ["he can't get to the floor at 59,239 (3853 pixels). join it with a path or stairs, or lay a closed block over it", '88 px of level 60 at 50,220-93,221 can be stood on and never reached from the spawn']
    expect(wrongs(say, [], null)).toEqual([])
    expect(farOf(say)).toEqual([[59, 239]])
  })

  it('sends him to paint a floor when the host stands on the other side', () => {
    const say = ["he can't stand at host (80,40), so it went 55 pixels away to 30,41"]
    const [r, ...more] = wrongs(say, [post('host', 30, 41, { placement: 'host' })], null)
    expect(more).toEqual([])
    expect(r).toMatchObject({ say: "Thor can't get to the host.", lost: true, page: 'finish', tool: 'floor', way: 'floor', marks: [{ x: 80, y: 40, says: 'The host belongs here' }] })
    // python moves him a little further, so he has room
    expect(wrongs(say, [post('host', 34, 45, { placement: 'host' })], null)).toHaveLength(1)
    // he has put him somewhere else himself
    expect(wrongs(say, [post('host', 50, 20, { placement: 'host' })], null)).toEqual([])
    // a few pixels are nothing
    expect(wrongs(["he can't stand at game (80,40), so it went 14 pixels away to 70,41"], [], null)).toEqual([])
  })

  it('has a sentence without numbers for everything the engine can say', () => {
    const say = ['there is no floor at all', "the way is hardly wide enough for him at 10,20 and 30,40. move things apart, or close the gap with a closed block", 'the 50 stair at 10,10-30,20 (88 px) never touches level 60, so it leads nowhere', 'the 70 stair at 50,10-60,20 (40 px) never touches level 60 or 80, so it leads nowhere',
      "the floors are joined in a way the game can't tell apart. use fewer different heights", 'the spot game at 4,5 is in the water', 'the painting is only 61 percent like the guide, so look at everything twice', 'levels.png holds the value 45 on 12 px at 7,8; the encoding is 0, 40']
    const all = wrongs(say, [], null)
    expect(all.map((r) => r.say)).toEqual(["There's no floor for Thor yet.", 'Some stairs lead nowhere.', 'The game is in the water.', 'Somewhere Thor hardly fits through.', 'Too many heights. Give two floors the same one.', "Something doesn't fit together. Ask a helper."])
    for (const r of all) expect(`${r.say} ${r.todo ?? ''} ${r.marks?.map((m) => m.says) ?? ''}`).not.toMatch(/\d|px|level|spawn/)
    expect(all[1].marks).toEqual([{ x: 20, y: 15, says: 'These stairs' }, { x: 55, y: 15, says: 'These stairs' }])
    expect(all[3].marks!.map((m) => [m.x, m.y])).toEqual([[10, 20], [30, 40]])
    expect(all[5].engine).toMatch(/levels.png/)
  })

  it('has one for everything the walk over the finished floor can say, and marks the spot', () => {
    const at = [
      "He can't get on or off the stairs at 12,34 at the top.", 'He gets onto the stairs at 12,34 from the side here, not at the bottom.', 'He runs onto or off the stairs from the side at 12,34.', 'At the top of the stairs at 12,34 he only gets through on 5 of 14 pixels.',
      "Holding W and D at the bottom of the stairs at 12,34 doesn't bring him to the top. He stays at 5,6.", "He gets stuck at 12,34 when somebody holds S, and there's floor right beside him.", 'A click on 12,34 from 5,6 leaves him at 7,8.', "There's a hole of 3 pixels in the floor at 12,34.",
      'He shakes at 12,34. The edge of the floor is rough there.', 'He can walk right into something at 12,34. Take the floor away under it.', "At 12,34 he's drawn on top of something that he's standing behind.", 'At 12,34 something is drawn over him although he stands in front of it.',
      'He gets from one height to another at 12,34, and there are no stairs.', 'He gets off the floor at 12,34.',
    ]
    const walk: Walk = { of: '', wrong: at.map((s, i) => [i, i, s]), look: [] }, all = wrongs([], [], null, walk)
    expect(all.flatMap((r) => r.marks!.map((m) => m.x)).sort((a, b) => a - b)).toEqual(at.map((_, i) => i))
    expect(all.find((r) => r.say === 'Thor gets stuck somewhere.')!.marks).toHaveLength(3)
    for (const r of all) {
      expect(`${r.say} ${r.todo} ${r.marks!.map((m) => m.says)}`).not.toMatch(/\d|pixel|undefined/)
      expect([r.tool, r.page, r.there]).toEqual(['floor', 'finish', false])
    }
    // the spots are looked at below, and an island on the far side is nothing bad
    expect(wrongs([], [], null, { of: '', look: [], wrong: [[1, 2, "He can't get to the host at 1,2."], [3, 4, "There's floor at 3,4 (90 pixels) that he can't get to."]] })).toEqual([])
  })

  it('is quiet about a spot somebody has looked at, until something else is wrong there', () => {
    const say = ['the way is hardly wide enough for him at 100,100 and 200,200. move things apart, or close the gap with a closed block'], walk: Walk = { of: '', look: [], wrong: [[100, 104, 'He shakes at 100,104. The edge of the floor is rough there.']] }
    const all = wrongs(say, [], null, walk, { fine: [[104, 98, 'Somewhere Thor hardly fits through.']] })
    expect(all.map((r) => [r.say, r.marks!.map((m) => m.x)])).toEqual([['Somewhere Thor hardly fits through.', [200]], ['The edge of the floor is rough.', [100]]])
    expect(wrongs(say, [], null, undefined, { fine: [[100, 100, 'Somewhere Thor hardly fits through.'], [200, 200, 'Somewhere Thor hardly fits through.']] })).toEqual([])
  })

  it('sends somebody to the corners of the stairs when it knows them', () => {
    const say = ['stairs 2: there is no floor at the bottom of them'], stairs: Stairs = { 'stairs 2': [[0, 0], [20, 0], [20, 40], [0, 40]] }
    expect(wrongs(say, [], null, undefined, { stairs })).toMatchObject([{ say: 'Some stairs lead nowhere.', way: 'stairs', marks: [{ x: 10, y: 40 }] }])
    expect(wrongs([], [], null, { of: '', look: [], wrong: [[1, 2, "He can't get on or off the stairs at 1,2 at the top."]] })).toMatchObject([{ way: 'floor' }])
    // the host is only out of reach because of them, so they come first
    const both = wrongs([...say, "he can't stand at host (80,40), so it went 55 pixels away to 30,41"], [post('host', 30, 41, { placement: 'host' })], null, undefined, { stairs })
    expect(both.map((r) => [r.say, r.lost])).toEqual([['Some stairs lead nowhere.', true], ["Thor can't get to the host.", true]])
  })

  it('only asks about what looks odd', () => {
    const walk: Walk = { of: '', wrong: [], look: [[1, 2, "It looks like floor at 1,2 (46 pixels), and he can't go there."], [3, 4, "He walks over something at 3,4 that doesn't look like floor."], [5, 6, "He's almost gone behind something at 5,6."]] }
    expect(wrongs([], [], null, walk)).toEqual([])
    expect(asks(["he can't get to the floor at 59,239 (3853 pixels). join it with a path"], walk).map((m) => [m.x, m.says])).toEqual([[59, "Thor can't get here"], [1, 'Floor too?'], [3, 'Is this floor?']])
  })

  it('looks at every spot itself, the way the server does', () => {
    const f = floorOf(map('..........', '.aaaa.cc..', '.aaabccc..', '.aaaa.....', '......aaa.', '......aaa.'), 100, 60, [20, 20])
    expect([f.gets(25, 25), f.gets(70, 18), f.gets(75, 50), f.stands(75, 50)]).toEqual([true, true, false, true])
    const all = wrongs([], [post('host', 75, 50), post('corner', 30, 30), post('sign', 95, 5, { r: 6 }), post('yard', 5, 5, { kind: 'region', r: 1 })], f)
    expect(all.map((r) => [r.say, r.lost])).toEqual([["Thor can't get to the host.", true], ["Thor can't get to sign.", undefined]])
    // the host stands on floor that isn't joined, and the sign hangs in the air
    expect(all.map((r) => [r.page, r.pick])).toEqual([['finish', undefined], ['spots', 'sign']])
    // a piano can't be stood on, and he plays it from the floor in front of it
    expect(wrongs([], [post('piano', 95, 25, { r: 14, stand: [65, 25], meta: { ring: [-22, 0] } })], f)).toEqual([])
  })

  it('knows what to do about the sentences of the server', () => {
    const spots = [post('kitchen', 40, 50)]
    expect(fromServer("Thor can't walk to kitchen from where he starts.", spots)).toMatchObject({ page: 'finish', tool: 'floor', marks: [{ x: 40, y: 50, says: 'Kitchen is here' }] })
    expect(fromServer("There's no floor at kitchen, so Thor can never use it.", spots)).toMatchObject({ page: 'spots', pick: 'kitchen', todo: 'Drag kitchen to where Thor can walk.' })
    expect(fromServer("Thor can't stand where he starts, because there's no floor.", spots)).toMatchObject({ page: 'spots', tool: 'dock' })
  })
})

describe('where Thor stands at a spot', () => {
  const flat = floorOf(map('..........', 'aaaaaaaaaa', 'aaaaaaaaaa', 'aaaaaaaaaa', 'aaaaaaaaaa', '..........'), 100, 60, [50, 30]).stands
  it('is right on it when there is floor', () => expect(put({}, { x: 40.4, y: 30 }, flat)).toEqual({ x: 40, y: 30, r: 14, stand: [40, 30], facing: undefined, meta: undefined }))
  it('is next to somebody, and he looks at him', () => {
    expect(put({ placement: 'host', meta: { ring: [1, 1], mood: 'glad' } }, { x: 40, y: 30 }, flat)).toEqual({ x: 40, y: 30, r: 11, stand: [53, 37], facing: 'north-west', meta: { mood: 'glad', ring: [10, 5] } })
    expect(put({ placement: 'host' }, { x: 90, y: 30 }, flat)).toMatchObject({ stand: [77, 37], facing: 'north-east' })
  })
  it('is the closest floor when the spot is on a house, and E works there', () => {
    const q = put({}, { x: 50, y: 2 }, flat), [a, b] = q.stand!, ring = q.meta!.ring as [number, number]
    expect([a, b, q.facing]).toEqual([50, 10, 'north'])
    expect(Math.hypot(a - 50 - ring[0], b - 2 - ring[1])).toBeLessThan(q.r!)
  })
  it('is never further away than the game believes', () => {
    const tall = floorOf(Uint8Array.from({ length: 60 * 200 }, (_, i) => (i >= 60 * 150 ? 40 : 0)), 60, 200, [30, 180]).stands
    for (const y of [130, 100, 80, 66]) { const q = put({}, { x: 30, y }, tall); expect(q.stand).toBeDefined(); expect(Math.hypot(q.stand![0] - q.x, (q.stand![1] - q.y) / 0.72)).toBeLessThanOrEqual(54 + q.r!); expect(q.r).toBeLessThan(45) }
  })
})
