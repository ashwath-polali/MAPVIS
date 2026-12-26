// what the three students couldn't build: a bar that goes up while a key is held, lines that hang, squares, one square that stays open, a stage that goes on past the window
import { expect, test } from 'vitest'
import { put, repeated, type Now } from '../../src/finish/game/edit.ts'
import { hangs, NEW_PLACE, read, type Kept } from '../../src/finish/game/kept.ts'
import { listed, moved } from '../../src/finish/game/order.ts'
import { Round } from '../../src/finish/game/playing.ts'
import { whole } from '../../src/finish/game/python.ts'
import { becomes, GAMES } from '../../src/finish/game/ready.ts'

const game = (things: object[], more: object = {}): Kept => read(JSON.stringify({ v: 2, things: things.map((t, i) => ({ id: `t${i + 1}`, x: 100 + i * 60, y: 150, w: 20, h: 20, ...t })), walls: [], floor: { x: 0, y: 60, w: 640, h: 260 }, ...more }))
const size = () => ({ w: 40, h: 40 }), floor = { x: 0, y: 60, w: 640, h: 260 }
const run = (k: Kept, secs: number, each?: (r: Round, t: number) => void) => { const r = new Round(k, floor, size, () => 0.5); for (let t = 0; t < secs; t += 1 / 60) { each?.(r, t); r.step(1 / 60) } return r }
const text = (k: Kept) => whole(k, NEW_PLACE, {}, false, 'Hail', size).map((r) => r.text).join('\n'), now = (k: Kept): Now => ({ kept: k, place: NEW_PLACE })

const line = () => game([{ kind: 'thor' }, { kind: 'bar', name: 'line', w: 160, h: 16, does: [{ how: 'holds', start: 50, key: ' ', up: 40, down: -25 }, { how: 'when', is: 'full', then: [{ do: 'heart' }, { do: 'fill', n: -50 }] }, { how: 'when', is: 'empty', then: [{ do: 'heart' }, { do: 'fill', n: 50 }] }] }], { rules: { lives: 3 } })

test('a bar goes up while a key is held and down when it is let go', () => {
  const held = run(line(), 1, (r) => r.held.add(' ')), let_go = run(line(), 1)
  const bar = (r: Round) => r.bodies.find((b) => b.t.kind === 'bar')!.value
  expect(bar(held)).toBeGreaterThan(80)
  expect(bar(let_go)).toBeLessThan(30)
})

test('a full bar costs a heart once and starts over in the middle, without anybody naming the bar', () => {
  const r = run(line(), 1.6, (o) => o.held.add(' '))
  expect(r.lives).toBe(2)
  expect(r.bodies.find((b) => b.t.kind === 'bar')!.value).toBeLessThan(100)
  expect(text(line())).toMatch(/self\.fills\(self\.line, -50\)/)
})

test('several fall at the same moment and one square stays open', () => {
  const k = game([{ kind: 'thor', x: 40, y: 80 }, { kind: 'box', name: 'king', does: [{ how: 'falls', secs: 1, any: true, many: 7 }, { how: 'when', is: 'touch', then: [{ do: 'heart' }] }] }], { grid: { across: 4, down: 2 }, rules: { lives: 3 } })
  const r = run(k, 1.9), kings = r.bodies.filter((b) => b.t.name === 'king' && !b.gone && b.seen)
  expect(kings.length).toBe(7)
  expect(new Set(kings.map((b) => `${Math.round(b.x)} ${Math.round(b.y)}`)).size).toBe(7)
})

test('stars need a point, and without points they are the hearts that are left', () => {
  const pts = (n: number) => { const r = new Round(game([{ kind: 'thor' }, { kind: 'box', x: 105, y: 152, does: n ? [{ how: 'when', is: 'touch', then: [{ do: 'point', n }, { do: 'gone' }] }] : [{ how: 'when', is: 'click', then: [{ do: 'point', n: 1 }] }] }], { rules: { clock: 5, stars: [2, 4, 6] } }), floor, size); for (let t = 0; t < 5.5; t += 1 / 60) r.step(1 / 60); return r.over }
  expect(pts(0)?.stars).toBe(0)
  expect(pts(4)?.stars).toBe(2)
  const alone = run(game([{ kind: 'thor' }], { rules: { clock: 5, lives: 3 } }), 5.5)
  expect(alone.over).toMatchObject({ won: true, stars: 3 })
})

