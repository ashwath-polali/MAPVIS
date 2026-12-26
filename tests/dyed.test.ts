import { describe, expect, it } from 'vitest'
import { artOf } from '../src/blocks/art.ts'
import { color } from '../src/blocks/draw/colors.ts'
import { read } from '../src/blocks/file.ts'
import { Hands } from '../src/blocks/hands.ts'
import { cardOf, dyedCard } from '../src/blocks/painted.ts'
import type { Plan } from '../src/blocks/plan.ts'
import type { Card } from '../src/blocks/things/card.ts'

/** pale wood in five shades, a red rope and a blue net */
const COLORS = ['#2a1c18', '#6b5440', '#9a8264', '#c4ab87', '#ecdcb8', '#c22f2a', '#2a62c8']
const card = () => {
  const cells = Uint8Array.from({ length: 24 * 24 }, (_, i) => (i % 24 === 20 ? 6 : i % 24 === 22 ? 7 : 1 + (Math.floor(i / 24) % 5)))
  return { size: [2, 0.1, 2], at: [0, 0, 0], painted: 'whale skull', art: { front: artOf(cells, 24, 24, COLORS) } } as unknown as Card
}
const front = (p: Card) => p.art.front.colors, blue = (c: string) => { const [r, , b] = color(c); return b - r }

describe('a painted thing in another color', () => {
  it('gets shades of that color, from dark to bright, and keeps the rope and the net', () => {
    const now = front(dyedCard(card(), '#4a7ab8'))
    expect(now.slice(5)).toEqual(COLORS.slice(5))
    expect(now.slice(1, 4).every((c) => blue(c) > 20)).toBe(true)
    const sum = now.slice(0, 5).map((c) => { const [r, g, b] = color(c); return r + g + b })
    expect(sum).toEqual([...sum].sort((a, b) => a - b))
    expect(new Set(now).size).toBe(COLORS.length)
  })
  it('has its own colors back exactly, also after a few others', () => {
    const p = card(), back = dyedCard(dyedCard(dyedCard(p, '#4a7ab8'), '#c04848'), null)
    expect(back).toEqual(p)
    expect(front(dyedCard(dyedCard(p, '#4a7ab8'), '#c04848'))).toEqual(front(dyedCard(p, '#c04848')))
  })
  it('works on everything that is chosen, goes back with one step and is still there when somebody opens the island again', () => {
    const plan = { id: 'bay', name: 'Bay', blocks: [0, 6].map((x) => ({ kind: 'model', at: [x, 0], parts: [card()] })) } as unknown as Plan, hands = new Hands(plan)
    hands.choose([0, 1])
    hands.dyeCards('#4a7ab8')
    expect(hands.plan.blocks.map((b) => cardOf(b)!.dyed)).toEqual(['#4a7ab8', '#4a7ab8'])
    const again = read(JSON.stringify(hands.plan))
    expect(cardOf(again.blocks[0])!.dyed).toBe('#4a7ab8')
    expect(cardOf(again.blocks[0])!.own).toEqual(COLORS)
    hands.undo()
    expect(hands.plan.blocks.map((b) => cardOf(b)!.dyed)).toEqual([undefined, undefined])
  })
})
