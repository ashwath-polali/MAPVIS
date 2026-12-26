import { beforeEach, describe, expect, it } from 'vitest'
import { read, write } from '../src/blocks/file.ts'
import { Hands } from '../src/blocks/hands.ts'
import type { Block, Plan } from '../src/blocks/plan.ts'
import { LANDS } from '../src/blocks/start/lands.ts'
import { Desk, EMPTY } from '../src/page/desk.ts'
import type { Shelf } from '../src/page/store.ts'
import { MOST, Store, newKey } from '../src/page/store.ts'

/** a browser that holds so many letters */
class Room implements Shelf {
  all = new Map<string, string>()
  room: number
  constructor(room = 5e6) { this.room = room }
  getItem(k: string) { return this.all.get(k) ?? null }
  removeItem(k: string) { this.all.delete(k) }
  setItem(k: string, v: string) {
    const used = [...this.all].reduce((s, [q, t]) => s + (q === k ? 0 : q.length + t.length), 0)
    if (used + k.length + v.length > this.room) throw new Error('full')
    this.all.set(k, v)
  }
}

const FEW: Plan = { id: 'few', name: 'A little one', about: 'three trees', blocks: [{ kind: 'land', round: [0, 0, 9, 7], h: 2 }, { kind: 'tree', at: [1, 1] }, { kind: 'tree', at: [4, 1] }] }
const land = (h: number): Block => ({ kind: 'land', round: [0, 0, 20, 16], h }), tree = (x: number, y: number): Block => ({ kind: 'tree', at: [x, y] })
let shelf: Room, tab: Room, time: number

/** the page, opened the way Page.tsx does it. `past` is what the browser kept for undo */
function page(past?: { before: Plan[]; after: Plan[] }, own = tab): Desk {
  const store = new Store(shelf, own, () => ++time), first = store.takeOver(), last = store.last(), plan = last?.plan ?? first ?? EMPTY
  const hands = new Hands({ ...plan, key: plan.key ?? newKey() }), desk = new Desk(hands, store, last?.tab ?? newKey())
  hands.pencil = true
  hands.changed = () => void (hands.busy || desk.told())
  if (past) hands.addPast(past.before, past.after)
  return desk
}
/** somebody draws something of their own */
function draw(desk: Desk) {
  desk.hands.make({ blocks: [land(3)], made: [] })
  desk.hands.make({ blocks: [...desk.hands.plan.blocks, tree(3, 2)], made: [] })
  desk.hands.rename('Whale island', true)
  return desk.hands.plan
}

beforeEach(() => {
  shelf = new Room()
  tab = new Room()
  time = 0
})

describe('nothing takes a drawing away without a way back', () => {
  const ways: [string, (d: Desk) => void][] = [
    ['one of our islands', (d) => d.copy(LANDS[1])],
    ['a file', (d) => d.copy(read(write(FEW)))],
    ['new', (d) => d.fresh()],
    ['an island from the list', (d) => d.mine(d.store.list().find((s) => s.key !== d.hands.plan.key)!.key)],
    ['deleting everything', (d) => (d.hands.key('a', { ctrl: true }), d.hands.key('delete'))],
    ['another name', (d) => (d.hands.rename('x', true), d.hands.rename('', false))],
    ['moving the land', (d) => (d.hands.choose([0]), d.hands.nudge(3, 0))],
  ]
  for (const [name, lose] of ways)
    it(`${name}, and undo brings it back`, () => {
      const d = page()
      draw(d)
      d.fresh()
      const mine = draw(d)
      lose(d)
      expect(d.hands.plan).not.toEqual(mine)
      d.hands.undo()
      expect(d.hands.plan).toEqual(mine)
      expect(d.store.load(mine.key!)).toEqual(mine)
      expect(d.store.list().some((s) => s.key === mine.key && s.name === 'Whale island')).toBe(true)
    })

  it('three islands in a row go back one after the other, and forward again', () => {
    const d = page(), mine = draw(d)
    d.copy(FEW)
    d.fresh()
    d.copy(FEW)
    const last = d.hands.plan
    for (let i = 0; i < 3; i++) d.hands.undo()
    expect(d.hands.plan).toEqual(mine)
    for (let i = 0; i < 3; i++) d.hands.redo()
    expect(d.hands.plan).toEqual(last)
  })

  it('an island that is swapped is in the list, and so is the copy', () => {
    const d = page(), mine = draw(d)
    d.copy(FEW)
    expect(d.store.list().map((s) => s.name)).toEqual([FEW.name, 'Whale island'])
    expect(d.hands.plan.key).not.toBe(mine.key)
  })

  it("what somebody else saved comes in, and the tool and what's chosen stay", () => {
    const d = page(), mine = draw(d)
    let other = false
    d.hands.choose([1])
    d.hands.changed = () => void (d.hands.busy || (other ||= d.told()))
    d.comes({ ...mine, key: undefined, blocks: [...mine.blocks, tree(-4, 1)] })
    expect([other, d.hands.plan.key, d.hands.plan.blocks.length, d.hands.chosen]).toEqual([false, mine.key, 3, [1]])
    expect(d.hands.canUndo).toBe(true)
    // the tree he had chosen is another one now
    d.comes({ ...mine, blocks: [land(3), tree(9, 9)] })
    expect(d.hands.chosen).toEqual([])
    const watches = page(undefined, new Room())
    watches.comes(mine)
    expect([watches.hands.plan.blocks.length, watches.hands.canUndo]).toEqual([2, false])
  })

  it('undo never makes the island in the list worse', () => {
    const d = page(), mine = draw(d)
    for (let i = 0; i < 9; i++) d.hands.undo()
    expect(d.hands.plan.blocks).toEqual([])
    expect(d.store.load(mine.key!)!.blocks).toEqual(mine.blocks)
  })
})

