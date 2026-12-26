import { useEffect, useState } from 'react'
import type { IslandPage } from '../app/island.ts'
import { artOf } from '../paint/moves.ts'
import { shown } from '../ui/shown.ts'
import CAST from './cast.json'
import { nameIn, nameOf } from './plays.ts'
import { Plays } from './Plays.tsx'

// who or what is at a spot. MAPVIS says where, and one line of python brings it into the game

export type Does = 'cheers' | 'dances' | 'jogs' | 'chats'
export type Here = { who?: string; thing?: string; does?: Does; runs?: boolean; hidden?: boolean; rolls?: boolean; /** the move it does all day, how many pictures a second, and if it stands still in between. plays.ts knows more */ plays?: string; fps?: number; rests?: boolean }
type Kind = 'who' | 'thing'
/** the things that were painted for this island and where their pictures are. python knows them by the same names */
export type Mine = Record<string, string>
export const mineOf = (files: IslandPage['map']['files']): Mine => Object.fromEntries(artOf(files).map((n) => [n, files[`art/${n}.png`].url]))

/** how the two pictures are made: how big a box is on them and how many are next to each other. tools/cast.py knows that too */
const SHEET = { who: { is: 'students', names: CAST.students, w: 44, h: 74, across: 14 }, thing: { is: 'things', names: CAST.things, w: 32, h: 32, across: 20 } } as const
/** the grown ups and somebody's family have a picture of their own */
const FAMILY = { ...SHEET.who, is: 'family', names: CAST.family } as const
export const PEOPLE: string[] = [...CAST.students, ...CAST.family]
const sheetOf = (kind: Kind, name: string) => (kind === 'who' && (CAST.family as string[]).includes(name) ? FAMILY : SHEET[kind])
const DOES: [string, Does | undefined][] = [['Stands', undefined], ['Cheers', 'cheers'], ['Dances', 'dances'], ['Jogs', 'jogs'], ['Chats', 'chats']]
const ROUND = ['apple', 'orange', 'egg', 'tomato', 'lemon', 'watermelon', 'ball', 'barrel', 'life-ring']
/** more than three next to the host, and nobody who's new finds him */
export const CROWD = 3

export const hereOf = (q: { meta?: Record<string, unknown> } | undefined) => q?.meta?.here as Here | undefined

/** the lines for island.py. before is who and what the other spots have already, because a name can only be there once */
export function linesFor(here: Here, at: { spot?: string; line?: string }, before: Here[]): string[] {
  const own = nameOf(here), name = nameIn(here, before)
  // what moves all day is in the map already, and python only says when a hidden one comes out
  if (here.plays) return here.hidden ? ['# when everybody should see it:', `yield show("${name}")`] : []
  const args = [name, ...(name !== own ? [own] : [])].map((n) => `"${n}"`), def = `def ${name.replaceAll('-', '_')}():`
  if (at.line) return [`person(${[...args, `walks="${at.line}"`, ...(here.runs ? ['pace="run"'] : [])].join(', ')})`]
  args.push(`at="${at.spot}"`)
  if (here.who) return [`person(${[...args, ...(here.does ? [`does="${here.does}"`] : [])].join(', ')})`, '', `@on_talk("${name}")`, def, `    yield say("Go Panthers!", who="${name}")`]
  const line = `thing(${[...args, ...(here.hidden ? ['hidden=True'] : []), ...(here.rolls ? ['rolls=True'] : [])].join(', ')})`
  return here.hidden ? [line, '# and when everybody should see it:', `yield show("${name}")`] : [line]
}

/** one of the pictures, as big as it's drawn */
export function Pic({ kind, name, mine }: { kind: Kind; name: string; mine?: Mine }) {
  if (kind === 'thing' && mine?.[name]) return <img className="cast own" src={mine[name]} alt="" draggable={false} />
  const { is, names, w, h, across } = sheetOf(kind, name), i = (names as string[]).indexOf(name)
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
  const kind: Kind = here.who ? 'who' : 'thing', { is, names, w, h, across } = sheetOf(kind, nameOf(here)), i = (names as string[]).indexOf(nameOf(here)), sheet = i < 0 ? null : await shown(is)
  if (!sheet) return null
  const pic = Object.assign(document.createElement('canvas'), { width: w, height: h })
  pic.getContext('2d', { willReadFrequently: true })!.drawImage(sheet, (i % across) * w, Math.floor(i / across) * h, w, h, 0, 0, w, h)
  return { pic, person: !!here.who }
}

/** nobody, one of the students or one of the things, and what they do there. on a line there are only students, and in a game the code says what they do */
export function Who({ here, set, line, game, mine = {}, own = [], be, moves = [], paint, children }: { /** the people somebody painted for this island, and what happens when one of them gets a place */ own?: { id: string; name: string; url: string }[]; be?: (id: string) => void; here?: Here; set: (h: Here | undefined) => void; line?: boolean; game?: boolean; mine?: Mine; /** what the thing can do, out of Paint, and the way there */ moves?: string[]; paint?: () => void; children?: React.ReactNode }) {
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
    {open ? <div className="casts" data-of={bare ? 'names' : open}>{open === 'who' && be && own.map((p) => <button key={`own ${p.id}`} data-tip={p.name} aria-label={p.name} onClick={() => { setOpen(null); be(p.id) }}><img className="cast own" src={p.url} alt="" draggable={false} /></button>)}{[...(open === 'thing' ? Object.keys(mine) : []), ...(open === 'who' ? PEOPLE : (CAST.things as string[])).filter((n) => open === 'who' || !mine[n])].map((n) => <button key={n} className={n === nameOf(here ?? {}) ? 'on' : ''} data-tip={n.replace(/[-_]/g, ' ')} aria-label={n.replace(/[-_]/g, ' ')} onClick={() => pick(n)}>{bare && !mine[n] ? n : <Pic kind={open} name={n} mine={mine} />}</button>)}</div>
      : here && kind && <><div className="cast-row">
        <button className="casted" data-tip="Somebody else" onClick={() => setOpen(kind)}><Pic kind={kind} name={nameOf(here)} mine={mine} /></button>
        {!game && <div className="ask-row">
          {line ? <>{choice('Walks', !here.runs, () => set({ ...here, runs: undefined }))}{choice('Runs', !!here.runs, () => set({ ...here, runs: true }))}</>
            : kind === 'who' ? DOES.map(([say, does]) => choice(say, here.does === does, () => set({ ...here, does })))
            : <>{choice('Hidden at first', !!here.hidden, () => set({ ...here, hidden: here.hidden ? undefined : true }))}{ROUND.includes(here.thing!) && !here.plays && choice('It rolls', !!here.rolls, () => set({ ...here, rolls: here.rolls ? undefined : true }))}</>}
        </div>}
      </div>
      {!game && !line && kind === 'thing' && mine[here.thing!] && <Plays here={here} set={set} moves={moves} paint={paint} />}</>}
  </>
}
