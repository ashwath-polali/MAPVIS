import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { artOf, ends, called, movesOf, moveOrder, price, square, still, strip, stripIn, type Pix } from '../../src/paint/moves.ts'
import { orders } from '../../src/paint/orders.ts'
import { put, read } from '../../src/paint/words.ts'

const THINGS = [{ name: 'soup_pot', look: 'a small copper pot with two handles' }, { name: 'chest', look: 'a wooden chest with gold edges' }]
const LINES = ['soup pot, boil: boils over and puffs steam, again and again.', 'Chest, open: opens its lid slowly and stays open', 'chest, hop high: jumps up and lands again', 'my_bell, ring: swings to the left and to the right'].join('\n')

/** a picture with one block of color on it */
function pic(w: number, h: number, [x0, y0, bw, bh]: number[], color = [200, 120, 70]): Pix {
  const data = new Uint8ClampedArray(w * h * 4)
  for (let y = Math.max(0, y0); y < Math.min(h, y0 + bh); y++) for (let x = Math.max(0, x0); x < Math.min(w, x0 + bw); x++) data.set([...color, 255], (y * w + x) * 4)
  return { width: w, height: h, data }
}
const boxOf = (p: Pix) => { let x0 = p.width, y0 = p.height, x1 = 0, y1 = 0; for (let i = 0; i < p.width * p.height; i++) if (p.data[i * 4 + 3]) { const x = i % p.width, y = (i - x) / p.width; x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1) } return [x0, y0, x1 - x0, y1 - y0] }

describe('the lines under MOVES', () => {
  it('say who does it, what it is called in python and how it ends', () => {
    const { out, slips } = movesOf(LINES, THINGS, [], ['my_bell'])
    expect(slips).toEqual([])
    expect(out.map((m) => [m.key, m.how, m.jump])).toEqual([['soup_pot-boil', 'again', false], ['chest-open', 'stays', false], ['chest-hop_high', 'once', true], ['my_bell-ring', 'once', false]])
    expect(out[0].does).toBe('boils over and puffs steam, again and again')
  })

  it('are a part of paint.txt that somebody can leave out', () => {
    const file = 'THINGS\nsoup pot: a small copper pot with two handles\n\nHOST\nA cook.\n', more = put(file, 'MOVES', 'soup pot, boil: boils over')
    expect(read(file).faults.MOVES).toBeUndefined()
    expect(more).toBe('THINGS\nsoup pot: a small copper pot with two handles\n\nMOVES\nsoup pot, boil: boils over\n\nHOST\nA cook.\n')
    expect(read(more)).toMatchObject({ moves: [], wrong: [], faults: { MOVES: [{ say: 'Say a little more about what happens.' }] } })
    expect(read(put(file, 'MOVES', 'soup pot, boil: boils over the edge')).moves).toMatchObject([{ key: 'soup_pot-boil', look: 'a small copper pot with two handles' }])
  })

  it('get a sentence of their own when something is wrong with them', () => {
    const said = (line: string) => read(`THINGS\nsoup pot: a small copper pot\n\nMOVES\n${line}`).faults.MOVES?.map((f) => f.say)
    expect(said('soup pot boils over')).toEqual(['Write it like this: soup pot, boil: puffs steam'])
    expect(said('soup pot: boils over the edge')).toEqual(['Give it one short name, like boil.'])
    expect(said('spoon, spin: spins on its handle')).toEqual(["There's no picture called spoon."])
    expect(said('soup pot, boil: boils over the edge\nsoup pot, boil: gets very hot')).toEqual(['There are two moves called boil.'])
    expect(said(`soup pot, boil: ${'very '.repeat(120)}hot`)).toEqual(['103 letters too long.'])
    expect(said('soup pot, boil: boils like the one of Mrs. Baker')).toEqual(['No real names. Say what you see instead.'])
    expect(said('thor, wave: lifts one hand and waves')).toEqual(["There's no picture called thor."])
  })
})

