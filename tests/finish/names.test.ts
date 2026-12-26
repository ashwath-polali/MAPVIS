import { describe, expect, it } from 'vitest'
import { bits, parts } from '../../src/finish/code/python.ts'
import { apart, asks, sayMissing, sayUnused } from '../../src/finish/game/asks.ts'
import { read } from '../../src/finish/game/kept.ts'

// the Scene and the code only know each other by names, so both sides have to notice when one of them is missing

const GAME = `"""A game. Actor("nobody", 1, 2) is only in the words up here."""
from minigame import Actor, Ball, Game


class MyGame(Game):
    title = "Shoot"

    def start(self):
        # Actor("ghost", 5, 5) isn't there yet
        self.ball = Ball("ball", 320, 268)
        self.goalie = Actor("goalie", 320, 120)
        self.crowd = [Actor("fan%d" % i, 40 * i, 90) for i in range(3)]
        self.lights()

    def lights(self):
        self.lamp = Actor('lamp', 60, 200)

    def update(self, dt):
        if self.clock > 9:
            Actor("late", 1, 1)
`
const FILES = [{ name: 'game.py', text: GAME }]
const scene = (...names: string[]) => read(JSON.stringify({ v: 2, things: [{ id: 't0', name: 'Thor', kind: 'thor', x: 320, y: 250 }, ...names.map((name, i) => ({ id: `t${i + 1}`, name, kind: 'box', x: 100 + i * 50, y: 200, w: 20, h: 20 }))] }))

describe('the names on the Scene and in the code', () => {
  it('whoever has to be there from the start gets found, with the line and the place', () => {
    expect(asks(FILES)).toEqual([
      { name: 'ball', file: 'game.py', line: 10, x: 320, y: 268 },
      { name: 'goalie', file: 'game.py', line: 11, x: 320, y: 120 },
      { name: 'lamp', file: 'game.py', line: 16, x: 60, y: 200 },
    ])
  })
  it('a name that is only in the code, and a thing the code never uses', () => {
    const { missing, unused } = apart(FILES, [scene('ball', 'lamp', 'whistle')], {})
    expect(missing.map(sayMissing)).toEqual([`Your code asks for "goalie", and there's nobody called that on the Scene.`])
    expect(unused.map(sayUnused)).toEqual([`"whistle" is on the Scene, and your code doesn't use it yet.`])
  })
  it('nothing to say when both know the same names, also when they are written a bit differently', () => {
    expect(apart(FILES, [scene('Ball', 'Goalie', 'lamp')], {})).toEqual({ missing: [], unused: [] })
  })
  it('a name can stand on the Scene of another year', () => {
    expect(apart(FILES, [scene('ball', 'lamp'), scene('goalie')], {}).missing).toEqual([])
  })
  it('without any code nobody is missing, and an empty Scene misses all of them', () => {
    expect(apart([], [scene('ball')], {}).missing).toEqual([])
    expect(apart(FILES, [scene()], {}).missing.map((a) => a.name)).toEqual(['ball', 'goalie', 'lamp'])
  })
})

describe('reading Python', () => {
  it('finds the classes and what is in them, and nothing out of the words', () => {
    expect(parts(GAME).map((p) => [p.kind, p.name, p.line])).toEqual([['class', 'MyGame', 5], ['def', 'start', 8], ['def', 'lights', 15], ['def', 'update', 18]])
  })
  it('every letter stays, whatever color it gets', () => {
    for (const text of [GAME, 'x = "a # b"  # c\n', "s = '''long\nwords'''\ny = 1.5\n", 'broken = "never closed\nnext = 2\n', '']) expect(bits(text).map(([, s]) => s).join('')).toBe(text)
  })
})
