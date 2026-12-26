import { bare, parts } from '../code/python.ts'
import { nameFor } from '../names.ts'
import { base, lookOf, type Kept, type Thing } from './kept.ts'
import { names } from './python.ts'

// the Scene and the code belong together by names. here is what the code asks for, and what only one of the two knows about

export interface File { name: string; text: string }
/** Actor("ball", 320, 268): who the code asks for, and where it says so */
export interface Asked { name: string; file: string; line: number; x?: number; y?: number }

const MAKES = /\b(?:Actor|Ball)\(\s*(["'])([^"'\n]+)\1(?:\s*,\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*[,)])?/g

/** everybody who has to be there from the first moment. whoever comes in later in the game doesn't have to stand on the Scene, so only start() counts, with everything it calls */
export function asks(files: File[]): Asked[] {
  const out: Asked[] = []
  for (const { name: file, text } of files) {
    const plain = bare(text).split('\n'), all = parts(text), wide = (i: number) => plain[i].length - plain[i].trimStart().length
    /** the lines of one function, from its def to the next line that's as far left as it is */
    const lines = (at: number): number[] => { const own = wide(at - 1), out = [at - 1]; for (let i = at; i < plain.length && (!plain[i].trim() || wide(i) > own); i++) out.push(i); return out }
    const todo = all.filter((p) => p.name === 'start' && p.kind === 'def'), done = new Set<number>()
    while (todo.length) {
      const p = todo.pop()!
      if (done.has(p.line)) continue
      done.add(p.line)
      for (const i of lines(p.line)) {
        for (const m of plain[i].matchAll(MAKES)) if (!/[%{}]/.test(m[2])) out.push({ name: m[2], file, line: i + 1, ...(m[3] !== undefined && { x: Number(m[3]), y: Number(m[4]) }) })
        for (const m of plain[i].matchAll(/\bself\.(\w+)\(/g)) { const q = all.find((o) => o.name === m[1] && o.kind === 'def' && o.deep === p.deep); if (q) todo.push(q) }
      }
    }
  }
  return out.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line)
}

export interface Apart { /** in the code, and not on any Scene */ missing: Asked[]; /** on the Scene, and the code never says its name */ unused: Thing[] }

/** what only one of the two sides knows about. `scenes` are all the years, because one code can play all of them, and `now` is the one that's open */
export function apart(files: File[], scenes: Kept[], art: Record<string, unknown>, now: Kept = scenes[0]): Apart {
  const there = new Set(scenes.flatMap((k) => { const own = names(k.things); return k.things.flatMap((t) => [own.get(t.id)!, nameFor(t.name), base(t.name), nameFor(lookOf(t, art) ?? t.name), ...(t.kind === 'thor' ? ['thor'] : [])]) }))
  const seen = new Set<string>(), missing = asks(files).filter((a) => { const n = nameFor(a.name); if (there.has(n) || seen.has(n)) return false; seen.add(n); return true })
  const said = new Set<string>(), all = files.map((f) => bare(f.text)).join('\n'), own = names(now.things)
  for (const m of all.matchAll(/(["'])([^"'\n]{1,60})\1|\bself\.(\w+)/g)) said.add(nameFor(m[2] ?? m[3]))
  const told = new Set<string>()
  const unused = now.things.filter((t) => {
    // Thor comes with every game, words and lines are what they say, and what came out of the code is in there
    if (t.kind === 'thor' || t.kind === 'words' || t.kind === 'rope' || t.held || t.code) return false
    if ([own.get(t.id)!, base(t.name), `${base(t.name)}s`, nameFor(t.name), nameFor(lookOf(t, art) ?? '')].some((n) => said.has(n)) || told.has(base(t.name))) return false
    told.add(base(t.name))
    return true
  })
  return { missing, unused }
}

/** the two sentences, the same on both sides */
export const sayMissing = (a: Asked) => `Your code asks for "${a.name}", and there's nobody called that on the Scene.`
export const sayUnused = (t: Thing) => `"${t.name}" is on the Scene, and your code doesn't use it yet.`
