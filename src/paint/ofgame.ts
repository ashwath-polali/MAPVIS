import { base, lookOf, type Kept, type Thing } from '../finish/game/kept.ts'
import { nameFor } from '../finish/names.ts'

// what the painter has to paint for a game, read out of what lies on the Game page. all of the same are one thing

/** ids are all of the same ones, and a name is empty as long as nobody said what it is */
export interface Needs { name: string; ids: string[] }
const NOBODY = /^(thing|box|spot|shape|a|x|test|asdf)$/

export function needs(k: Kept, art: string[]): Needs[] {
  const files = Object.fromEntries(art.map((n) => [n, true])), drawn = new Set(k.drawn ?? []), out: (Needs & { key: string })[] = []
  const missing = (t: Thing) => { const look = lookOf(t, files); return t.kind === 'box' ? !t.plain && (!look || drawn.has(look)) : t.kind === 'thing' && !!look && drawn.has(look) }
  for (const t of k.things) {
    if (!missing(t)) continue
    const own = t.kind === 'thing' ? t.look! : base(t.name), name = NOBODY.test(own) ? '' : own.replaceAll('_', ' '), key = name || `${t.w} ${t.h} ${t.color}`, had = out.find((o) => o.key === key)
    if (had) had.ids.push(t.id)
    else out.push({ key, name, ids: [t.id] })
  }
  return out.map(({ key: _, ...n }) => n)
}

/** the lines of the things with everything from the game in them. a line somebody took out doesn't come back, so whoever calls this remembers the ones he had */
export function filled(text: string, all: Needs[], had: string[]): { text: string; had: string[] } {
  // a drawing nobody uses any more takes its empty line with it
  const lines = text.split('\n').filter((l) => { const [n, ...said] = l.split(':'), name = nameFor(n); return !l.includes(':') || said.join(':').trim() || !had.includes(name) || all.some((q) => nameFor(q.name) === name) })
  if (lines.length < text.split('\n').length) text = lines.join('\n')
  const there = new Set(text.split('\n').map((l) => nameFor(l.split(':')[0]))), fresh = all.map((n) => n.name).filter((n) => n && !there.has(nameFor(n)) && !had.includes(nameFor(n)))
  return fresh.length ? { text: [...text.split('\n').filter((l) => l.trim()), ...fresh.map((n) => `${n}:`)].join('\n'), had: [...had, ...fresh.map((n) => nameFor(n))] } : { text, had }
}
