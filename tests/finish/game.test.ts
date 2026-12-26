import { expect, test } from 'vitest'
import { add, addWall, beside, intoPlace, lineUp, onto, outOfPlace, pulled, put, shift, snap, sort, spread, twice, without, type Now } from '../../src/finish/game/edit.ts'
import { base, called, FRESH, lookOf, read, type Thing } from '../../src/finish/game/kept.ts'
import { names, only, starts, whole } from '../../src/finish/game/python.ts'
import { step, stuck } from '../../src/finish/game/walk.ts'
import { START } from '../../src/paint/stage.ts'

const size = (t: Thing) => ({ w: t.w, h: t.h }), box = (name: string, x: number, y: number, more: object = {}) => ({ kind: 'box' as const, name, x, y, w: 40, h: 36, color: '#2f918b', ...more })
const with_ = (...all: Parameters<typeof add>[1][]): Now => all.reduce((n, t) => add(n, t).now, { kept: { ...FRESH, things: [] }, place: START } as Now)

test('a game nobody touched has Thor in it', () => {
  expect(read(null).things.map((t) => t.kind)).toEqual(['thor'])
  expect(read('{oops')).toBe(FRESH)
})

test('the file from before the page had a list opens with everything on it', () => {
  const k = read(JSON.stringify({ spots: [{ name: 'the_hoop', x: 500, y: 200 }, { name: 'girl_braids', x: 100, y: 250, here: { who: 'girl-braids' } }, { name: 'ball', x: 300, y: 260, here: { thing: 'ball' } }], floor: [16, 140, 624, 290], walls: [[100, 150, 160, 180]] }))
  expect(k.things.map((t) => [t.name, t.kind, t.look, t.x, t.y])).toEqual([['the hoop', 'box', undefined, 500, 200], ['girl braids', 'who', 'girl-braids', 100, 250], ['ball', 'thing', 'ball', 300, 260]])
  expect(k.floor).toEqual({ x: 16, y: 140, w: 608, h: 150 })
  expect(k.walls).toEqual([{ id: 'w1', x: 100, y: 150, w: 60, h: 30 }])
  // and what was saved opens the same way again
  expect(read(JSON.stringify(k))).toEqual(k)
})

test('nothing somebody wrote by hand breaks the page', () => {
  const k = read(JSON.stringify({ v: 2, things: [{ kind: 'box', x: 'a' }, { kind: 'dragon', x: 1, y: 1 }, { kind: 'box', x: 1e9, y: 5, w: -4, h: 9e9, color: 'red', angle: 1e5 }], walls: [null, { x: 1 }], floor: 'big', scene: 'moon' }))
  expect(k.things).toEqual([{ id: 't1', kind: 'box', name: 'thing', x: 4480, y: 5, w: 2, h: 600, angle: 360 }])
  expect([k.walls, k.floor, k.scene]).toEqual([[], null, undefined])
})

test('python calls things like people do, and never like something every game has', () => {
  const n = with_(box('left hoop', 1, 1), box('clock', 1, 1), box('for', 1, 1), box('2 balls', 1, 1), box('lamp', 1, 1), box('lamp', 1, 1))
  expect([...names(n.kept.things).values()]).toEqual(['left_hoop', 'the_clock', 'the_for', 'a2_balls', 'lamp', 'lamp_2'])
  expect(called('lamp', ['lamp', 'lamp 2'])).toBe('lamp 3')
  expect(base('left hoop 3')).toBe('left_hoop')
})

test('the lines are the ones from practice and examples', () => {
  const n = with_({ kind: 'thor', name: 'Thor', x: 320, y: 250, w: 16, h: 36 }, box('hoop', 520, 160, { w: 60, h: 90, color: '#9c4338' }), { kind: 'who', name: 'coach', look: 'girl-braids', x: 90, y: 250, w: 1, h: 1, flip: true }, { kind: 'words', name: 'sign', text: 'He said "go"', x: 320, y: 60, w: 1, h: 1, size: 2 })
  expect(starts(n.kept, {}).map((r) => r.text)).toEqual([
    'self.thor = self.player(320, 250)', 'self.hoop = Box(520, 160, 60, 90, "#9c4338")', 'self.coach = Actor("girl-braids", 90, 250, flip=True)', 'self.the_sign = Words("He said \\"go\\"", 320, 60, size=2)',
  ])
  // somebody painted the hoop in the meantime, and the box is its picture now
  expect(starts(n.kept, { hoop: 1 })[1].text).toBe('self.hoop = Actor("hoop", 520, 160)')
  expect(lookOf({ ...n.kept.things[1], plain: true }, { hoop: 1 })).toBeNull()
})

test('three of the same are a loop, and two are two lines', () => {
  let n = with_(box('lamp', 100, 120))
  n = twice(n, ['t1'], 80, 0).now
  expect(starts(n.kept, {})).toHaveLength(2)
  n = twice(n, ['t2'], 80, 0).now
  expect(starts(n.kept, {}).map((r) => r.text)).toEqual(['self.lamps = []', 'for x in [100, 180, 260]:', '    self.lamps.append(Box(x, 120, 40, 36, "#2f918b"))'])
  n = shift(n, ['t3'], 0, 20)
  expect(starts(n.kept, {})[1].text).toBe('for x, y in [(100, 120), (180, 120), (260, 140)]:')
})

