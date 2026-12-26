import { expect, test } from 'vitest'
import { add, change, type Now } from '../../src/finish/game/edit.ts'
import { cuts, isFar, tall } from '../../src/finish/game/far.ts'
import { FRESH, read, type Kept } from '../../src/finish/game/kept.ts'
import { dark } from '../../src/finish/game/Light.tsx'
import { named, only, starts, tops, whole } from '../../src/finish/game/python.ts'
import { START } from '../../src/paint/stage.ts'

const night = (k: Partial<Kept> = {}): Now => ({ kept: { ...FRESH, dark: 0.8, ...k }, place: START }), text = (rows: { text: string }[]) => rows.map((r) => r.text)
const light = { kind: 'light' as const, name: 'light', x: 120, y: 100, w: 14, h: 14, shines: 74 }

test('a scene from before is the same as ever', () => {
  const k = read(JSON.stringify(FRESH))
  expect(Object.keys(k)).not.toContain('dark')
  expect(Object.keys(k)).not.toContain('far')
  expect(Object.keys(k)).not.toContain('layers')
  expect(text(whole(k, START, {}, false, 'Hoops')).join('\n')).not.toMatch(/dark|shines|backs|pictures/)
})

test('the dark and the lights are kept, and nothing somebody wrote by hand breaks them', () => {
  const n = add(night({ far: 0.4, long: 3, layers: [{ look: 'hills', y: 60, slow: 0.6 }] }), light).now
  expect(read(JSON.stringify(n.kept))).toEqual(n.kept)
  const k = read(JSON.stringify({ ...n.kept, dark: 7, far: 'x', layers: [{ look: '../x' }, { look: 'hills', y: 1e9, slow: 9 }, null], things: [{ ...n.kept.things[1], shines: -4 }] }))
  expect([k.dark, k.far, k.layers]).toEqual([undefined, undefined, [{ look: 'hills', y: 300, slow: 0.5 }]])
  expect(k.things[0].shines).toBe(4)
})

test('the first time it gets dark Thor shines, and a light that is there stays the only one', () => {
  expect(dark({ kept: FRESH, place: START }, 0.8).kept.things[0].shines).toBe(90)
  const n = add({ kept: FRESH, place: START }, light).now, d = dark(n, 0.8)
  expect([d.kept.dark, d.kept.things[0].shines]).toEqual([0.8, undefined])
  expect(dark(d).kept).toEqual(n.kept)
})

test('the python says how dark it is and what shines, the way the finished games do', () => {
  let n = add(night(), light).now
  n = change(add(n, { kind: 'box', name: 'lamp', x: 300, y: 200, w: 20, h: 30, color: '#f0bd5c', shines: 60 }).now, ['t1'], { shines: 90 })
  expect(text(tops(n.kept, n.place, false))).toContain('darkness = 0.8')
  expect(text(starts(n.kept, {}))).toEqual(['self.thor = self.player(320, 250, shines=90)', 'self.light = Actor(None, 120, 93, shines=74)', 'self.lamp = Box(300, 200, 20, 30, "#f0bd5c", shines=60)'])
  expect(starts(n.kept, { lamp: 1 })[2].text).toBe('self.lamp = Actor("lamp", 300, 200, shines=60)')
  expect(named(n.kept, {}).map((o) => o.line)).toContain('self.light = Actor(None, 120, 93, shines=74)')
  // in the day nobody needs to know how far something shines
  expect(starts({ ...n.kept, dark: undefined }, {})[0].text).toBe('self.thor = self.player(320, 250)')
})

test('five lamps are a loop, and each light is in the middle of its dot', () => {
  let n = night()
  for (const x of [100, 200, 300]) n = add(n, { ...light, x }).now
  expect(text(starts(n.kept, {})).slice(1)).toEqual(['self.lights = []', 'for x in [100, 200, 300]:', '    self.lights.append(Actor(None, x, 93, shines=74))'])
})

test('the painting gets cut along its ground, and the back goes slower', () => {
  const k: Kept = { ...FRESH, long: 3, far: 0.4, layers: [{ look: 'hills', y: 60, slow: 0.6 }] }, rows = text(whole(k, START, {}, true, 'Run'))
  expect(tall(START)).toBe(168)
  expect(cuts(START)).toEqual([{ name: 'far', y: -42 }, { name: 'near', y: 126 }, { name: 'near_2', y: 294 }])
  expect(rows.slice(0, 7)).toEqual(['from minigame import Game, pictures', '', 'pictures("stage.png", 688, 168, "far near near_2", whole=True)', '', '', 'class MyGame(Game):', '    title = "Run"'])
  expect(rows.join('\n')).toContain('    backs = [("far", -42, 0.4), ("hills", 60, 0.6), ("near", 126, 1), ("near_2", 294, 1)]')
  expect(rows.join('\n')).not.toContain('scene =')
  // before there's a painting nothing can be cut, so only the rows in between are there
  expect(text(tops(k, START, false)).slice(0, 2)).toEqual(['scene = "stage"', 'backs = [("hills", 60, 0.6)]'])
  expect(only(k, START, {}, true, ['place']).rows[0].text).toBe('# over the class')
})

test('one screen, or a place that comes with the game, has nothing far away', () => {
  expect(isFar({ ...FRESH, far: 0.4 })).toBe(false)
  expect(isFar({ ...FRESH, far: 0.4, long: 2, scene: 'market' })).toBe(false)
  expect(isFar({ ...FRESH, long: 2 })).toBe(false)
  expect(isFar({ ...FRESH, long: 2, far: 0 })).toBe(true)
})