test('Thor walks through a door and one thing turns into another', () => {
  const k = game([{ kind: 'thor' }, { kind: 'box', name: 'door', x: 104, y: 152, does: [{ how: 'when', is: 'touch', then: [{ do: 'door', to: 't3' }, { do: 'into', to: 't4' }] }] }, { kind: 'box', name: 'roof', x: 500, y: 200 }, { kind: 'box', name: 'open door', x: 300, y: 300 }])
  const r = run(k, 0.2), at = (n: string) => r.bodies.find((b) => b.t.name === n)!
  expect([Math.round(r.hero!.x), Math.round(r.hero!.y)]).toEqual([Math.round(at('roof').x), Math.round(at('roof').y)])
  expect([at('door').seen, at('open door').seen, Math.round(at('open door').x)]).toEqual([false, true, Math.round(at('door').t.x)])
})

test('any key can do something, and the arrows stay with Thor', () => {
  const k = game([{ kind: 'thor' }, { kind: 'box', does: [{ how: 'when', is: 'key', key: 'e', then: [{ do: 'point', n: 3 }] }] }])
  expect(run(k, 0.2, (r, t) => { if (t === 0) r.press('e') }).score).toBe(3)
  expect(run(k, 0.2, (r, t) => { if (t === 0) r.press('q') }).score).toBe(0)
  expect(text(k)).toMatch(/['"]e['"]/)
})

test('the list never sorts itself, and a line stays where somebody lets go of it', () => {
  const k = game([{ kind: 'box', name: 'a' }, { kind: 'box', name: 'b' }, { kind: 'thor' }, { kind: 'box', name: 'c' }]), all = (o: Kept) => listed(o.things).map((t) => (t.kind === 'thor' ? 'Thor' : t.name)).join(' ')
  expect(all(k)).toBe('c Thor b a')
  expect(all(moved(k, 't1', 't3'))).toBe('c Thor a b')
  expect(all(moved(k, 't1', null))).toBe('a c Thor b')
  expect(all(moved(k, 't4', 't2'))).toBe('Thor b c a')
})

test('another kind of game keeps what somebody put in himself', () => {
  const [one, two] = GAMES, first = becomes(read('{}'), one), mine = { ...first, things: [...first.things, { ...game([{ kind: 'box', name: 'trout', x: 77, y: 99 }]).things[0], id: 't90' }] }, next = becomes(mine, two)
  expect(next.things.some((t) => t.name === 'trout' && t.x === 77)).toBe(true)
  expect(next.things.filter((t) => t.kind === 'thor').length).toBe(1)
  expect(becomes(first, two).things.length).toBe(two.things.length)
})

test('repeat puts them in a row or a circle, each one with a space', () => {
  const k = game([{ kind: 'box', name: 'post', x: 100, y: 200 }]), row = repeated(now(k), ['t1'], { many: 5, x: 40, y: 0, circle: false, far: 60 })
  expect(row.now.kept.things.map((t) => t.x)).toEqual([100, 140, 180, 220, 260])
  expect(repeated(now(k), ['t1'], { many: 4, x: 0, y: 0, circle: true, far: 60 }).now.kept.things.map((t) => [t.x, t.y])).toEqual([[100, 200], [160, 260], [100, 320], [40, 260]])
})

test('a line hangs in the middle and its ends stay where they are', () => {
  const way = hangs(100, 100, 300, 100, 40)
  expect([way[0], way.at(-1)]).toEqual([[100, 100], [300, 100]])
  expect(Math.max(...way.map(([, y]) => y))).toBeCloseTo(140, 0)
  const k = game([{ kind: 'rope', name: 'cable', x: 100, y: 100, to: [200, 0], sag: 40 }])
  expect(k.things[0]).toMatchObject({ kind: 'rope', to: [200, 0], sag: 40 })
  expect(text(k)).toMatch(/hangs\(/)
})

test('a stage of three screens is three screens wide, and Thor gets to its end', () => {
  const k = game([{ kind: 'thor', x: 1700 }], { long: 3 }), p = put(now(k), 't1', { x: 1880, y: 100, w: 40, h: 40 })
  expect(p.kept.things[0].x).toBeGreaterThan(1800)
  expect(text(k)).toMatch(/follow\(/)
})