it('finds the pictures of things and the finished moves between everything else', () => {
  expect(artOf({ 'art/star.png': 1, 'art/stage.png': 1, 'art/star-burst-8.png': 1, 'pictures/trophy.png': 1 })).toEqual(['star'])
  expect(stripIn('art/soup_pot-hop_high-12.png')).toEqual({ key: 'soup_pot-hop_high', who: 'soup_pot', many: 12 })
  expect([stripIn('art/star.png'), stripIn('pictures/star-burst-8.png')]).toEqual([null, null])
})

describe('an answer about what a thing does', () => {
  it('gets a name for python out of its first word', () => {
    for (const [said, name] of [['boils over', 'boil'], ['it opens its lid', 'open'], ['flies away', 'fly'], ['splashes water', 'splash'], ['bounces twice', 'bounce'], ['is shaking hard', 'shaking'], ['goes round', 'go'], ['Buzzes like a bee', 'buzz'], ['the lid falls off', 'fall'], ['', 'move'], ['presses down', 'press'], ['3 bubbles come out', 'bubble']]) expect([said, called(said, [])]).toEqual([said, name])
    expect(called('boils over', ['boil'])).toBe('boil_2')
    expect(called('boils over', ['boil', 'boil_2'])).toBe('boil_3')
  })

  it('ends the way somebody chose, and can be turned back again', () => {
    const line = 'soup pot, boil: boils over', how = (l: string) => movesOf(l, THINGS, []).out[0].how
    const round = ends(`${line} the edge`, 'again'), away = ends(round, 'stays'), back = ends(away, 'once')
    expect([round, away, back]).toEqual([`${line} the edge, again and again`, `${line} the edge, and stays like that`, `${line} the edge`])
    expect([round, away, back].map(how)).toEqual(['again', 'stays', 'once'])
    // what somebody typed in their own words goes away too
    expect(how(ends('chest, open: opens its lid and stays open', 'once'))).toBe('once')
    expect(ends('chest, open: opens its lid and stays open', 'stays')).toBe('chest, open: opens its lid and stays open')
    expect(ends('chest, spin: spins over and over', 'once')).toBe('chest, spin: spins')
    expect(ends('chest, open: opens its lid and it stays open.', 'again')).toBe('chest, open: opens its lid, again and again')
  })
})

describe('what goes out for a move', () => {
  const [boil, open, hop] = movesOf(LINES, THINGS, [], ['my_bell']).out
  it('starts from the still picture with room around it, and the feet stay where they are', () => {
    const p = pic(60, 60, [10, 12, 40, 30]), short = still(p, open), tall = still(p, hop)
    expect([short.pix.width, short.feet, boxOf(short.pix)]).toEqual([80, [40, 75], [20, 45, 40, 30]])
    expect([tall.pix.width, tall.feet]).toEqual([132, [66, 123]])
    expect(() => still(pic(10, 10, [0, 0, 0, 0]), open)).toThrow('nothing on this picture')
    expect(() => still(pic(256, 256, [10, 10, 230, 40]), open)).toThrow('too big to move')
  })

  it('costs 1, and 2 when something wide jumps or goes on and on', () => {
    expect([[40, 30, 8], [40, 30, 16], [112, 60, 16], [120, 60, 16], [120, 60, 8]].map(([w, h, n]) => price(n, square(w, h, n)))).toEqual([1, 1, 1, 2, 1])
  })

  it('comes back to the start only when it should, and says so', () => {
    const at = { cast: [] as string[] }, [a, b, c] = [boil, open, hop].map((m) => moveOrder(m, 'first', 132, at).body)
    expect([a.last_frame, b.last_frame, c.last_frame]).toEqual([undefined, undefined, 'first'])
    expect([a.frame_count, b.frame_count, c.frame_count]).toEqual([16, 8, 16])
    expect(b.description).toBe('opens its lid slowly and stays open. It stays in the same place, and everything happens inside of the picture.')
    expect(c.description).toContain('That happens in this order: the knees bend')
  })

  it('is seen from above when the game is', () => {
    const png = new Uint8Array(32), of = (game: string) => orders('moves', { words: read(`GAME\n${game}`), move: boil, still: png, file: () => null, ours: () => png, onto: () => png, rough: (b: Uint8Array) => b })[0].body.view
    expect([of('A kitchen seen from above.'), of('A kitchen.')]).toEqual(['low top-down', 'side'])
  })
})

