// what the code of a minigame can do, by what somebody wants. tools/can.py makes the list: it takes every line out of a finished game and looks if its functions are real.
// nothing in here knows a browser
import ALL from '../can.json'

export interface Can {
  want: string
  /** one plain sentence */
  say: string
  line: string
  /** the file it's from, and the row in it */
  at: string
  row: number
  island: string
  game?: string
  /** the one in the line that does something, so the page can put somebody else's name there */
  who?: string
  /** other words people look for */
  words: string
}
export const CAN = ALL as Can[]
export const WANTS = [...new Set(CAN.map((c) => c.want))]

const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
/** the ones that fit every word of it. a word counts from its beginning, so "dark" finds darkness, and the ones that say it themselves come first */
export function find(said: string, want?: string): Can[] {
  const asked = words(said), all = want ? CAN.filter((c) => c.want === want) : CAN
  if (!asked.length) return all
  return all.flatMap((c) => {
    const own = words(`${c.say} ${c.line}`), more = words(`${c.words} ${c.want} ${c.island} ${c.game ?? ''}`), fits = (list: string[], w: string) => list.some((o) => o.startsWith(w))
    return asked.every((w) => fits(own, w) || fits(more, w)) ? [{ c, n: asked.filter((w) => fits(own, w)).length }] : []
  }).sort((a, b) => b.n - a.n).map(({ c }) => c)
}
/** the line with the name of whoever is chosen on the Scene */
export const lineFor = (c: Can, name?: string) => (name && c.who ? c.line.replace(new RegExp(`\\bself\\.${c.who}\\b`, 'g'), `self.${name}`) : c.line)
/** where somebody can read it in the finished game. the examples are only in the folder on his computer */
export const readIt = ({ at, row }: Can) => { const [isle, file] = at.split('/'); return isle === 'examples' ? null : `/map/${isle}/code?${new URLSearchParams({ file, line: String(row) })}` }