describe('closing the page', () => {
  it('the island and undo are still there', () => {
    const d = page(), mine = draw(d)
    d.copy(FEW)
    const e = page(structuredClone(d.hands.past))
    expect(e.hands.plan).toEqual(d.hands.plan)
    e.hands.undo()
    expect(e.hands.plan).toEqual(mine)
  })

  it('without undo it is still in the list', () => {
    const d = page(), mine = draw(d)
    d.fresh()
    const e = page()
    expect(e.hands.plan.blocks).toEqual([])
    e.mine(e.store.list()[0].key)
    expect(e.hands.plan).toEqual(mine)
  })

  it('two tabs each go on with their own island', () => {
    const a = page(), one = draw(a), other = new Room(), b = page(undefined, other)
    b.copy(FEW)
    expect(page().hands.plan).toEqual(one)
    expect(page(undefined, other).hands.plan).toEqual(b.hands.plan)
  })

  it('a second tab with the same island goes on with a copy, and undo stays in that copy', () => {
    const a = page(), mine = draw(a), b = page(undefined, new Room()), old = a.hands.past
    let told = 0
    b.apart()
    b.hands.changed = () => void (b.hands.busy || (told += Number(b.told())))
    // what undo had before the page was opened can come later than that
    b.hands.addPast(old.before, old.after)
    expect(b.hands.plan.key).not.toBe(mine.key)
    b.hands.undo()
    b.hands.undo()
    expect(told).toBe(0)
    expect(b.hands.plan.blocks.length).toBe(1)
    expect(a.store.load(mine.key!)).toEqual(mine)
  })

  it('an island from the first version of the page moves to the list', () => {
    const old = { id: 'island', name: 'The one from before', blocks: [land(3), tree(1, 1)] }
    shelf.setItem('mapvis.island', JSON.stringify(old))
    const d = page()
    expect(d.hands.plan).toEqual({ ...old, key: d.hands.plan.key })
    d.fresh()
    page()
    expect(page().store.list().map((s) => s.name)).toEqual(['The one from before'])
  })
})

describe('the list', () => {
  it('keeps the last twenty, and the oldest goes first', () => {
    const d = page(), names: string[] = []
    for (let i = 0; i < MOST + 3; i++) {
      d.fresh()
      d.hands.make({ blocks: [land(i + 1)], made: [] })
      d.hands.rename(`island ${i}`, true)
      names.unshift(`island ${i}`)
    }
    expect(d.store.list().map((s) => s.name)).toEqual(names.slice(0, MOST))
    expect([...shelf.all.keys()].filter((k) => k.startsWith('mapvis.island.')).length).toBe(MOST)
  })

  it('a full browser gives away the oldest and never the one on the table', () => {
    shelf = new Room(JSON.stringify(FEW).length * 5)
    const d = page()
    for (let i = 0; i < 9; i++) d.copy(FEW)
    const last = d.hands.plan
    expect(d.store.load(last.key!)).toEqual(last)
    expect(d.store.list()[0].key).toBe(last.key)
    expect(d.store.list().length).toBeLessThan(5)
    expect(d.store.full).toBe(false)
    for (const s of d.store.list()) expect(d.store.load(s.key)).not.toBeNull()
  })

  it('says so when there is no room at all', () => {
    shelf = new Room(100)
    tab = new Room(100)
    const d = page()
    d.copy(FEW)
    expect(d.store.full).toBe(true)
    d.hands.undo()
    expect(d.hands.plan.blocks).toEqual([])
  })

  it('an empty ocean is not an island', () => {
    const d = page()
    d.fresh()
    d.hands.rename('nothing yet', true)
    expect(d.store.list()).toEqual([])
  })
})

it('the place in the list never gets into the file', () => {
  const d = page(), mine = draw(d)
  expect(write(mine)).not.toContain(mine.key!)
  expect(read(write(mine)).key).toBeUndefined()
})