describe('the pictures of a move', () => {
  const at = (x: number, y: number) => pic(64, 64, [22 + x, 40 + y, 20, 20]), feet: [number, number] = [32, 60]
  const hops = [0, 0, -4, -10, -14, -10, -4, 0, 0].map((y) => at(0, y))
  it('turn into one strip without the still ones at both ends', () => {
    const s = strip(hops, { how: 'once', jump: false }, feet)
    expect([s.used, s.many, s.top]).toEqual([[2, 3, 4, 5, 6], 5, null])
    // all of them are the same size, and the feet are in the middle at the bottom
    expect([s.pix.width, s.pix.height]).toEqual([5 * 20, 20 + 14])
    expect([...s.why]).toEqual([[1, 'not needed'], [7, 'not needed'], [8, 'not needed']])
  })

  it('leave out one that jumps out of line, and whatever somebody takes out', () => {
    const bad = hops.map((p, i) => (i === 4 ? pic(64, 64, [2, 2, 60, 58], [20, 200, 90]) : p)), s = strip(bad, { how: 'once', jump: false }, feet)
    expect([s.used, s.why.get(4)]).toEqual([[2, 3, 5, 6], 'too big'])
    expect(strip(hops, { how: 'once', jump: false }, feet, { without: [3] }).used).toEqual([2, 4, 5, 6])
    expect(() => strip(hops, { how: 'once', jump: false }, feet, { without: [2, 3, 4, 5] })).toThrow('Nothing moves')
  })

  it('stay at the top of a jump long enough to press a key there', () => {
    const s = strip(hops, { how: 'once', jump: true }, feet)
    expect(s.top).not.toBeNull()
    expect(s.times.reduce((a, b) => a + b, 0)).toBe(s.many)
    expect(s.many).toBeGreaterThan(s.used.length)
  })

  it('find the part of a loop where the end fits to the start', () => {
    const swing = Array.from({ length: 17 }, (_, i) => at(Math.round(10 * Math.sin((i * 2 * Math.PI) / 8)), 0)), s = strip(swing, { how: 'again', jump: false }, feet)
    expect(s.many).toBe(8)
    expect(s.used.at(-1)! - s.used[0]).toBe(7)
  })
})

// next to the real one, on a computer that has it:  ENGINE=<the engine repo> npx vitest run tests/paint/moves.test.ts
const engine = process.env.ENGINE ?? '', theirs = path.join(engine, 'scripts/paint/moves.mjs')
const ASK = `import(process.argv[1]).then((m) => {
  const { lines, things } = JSON.parse(require('node:fs').readFileSync(0, 'utf8')), all = m.movesOf(lines, things, 'none').out
  process.stdout.write(JSON.stringify(all.map((x) => ({ key: x.key, how: x.how, jump: !!x.jump, body: m.moveOrder(x, { it: 1 }, { side: m.sideOf(x), view: 'side', seed: 6, wish: ' Very important: bigger.' }).body }))))
})`
describe.skipIf(!engine || !existsSync(theirs))('npm run paint', () => {
  it('asks for the same thing, letter by letter', { timeout: 60_000 }, () => {
    const lines = [...LINES.split('\n').filter((l) => !l.startsWith('my_bell')), 'soup pot, tip: tips over to the left and stays there', 'chest, shake: shakes on and on'].join('\n')
    const r = spawnSync(process.execPath, ['-e', ASK, pathToFileURL(theirs).href], { input: JSON.stringify({ lines, things: THINGS }), encoding: 'utf8' })
    expect(r.stderr).toBe('')
    const now = movesOf(lines, THINGS, []).out.map((m) => ({ key: m.key, how: m.how, jump: m.jump, body: moveOrder(m, { it: 1 }, 132, { cast: [], wish: ' Very important: bigger.' }).body }))
    expect(JSON.parse(JSON.stringify(now))).toEqual(JSON.parse(r.stdout))
    expect(now).toHaveLength(5)
  })
})
