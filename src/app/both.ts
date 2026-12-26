// two people changed the same drawing or the same idea at the same time. what each of them made, changed or took away counts, so nobody loses anything

import type { Spot } from '../../server/client.ts'
import { nameFor } from '../finish/names.ts'

type Thing = Record<string, unknown>
const thing = (v: unknown): v is Thing => !!v && typeof v === 'object' && !Array.isArray(v)

/** the same words for the same thing, no matter how it's sorted */
const say = (v: unknown): string =>
  Array.isArray(v) ? `[${v.map(say).join()}]` : thing(v) ? `{${Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => `${k}:${say(v[k])}`).join()}}` : JSON.stringify(v) ?? ''

/** a pile of words. take gives true when there was one, and then there's one less */
class Pile {
  private many = new Map<string, number>()
  constructor(all: string[]) { for (const k of all) this.many.set(k, (this.many.get(k) ?? 0) + 1) }
  take(k: string) {
    const n = this.many.get(k) ?? 0
    if (n) this.many.set(k, n - 1)
    return n > 0
  }
}

/** what's on the island. nothing in it has a number, so a block that somebody moved is one that went away and a new one */
function blocks(before: unknown[], theirs: unknown[], mine: unknown[]): unknown[] {
  const was = new Pile(before.map(say)), made = mine.filter((b) => !was.take(say(b)))
  // what's still in the pile is what he moved or took away
  const rest = theirs.filter((b) => !was.take(say(b)))
  const old = new Pile(before.map(say)), theirNew = new Pile(theirs.map(say).filter((k) => !old.take(k)))
  return [...rest, ...made.filter((b) => !theirNew.take(say(b)))]
}

function merged(before: Thing, theirs: Thing, mine: Thing): Thing {
  const out: Thing = {}
  for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
    const b = before[k], t = theirs[k], m = mine[k], was = say(b)
    const one = say(m) === was ? t
      : say(t) === was ? m
      : Array.isArray(t) && Array.isArray(m) ? (k === 'blocks' ? blocks(Array.isArray(b) ? b : [], t, m) : t.length === m.length ? m.map((q, i) => (Array.isArray(b) && say(q) === say(b[i]) ? t[i] : q)) : m)
      : thing(t) && thing(m) ? merged(thing(b) ? b : {}, t, m) : m
    if (one !== undefined) out[k] = one
  }
  return out
}

/** one line for everything, and one for every block, like the drawing page writes it */
const write = (v: Thing) => `{\n${Object.entries(v).map(([k, q]) => ` ${JSON.stringify(k)}: ${Array.isArray(q) && thing(q[0]) ? `[\n${q.map((b) => `  ${JSON.stringify(b)}`).join(',\n')}\n ]` : JSON.stringify(q)}`).join(',\n')}\n}\n`

/** the same for the spots. every one has a name of its own, so it's always clear which one somebody changed */
export function bothSpots(before: Spot[], theirs: Spot[], mine: Spot[]): Spot[] {
  const old = new Set(before.map((s) => s.name)), taken = [...before, ...theirs, ...mine].map((s) => s.name), there = new Map(theirs.map((s) => [s.name, s]))
  // a new spot gets the next free name by itself, so two people can have different ones with the same name
  const own = mine.map((s) => { const q = there.get(s.name); if (old.has(s.name) || !q || say(q) === say(s)) return s; const name = nameFor(s.name.replace(/_\d+$/, ''), taken); taken.push(name); return { ...s, name } })
  const [b, t, m] = [before, theirs, own].map((all) => Object.fromEntries(all.map((s) => [s.name, s])))
  return Object.values(merged(b, t, m)) as Spot[]
}

/** the files that can take the work of two people */
export const BOTH = ['plan.json', 'idea.json']

/** both works in one file, or null when one of them can't be read */
export function both(before: string, theirs: string, mine: string): string | null {
  try {
    const all = [before, theirs, mine].map((s) => JSON.parse(s) as unknown)
    return all.every(thing) ? write(merged(all[0] as Thing, all[1] as Thing, all[2] as Thing)) : null
  } catch {
    return null
  }
}
