import { isMany, seen, short } from '../paint/first.ts'
import type { Block, Plan } from './plan.ts'

/** the name of a block in a sentence. the number at its end only tells it from the others */
export const bareName = (name: string) => name.replace(/ \d+$/, '').replace(/^(the|an?) /i, '')

/** the start of a sentence about a block, like "The flowers stand" or "The board stands" */
export function doing(name: string, one: string, many: string): string {
  const it = bareName(name)
  return `The ${it} ${isMany(it.toLowerCase()) ? many : one}`
}
export const them = (name: string) => (isMany(bareName(name).toLowerCase()) ? 'them' : 'it')

/** a "giant ocean wave made of stone, curling over the beach" is a giant ocean wave in a sentence */
export function briefly(plan: Plan): (text: string) => string {
  const all = seen(plan), long = all.map((s) => ({ name: s.name, short: short(all, s.name).length })).filter((s) => s.short < s.name.length)
  return (text) => long.reduce((t, s) => t.replace(new RegExp(s.name.replace(/[^\p{L}\p{N} ]/gu, '\\$&'), 'gi'), (m) => m.slice(0, s.short)), text)
}

/** a name that nobody has yet: pawn, pawn 2, pawn 3 */
function fresh(name: string, taken: Set<string>) {
  if (!taken.has(name)) return name
  const base = name.replace(/ \d+$/, '')
  let n = 2
  while (taken.has(`${base} ${n}`)) n++
  return `${base} ${n}`
}

/** new blocks for an island, each one with a name of its own */
export function named(more: Block[], old: Block[]): Block[] {
  const taken = new Set(old.flatMap((b) => (b.name ? [b.name] : [])))
  return more.map((b) => {
    if (!b.name) return b
    const name = fresh(b.name, taken)
    taken.add(name)
    return name === b.name ? b : { ...b, name }
  })
}
