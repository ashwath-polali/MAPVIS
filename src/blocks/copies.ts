import { round, shifted } from './moved.ts'
import { named } from './names.ts'
import type { Block } from './plan.ts'
import { tidied } from './tidied.ts'
import { middleOf } from './turn.ts'

/** a copy goes as far as somebody moved the last one, so a row or some steps up come by themselves */
export class Copies {
  private copied: Block[] = []
  private by: [number, number, number] = [1, 1, 0]
  private last: { from: Block[]; at: number[]; many: number } | null = null

  /** `beside` is where there's room for the first one */
  take(blocks: Block[], chosen: number[], beside: [number, number, number]) {
    this.by = this.stepped(blocks, chosen) ?? beside
    this.copied = chosen.map((i) => blocks[i])
  }

  /** what the next ones are made from */
  get now() { return this.copied }
  /** the next one goes this far */
  far(by: [number, number, number]) { this.by = by }

  /** the next ones, with names that nobody has yet */
  next(old: Block[]): Block[] {
    const [x, y, up] = this.by, from = this.copied
    this.copied = from.map((b) => ({ ...shifted(b, x, y), ...(!up || !b.at ? {} : b.z !== undefined ? { z: round(b.z + up) } : { on: Math.max(0, round((b.on ?? 0) + up)) }) }))
    this.last = { from, at: [], many: 0 }
    return named(this.copied.map(tidied), old)
  }

  /** the same ones on the same spot, for a copy that somebody pulls away right now */
  same(old: Block[]): Block[] {
    this.last = { from: this.copied, at: [], many: 0 }
    return named(this.copied, old)
  }

  /** where they are in the plan now */
  put(at: number[], many: number) { Object.assign(this.last!, { at, many }) }

  private stepped(blocks: Block[], chosen: number[]): [number, number, number] | null {
    const { last: p } = this, i = p && p.many === blocks.length && p.at.length === chosen.length && chosen.every((k) => p.at.includes(k)) ? p.at[0] : -1
    if (i < 0) return null
    const a = p!.from[0], b = blocks[i], [x, y] = middleOf(a), [u, v] = middleOf(b)
    const up = (a.z === undefined) !== (b.z === undefined) ? 0 : round((b.z ?? b.on ?? 0) - (a.z ?? a.on ?? 0))
    return a.kind !== b.kind || (u === x && v === y && !up) ? null : [round(u - x), round(v - y), up]
  }
}
