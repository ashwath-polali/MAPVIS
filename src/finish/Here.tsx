import { useEffect, useState } from 'react'
import type { IslandPage } from '../app/island.ts'
import { artOf } from '../paint/moves.ts'
import { shown } from '../ui/shown.ts'
import CAST from './cast.json'

// who or what is at a spot. MAPVIS says where, and one line of python brings it into the game

export type Does = 'cheers' | 'dances' | 'jogs' | 'chats'
export type Here = { who?: string; thing?: string; does?: Does; runs?: boolean; hidden?: boolean; rolls?: boolean }
type Kind = 'who' | 'thing'
/** the things that were painted for this island and where their pictures are. python knows them by the same names */
export type Mine = Record<string, string>
export const mineOf = (files: IslandPage['map']['files']): Mine => Object.fromEntries(artOf(files).map((n) => [n, files[`art/${n}.png`].url]))

/** how the two pictures are made: how big a box is on them and how many are next to each other. tools/cast.py knows that too */
const SHEET = { who: { is: 'students', names: CAST.students, w: 44, h: 74, across: 14 }, thing: { is: 'things', names: CAST.things, w: 32, h: 32, across: 20 } } as const
const DOES: [string, Does | undefined][] = [['Stands', undefined], ['Cheers', 'cheers'], ['Dances', 'dances'], ['Jogs', 'jogs'], ['Chats', 'chats']]
const ROUND = ['apple', 'orange', 'egg', 'tomato', 'lemon', 'watermelon', 'ball', 'barrel', 'life-ring']
/** more than three next to the host, and nobody who's new finds him */
export const CROWD = 3

export const hereOf = (q: { meta?: Record<string, unknown> } | undefined) => q?.meta?.here as Here | undefined
const nameOf = (h: Here) => h.who ?? h.thing ?? ''

/** the lines for island.py. before is who and what the other spots have already, because a name can only be there once */
export function linesFor(here: Here, at: { spot?: string; line?: string }, before: Here[]): string[] {
  const own = nameOf(here), twice = before.filter((h) => nameOf(h) === own).length, name = twice ? `${own}-${twice + 1}` : own
  const args = [name, ...(twice ? [own] : [])].map((n) => `"${n}"`), def = `def ${name.replaceAll('-', '_')}():`
  if (at.line) return [`person(${[...args, `walks="${at.line}"`, ...(here.runs ? ['pace="run"'] : [])].join(', ')})`]
  args.push(`at="${at.spot}"`)
  if (here.who) return [`person(${[...args, ...(here.does ? [`does="${here.does}"`] : [])].join(', ')})`, '', `@on_talk("${name}")`, def, `    yield say("Go Panthers!", who="${name}")`]
  const line = `thing(${[...args, ...(here.hidden ? ['hidden=True'] : []), ...(here.rolls ? ['rolls=True'] : [])].join(', ')})`
  return here.hidden ? [line, '# and when everybody should see it:', `yield show("${name}")`] : [line]
}

/** one of the pictures, as big as it's drawn */
export function Pic({ kind, name, mine }: { kind: Kind; name: string; mine?: Mine }) {
  if (kind === 'thing' && mine?.[name]) return <img className="cast own" src={mine[name]} alt="" draggable={false} />
  const { is, names, w, h, across } = SHEET[kind], i = (names as string[]).indexOf(name)
  return <i className="cast" style={{ width: w, height: h, backgroundImage: `url(/api/show/${is})`, backgroundPosition: `${-(i % across) * w}px ${-Math.floor(i / across) * h}px` }} />
}

/** the picture of one of them for the island, and how tall he is on it */
export async function cutOf(here: Here, file: IslandPage['file']): Promise<{ pic: HTMLCanvasElement; person: boolean } | null> {
  const own = here.thing ? await file(`art/${here.thing}.png`) : null
  if (own) {
    const img = await createImageBitmap(own), pic = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height })
    pic.getContext('2d', { willReadFrequently: true })!.drawImage(img, 0, 0)
    return { pic, person: false }
  }
  const kind: Kind = here.who ? 'who' : 'thing', { is, names, w, h, across } = SHEET[kind], i = (names as string[]).indexOf(nameOf(here)), sheet = i < 0 ? null : await shown(is)
  if (!sheet) return null
  const pic = Object.assign(document.createElement('canvas'), { width: w, height: h })
  pic.getContext('2d', { willReadFrequently: true })!.drawImage(sheet, (i % across) * w, Math.floor(i / across) * h, w, h, 0, 0, w, h)
  return { pic, person: !!here.who }
}

/** nobody, one of the students or one of the things, and what they do there. on a line there are only students, and in a game the code says what they do */
export function Who({ here, set, line, game, mine = {}, children }: { here?: Here; set: (h: Here | undefined) => void; line?: boolean; game?: boolean; mine?: Mine; children?: React.ReactNode }) {
  const [open, setOpen] = useState<Kind | null>(null), [bare, setBare] = useState(false), kind: Kind | null = here ? (here.who ? 'who' : 'thing') : null, is = open ?? kind
  // escape closes the pictures first, and the panel after that
  useEffect(() => {
    if (!open) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); setOpen(null) } }
    addEventListener('keydown', key, true)
    return () => removeEventListener('keydown', key, true)
  }, [open])
  useEffect(() => { void shown(SHEET.who.is).then((p) => setBare(!p), () => {}) }, [])
  const choice = (say: string, on: boolean, go: () => void) => <button key={say} className={`plate choice ${on ? 'on' : ''}`} aria-pressed={on} onClick={go}><b>{say}</b></button>
  const pick = (name: string) => { setOpen(null); if (name !== nameOf(here ?? {}) || open !== kind) set(open === 'who' ? { who: name } : { thing: name }) }
  return <>
    <div className="ask-row">
      {children ?? choice('Just a spot', !is, () => { setOpen(null); set(undefined) })}
      {choice('Somebody', is === 'who', () => setOpen(open === 'who' ? null : 'who'))}
      {!line && choice('Something', is === 'thing', () => setOpen(open === 'thing' ? null : 'thing'))}
    </div>
    {open ? <div className="casts" data-of={bare ? 'names' : open}>{[...(open === 'thing' ? Object.keys(mine) : []), ...(SHEET[open].names as string[]).filter((n) => open === 'who' || !mine[n])].map((n) => <button key={n} className={n === nameOf(here ?? {}) ? 'on' : ''} data-tip={n.replace(/[-_]/g, ' ')} aria-label={n.replace(/[-_]/g, ' ')} onClick={() => pick(n)}>{bare && !mine[n] ? n : <Pic kind={open} name={n} mine={mine} />}</button>)}</div>
      : here && kind && <div className="cast-row">
        <button className="casted" data-tip="Somebody else" onClick={() => setOpen(kind)}><Pic kind={kind} name={nameOf(here)} mine={mine} /></button>
        {!game && <div className="ask-row">
          {line ? <>{choice('Walks', !here.runs, () => set({ ...here, runs: undefined }))}{choice('Runs', !!here.runs, () => set({ ...here, runs: true }))}</>
            : kind === 'who' ? DOES.map(([say, does]) => choice(say, here.does === does, () => set({ ...here, does })))
            : <>{choice('Hidden at first', !!here.hidden, () => set({ ...here, hidden: here.hidden ? undefined : true }))}{ROUND.includes(here.thing!) && choice('It rolls', !!here.rolls, () => set({ ...here, rolls: here.rolls ? undefined : true }))}</>}
        </div>}
      </div>}
  </>
}
