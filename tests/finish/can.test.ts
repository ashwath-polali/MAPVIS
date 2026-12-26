import { expect, test } from 'vitest'
import { CAN, find, lineFor, readIt, WANTS } from '../../src/finish/game/can.ts'

// if every function exists and every line is really in that game is what src/finish/tools/can.py looks at, because it needs the islands repo
test('everything somebody can want has a few lines, each with a sentence and a game', () => {
  expect(WANTS).toEqual(['Show something', 'Move something', 'Ask the player', 'Sound', 'Hearts and points', 'Light and dark', 'Camera', 'Time and luck', 'Before it starts'])
  for (const w of WANTS) expect(CAN.filter((c) => c.want === w).length, w).toBeGreaterThan(4)
  for (const c of CAN) {
    expect(c.say, c.line).toMatch(/^[A-Z0-9][^—–;]{3,80}$/)
    expect(c.say).not.toMatch(/\.$| - /)
    expect(c.line.trim()).toBe(c.line)
    expect(c.row).toBeGreaterThan(0)
  }
  expect(new Set(CAN.map((c) => c.line)).size).toBe(CAN.length)
})

test('what nobody ever finds out about is in there', () => {
  const all = CAN.map((c) => c.line).join('\n')
  for (const f of ['demo', 'sounds_like', 'darkness', 'tap', 'freeze', 'earn', 'camera', 'attach', 'steer', 'fade', 'best', 'music', 'until', 'shake', 'burst', 'cheer', 'swings', 'flash', 'turn', 'instruments']) expect(all, f).toMatch(new RegExp(`\\b${f}\\b`))
})

test('people look for their own words', () => {
  const lines = (s: string) => find(s).map((c) => c.line)
  expect(lines('timer')).toContain('clock = 90')
  expect(lines('dark')[0]).toMatch(/dark/)
  expect(lines('health')).toContain('lives = 3')
  expect(lines('explosion')[0]).toMatch(/burst/)
  expect(lines('jump')[0]).toMatch(/jump/)
  expect(lines('high score')).toEqual(['self.best("dots", self.hits)'])
  expect(find('xylophon')).toEqual([])
  expect(find('  ')).toHaveLength(CAN.length)
  expect(find('', 'Sound').every((c) => c.want === 'Sound')).toBe(true)
})

test('whoever is chosen on the Scene is in the line already', () => {
  const [glide] = find('glide'), [clock] = find('countdown clock')
  expect(lineFor(glide, 'red_boat')).toBe('self.red_boat.glide(700, 60, 1.2)')
  expect(lineFor(glide)).toBe('self.gull.glide(700, 60, 1.2)')
  expect(lineFor(clock, 'red_boat')).toBe(clock.line)
  expect(readIt(glide)).toBe(`/map/aapi-club/code?file=row.py&line=${glide.row}`)
  expect(readIt(CAN.find((c) => c.at.startsWith('examples/'))!)).toBeNull()
})
