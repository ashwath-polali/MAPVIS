import { useState } from 'react'
import { Btn } from '../../ui/pro.tsx'
import type { File } from './asks.ts'
import { sayMissing, sayUnused, type Apart, type Asked } from './asks.ts'
import { colored } from './Code.tsx'
import type { Now, Size } from './edit.ts'
import type { Thing } from './kept.ts'
import { Small } from './Left.tsx'
import type { Pictures } from './pictures.ts'
import { named, type Named } from './python.ts'

/** a line of the list. at says where it is in the code of a finished game */
type One = Named & { at?: [string, number] }

/** the names of a finished game are the ones in its code, and its line is the one that's really there */
function fromCode(things: Thing[], groups: Record<string, string> = {}, files: File[]): One[] {
  const out: One[] = [], had = new Map<string, One>()
  for (const t of things) {
    if (!t.code) continue
    const list = t.group && groups[t.group], name = (list || t.name).replaceAll(' ', '_'), was = list ? had.get(name) : undefined
    if (was) { was.of.push(t.id); continue }
    const line = files.find((f) => f.name === t.code![0])?.text.split('\n')[t.code[1] - 1]?.trim() ?? ''
    const one: One = { name: t.kind === 'thor' ? 'thor' : name, line, of: [t.id], at: t.code }
    out.push(one)
    if (list) had.set(name, one)
  }
  return out
}
export const namesOf = (now: Now, art: Record<string, unknown>, files: File[], size?: Size): One[] => (now.kept.code ? fromCode(now.kept.things, now.kept.groups, files) : named(now.kept, art, size))

/** a button that copies something and says so */
export function Copy({ text, name = 'Copy', tip, quiet }: { text: string; name?: string; tip?: string; quiet?: boolean }) {
  const [done, setDone] = useState(false)
  return <Btn quiet={quiet} tip={tip} go={(e) => { e.stopPropagation(); void navigator.clipboard.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1600) }, () => {}) }}>{done ? 'Copied' : name}</Btn>
}

/** what the Scene and the code don't both know, one plain line each */
export function Lines({ apart: { missing, unused }, put, line, show }: { apart: Apart; /** puts a box with that name on the Scene */ put?: (a: Asked) => void; /** the line that brings a thing into the code */ line?: (t: Thing) => string; /** the line in the code that asks */ show?: (a: Asked) => void }) {
  return <>
    {missing.map((a) => <p key={`m ${a.name}`} className="gp-apart" role="status"><span>{sayMissing(a)}</span>{show && <Btn go={() => show(a)}>Line {a.line}</Btn>}{put && <Btn go={() => put(a)}>Put it there</Btn>}</p>)}
    {unused.map((t) => <p key={`u ${t.id}`} className="gp-apart" role="status"><span>{sayUnused(t)}</span>{line && <Copy text={line(t)} name="Copy its line" />}</p>)}
  </>
}

/** the names for the code: everybody and everything on the Scene, each with the one line of python that uses it */
export function Names({ now, all, picked, art, pics, tick, pick, apart, put, open }: { now: Now; all: One[]; picked: string[]; art: Record<string, unknown>; pics: Pictures; tick: number; pick: (ids: string[]) => void; apart: Apart | null; put?: (a: Asked) => void; open: (file: string, line: number) => void }) {
  const of = (ids: string[]) => now.kept.things.find((t) => t.id === ids[0])
  return (
    <div className="gp-names" role="list">
      {apart && <Lines apart={apart} put={put} show={(a) => open(a.file, a.line)} line={(t) => all.find((o) => o.of.includes(t.id))?.line ?? ''} />}
      {all.map((o) => { const t = of(o.of); return t && (
        <div key={o.of[0]} role="listitem" className={`gp-named${o.of.some((id) => picked.includes(id)) ? ' on' : ''}`} onClick={() => pick(o.of)}>
          <Small pics={pics} thing={t} art={art} tick={tick} />
          <b>{o.name}</b>
          <code>{o.line ? colored(o.line) : ''}</code>
          {o.at && <button type="button" className="gp-at" data-tip="Show it in the code" onClick={(e) => { e.stopPropagation(); open(...o.at!) }}>{o.at[0]}, line {o.at[1]}</button>}
          {!o.at && <Copy text={o.line} tip="Copy the line" />}
          {o.at && <Copy text={`self.${o.name}`} tip="Copy the name" />}
        </div>
      ) })}
      {!all.length && <p className="gp-none">{now.kept.code ? 'Nothing stands here when the game starts.' : 'Whatever you put on the Scene gets a name for your code here.'}</p>}
    </div>
  )
}
