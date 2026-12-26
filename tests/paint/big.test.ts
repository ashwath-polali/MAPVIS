import { describe, expect, it } from 'vitest'
import { bigOnes, doubled, fitted, papers, sizesIn, turned, turnedIn, type Big } from '../../src/paint/big.ts'
import { costs, orders, restOf, sizesOf } from '../../src/paint/orders.ts'
import { read } from '../../src/paint/words.ts'

// things that are too big for the sheet, where everything comes back 42 pixels big

const box = (id: string, name: string, w: number, h: number, more = {}) => ({ id, name, kind: 'box', x: 100, y: 200, w, h, color: '#69747c', ...more })
const scene = (...things: object[]) => JSON.stringify({ v: 2, floor: null, walls: [], things })
const WORDS = 'GAME\nA dark harbor.\n\nTHINGS\npirate ship: a tall wooden ship with torn red sails\nstorm wall: a dark sky full of heavy clouds\ncannon ball: a round black iron ball\n'
const SCENE = scene(box('t1', 'pirate ship', 240, 180), box('t2', 'pirate ship 2', 120, 90), box('t3', 'storm wall', 640, 300), box('t4', 'cannon ball', 16, 16))
const files = (s: string) => (n: string) => (n === 'tool/stage.json' ? new TextEncoder().encode(s) : null)
const ask = (s: string, more = {}) => ({ words: read(WORDS), file: files(s), ours: () => new Uint8Array(32), onto: () => new Uint8Array(32), rough: (b: Uint8Array) => b, ...more })
const said = (o: { body: Record<string, unknown> }) => String(o.body.description)

describe('a thing that is big in the game', () => {
  it('gets two pictures of its own, and the others stay on the sheet', () => {
    const all = orders('things', ask(SCENE))
    expect(all.map((o) => [o.part, o.route, o.price])).toEqual([
      ['1', 'create-1-direction-object', 15], ['pirate_ship/1', 'create-image-pixen', 1], ['pirate_ship/2', 'create-image-pixen', 1], ['storm_wall/1', 'create-image-pixen', 1], ['storm_wall/2', 'create-image-pixen', 1]])
    expect(new Set(all[0].body.item_descriptions as string[])).toEqual(new Set(['a cannon ball, a round black iron ball'.replace('a cannon ball, ', '')]))
    expect(all[1].body).toMatchObject({ image_size: { width: 240, height: 180 }, no_background: true, detail: 'highly detailed' })
    expect(said(all[1])).toContain('a tall wooden ship with torn red sails')
    expect(all[1].body.seed).not.toBe(all[2].body.seed)
  })
  it('is a whole picture when its box is as big as the screen, and the second try is painted at half its size', () => {
    const [, , , one, two] = orders('things', ask(SCENE))
    expect(one).toMatchObject({ whole: true, body: { image_size: { width: 640, height: 300 }, no_background: false } })
    expect(two).toMatchObject({ whole: true, to: [640, 300], body: { image_size: { width: 320, height: 152 }, no_background: false } })
    expect(said(one)).toContain('filled from edge to edge')
  })
  it('costs 2, and the sheet only when something is on it', () => {
    const { things } = read(WORDS), sizes = sizesOf(files(SCENE)), ship = things.filter((t) => t.name === 'pirate_ship')
    expect([costs('things', things, sizes), costs('things', ship, sizes), costs('things', things), costs('things', [], sizes)]).toEqual([19, 2, 15, 15])
    expect(orders('things', ask(SCENE)).reduce((n, o) => n + o.price, 0)).toBe(19)
    expect(orders('things', ask(SCENE, { only: ['pirate_ship'] })).map((o) => o.part)).toEqual(['pirate_ship/1', 'pirate_ship/2'])
    expect(restOf({ pictures: [{ part: 'cannon_ball' }, { part: 'pirate_ship' }, { part: 'storm_wall' }, { part: 'storm_wall' }] }, things, sizes)).toBe(1)
  })
  it('never changes a sheet of a map without big things, or without a scene', () => {
    const small = scene(box('t1', 'pirate ship', 60, 90)), plain = JSON.stringify(orders('things', ask('nothing')))
    expect(JSON.stringify(orders('things', ask(small)))).toBe(plain)
    expect(JSON.stringify(orders('things', { ...ask(small), file: () => null }))).toBe(plain)
  })
  it('hears the wish, and has room for it', () => {
    expect(said(orders('things', ask(SCENE, { only: ['pirate_ship'], wish: 'the sails are too small' }))[0])).toContain('the sails are much bigger')
    const long = WORDS.replace('torn red sails', 'torn red sails '.repeat(140))
    expect(() => orders('things', { ...ask(SCENE), words: read(long) })).toThrow('letters too long')
  })
})