test('all of it is a file that runs, and one thing is only its own lines', () => {
  let n = with_({ kind: 'thor', name: 'Thor', x: 320, y: 250, w: 16, h: 36 }, box('bench', 200, 200, { w: 200, h: 40 }))
  n = addWall(n, { x: 100, y: 160, w: 200, h: 40 }).now
  n = intoPlace(n, 't2').now
  const text = whole(n.kept, n.place, {}, false, 'Hoops').map((r) => r.text)
  expect(text).toEqual(['from minigame import Game', '', '', 'class MyGame(Game):', '    title = "Hoops"', '    scene = "stage"', '    painted = [("bench", 100, 160, 200, 40)]', '    bounds = (16, 134, 624, 292)', '    walls = [(100, 160, 200, 40)]', '', '    def start(self):', '        self.thor = self.player(320, 250)', '', '    def press(self, key):', '        if key == "space":', '            self.thor.jump()'])
  // a painting has the bench in it already
  expect(whole(n.kept, n.place, {}, true, 'Hoops').some((r) => /painted/.test(r.text))).toBe(false)
  expect(only(n.kept, n.place, {}, false, ['w1'])).toMatchObject({ rows: [{ text: 'walls = [(100, 160, 200, 40)]' }] })
  expect(only(n.kept, n.place, {}, false, ['t1']).rows.map((r) => r.text)).toEqual(['# in start', 'self.thor = self.player(320, 250)', '', '# in press', 'if key == "space":', '    self.thor.jump()'])
  const back = outOfPlace(n, 'p0')
  expect(back.now.kept.things.at(-1)).toMatchObject({ name: 'bench', x: 200, y: 200, w: 200, h: 40 })
  expect(back.now.place.shapes).toEqual([])
})

test('a long list has a line for each, and a part of it brings all of it', () => {
  let n = with_()
  for (let i = 0; i < 6; i++) n = addWall(n, { x: 100 * i, y: 100 + i, w: 50, h: 20 }).now
  const { rows } = only(n.kept, n.place, {}, false, ['w3'])
  expect(rows[0].text).toBe('walls = [')
  expect(rows).toHaveLength(8)
  expect(rows.at(-1)!.text).toBe(']')
})

test('moving, lining up and sizing', () => {
  let n = with_(box('a', 100, 100), box('b', 200, 130), box('c', 420, 90))
  expect(lineUp(n, ['t1', 't2', 't3'], 'bottom', size).kept.things.map((t) => t.y)).toEqual([130, 130, 130])
  expect(spread(n, ['t1', 't2', 't3'], 'x', size).kept.things.map((t) => t.x)).toEqual([100, 260, 420])
  expect(put(n, 't1', { x: 10, y: 20, w: 100, h: 50 }).kept.things[0]).toMatchObject({ x: 60, y: 70, w: 100, h: 50 })
  expect(sort(n, 't3', 't1').kept.things.map((t) => t.name)).toEqual(['c', 'a', 'b'])
  n = without(n, ['t2', 'floor'])
  expect(n.kept.things.map((t) => t.id)).toEqual(['t1', 't3'])
  // left edge of this one is three pixels from the left edge of the other, so it jumps there and a line says so
  const s = snap({ x: 103, y: 300, w: 20, h: 20 }, [{ x: 100, y: 10, w: 60, h: 20 }], 4)
  expect([s.dx, s.dy, s.guides]).toEqual([-3, 0, [{ x: 100, from: 10, to: 320 }]])
  expect(pulled({ x: 0, y: 0, w: 100, h: 50 }, 1, 1, 100, 0, true)).toEqual({ x: 0, y: 0, w: 200, h: 100 })
  expect(pulled({ x: 0, y: 0, w: 100, h: 50 }, 1, 0, -130, 0)).toEqual({ x: -30, y: 0, w: 30, h: 50 })
})

// these came out of minigame.py itself: where he starts, the arrow keys, how many steps, how fast, and where he ends up
const REAL: [number[], number[], number, number, number[]][] = [[[320, 250], [-1, 0], 60, 150, [170, 250]], [[320, 250], [1, 0], 60, 150, [390, 250]], [[320, 250], [-1, -1], 80, 150, [178.58, 136.864]], [[230, 260], [0, -1], 60, 150, [230, 240]], [[320, 250], [0, 1], 60, 150, [320, 290]], [[320, 250], [1, 1], 30, 300, [390.71, 288.891]], [[192, 220], [1, 0], 10, 150, [192, 220]]]
test('Thor walks like in the game', () => {
  const room = { floor: { x: 16, y: 136, w: 608, h: 156 }, walls: [{ x: 200, y: 200, w: 60, h: 40 }, { x: 400, y: 150, w: 20, h: 142 }] }
  for (const [[x, y], [dx, dy], many, speed, to] of REAL) {
    let at = { x, y }
    for (let i = 0; i < many; i++) at = step(room, at, dx, dy, speed)
    expect([Math.round(at.x * 1000) / 1000, Math.round(at.y * 1000) / 1000]).toEqual(to)
  }
  expect(stuck(room, { x: 320, y: 250 })).toBe('')
  expect(stuck(room, { x: 230, y: 220 })).toBe('Thor stands in a wall.')
  expect(stuck(room, { x: 320, y: 100 })).toBe("Thor isn't on the floor.")
})

test('a copy lies right next to the first one, as far as that is wide, and never off the picture', () => {
  expect(beside({ x: 10, y: 100, w: 200, h: 50 })).toEqual([200, 0])
  expect(beside({ x: 400, y: 100, w: 200, h: 50 })).toEqual([-200, 0])
  expect(beside({ x: 20, y: 100, w: 600, h: 50 })).toEqual([0, 50])
  expect(beside({ x: 20, y: 240, w: 600, h: 50 })).toEqual([0, -50])
})
test('what somebody pastes has its middle where the mouse is', () => {
  expect(onto({ x: 10, y: 10, w: 40, h: 20 }, { x: 300, y: 150 })).toEqual([270, 130])
  expect(onto({ x: 10, y: 10, w: 40, h: 20 }, { x: 639, y: 1 })).toEqual([590, -10])
})