describe('how big it is', () => {
  const big = (w: number, h: number, whole = false): Big => ({ name: 'ship', look: 'a ship', w, h, whole })
  it('is the biggest one of all scenes', () => {
    expect(sizesIn([SCENE, null, scene(box('t1', 'cannon ball', 130, 130)), 'broken'])).toMatchObject({ pirate_ship: { w: 240, h: 180 }, pirate_ship_2: { w: 120, h: 90 }, cannon_ball: { w: 130, h: 130 } })
    expect(sizesIn([scene(box('t1', 'net', 300, 100, { plain: true }), { ...box('t2', 'x', 200, 90), kind: 'thing', look: 'whale' })])).toEqual({ whale: { w: 200, h: 90 } })
  })
  it('is something the painter can paint: a multiple of 4 and not too many pixels', () => {
    for (const [w, h] of [[101, 30], [180, 221], [300, 300], [257, 256], [480, 144], [1280, 40], [200, 600]]) for (const whole of [false, true]) for (const p of papers(big(w, h, whole))) {
      expect([p.w % 4, p.h % 4, p.w >= 44, p.h >= 44]).toEqual([0, 0, true, true])
      expect(p.w <= 688 && p.h <= 380 && (whole || p.w * p.h <= 65536)).toBe(true)
    }
    expect(papers(big(180, 220))[0]).toEqual({ w: 180, h: 220 })
    expect(papers(big(300, 300))[0]).toEqual({ w: 256, h: 256 })
  })
  it('gets doubled pixel by pixel', () => {
    const p = { w: 2, h: 1, rgba: Uint8Array.from([1, 1, 1, 255, 9, 9, 9, 255]) }
    expect([...doubled(p, [3, 2]).rgba].filter((_, i) => i % 4 === 0)).toEqual([1, 1, 9, 1, 1, 9])
  })
})

describe('cut out or a whole picture', () => {
  const see = (look: string, w: number, h: number) => bigOnes([{ name: 'a', look }], { a: { w, h } })[0].whole
  it('is what its size and its words say', () => {
    expect([see('a ship', 240, 180), see('a stormy sky', 640, 300), see('a stormy sky with nothing behind it', 640, 300), see('a map on a table, fills the whole picture', 200, 150), see('the background of a cave', 300, 200)]).toEqual([false, true, false, true, true])
  })
  it('turns round and back again', () => {
    const s = { w: 240, h: 180 }, on = turned('a ship', s, true)
    expect([on, turned(on, s, false), turned(on, s, true)]).toEqual(['a ship, fills the whole picture', 'a ship', 'a ship, fills the whole picture'])
    expect(turnedIn('anchor: old iron\npirate ship: a ship\n', { name: 'pirate_ship', look: 'a ship', ...s, whole: false }, true)).toBe('anchor: old iron\npirate ship: a ship, fills the whole picture\n')
    // the painter hears it in his own words
    expect(said(orders('things', { ...ask(SCENE), words: read(WORDS.replace('red sails', 'red sails, fills the whole picture')) })[1])).not.toContain('fills the whole picture')
  })
})

describe('the scene when the picture is there', () => {
  const at = (s: string) => JSON.parse(s).things.map((t: { scale?: number }) => t.scale)
  it('keeps everything as big as it was, and the biggest one pixel for pixel', () => {
    expect(at(fitted(SCENE, 'pirate_ship', { w: 228, h: 170 }, { w: 240, h: 180 }))).toEqual([undefined, 0.53, undefined, undefined])
  })
  it('takes the pull away from a little picture that got a big one', () => {
    const s = scene({ ...box('t1', 'whale', 200, 100), kind: 'thing', look: 'whale', scale: 4.76 })
    expect(at(fitted(s, 'whale', { w: 196, h: 94 }, { w: 200, h: 100 }))).toEqual([undefined])
  })
  it('pulls one that no painter paints that big', () => {
    expect(at(fitted(scene(box('t1', 'sky', 1280, 300)), 'sky', { w: 688, h: 161 }, { w: 1280, h: 300 }))).toEqual([1.86])
  })
  it('leaves a scene alone that has nothing to change', () => expect(fitted(SCENE, 'cannon_ball', { w: 16, h: 16 }, { w: 16, h: 16 })).toBe(SCENE))
})
