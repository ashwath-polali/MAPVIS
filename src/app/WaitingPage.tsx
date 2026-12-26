import { useEffect, useState } from 'react'
import { mapvis, type Review, type Waiting } from '../../server/client.ts'
import { Over, Sentences, useDo, Wrong } from '../ui/Say.tsx'
import type { With } from './App.tsx'
import { Look } from './Card.tsx'
import { pictureIn } from './pictures.ts'
import { Empty, many, Shell } from './Shell.tsx'
import { when } from './time.ts'
import { ideaIn, inShort, litUp } from './told.ts'
import { A, useBack } from './way.tsx'

type Asked = Extract<Waiting, { kind: 'review' }>
type Joins = Extract<Waiting, { kind: 'join' }>
const WANTS: Record<Asked['what'], string> = { idea: 'has an idea', paint: 'wants it painted', game: 'wants it in the game' }
/** the same in one line of a list, with the name of the map in it */
const SENT: Record<Asked['what'], [string, string]> = { idea: ['has an idea for', ''], paint: ['wants', 'painted'], game: ['wants', 'in the game'] }
function Sent({ review }: { review: Review }) {
  const [before, after] = review.thing ? ['wants one thing painted for', ''] : SENT[review.what], far = litUp(review.lighthouse)
  return <span><b className="n">{review.by}</b> {before} <b className="n">{review.map.title}</b> {after}{far && <b className={`lit-up ${far.endsWith('finished') ? 'teal' : 'dim'}`}>{far}</b>}</span>
}

/** what he sent back a moment ago on the page of the island itself */
let justBack: Review | null = null
export const wentBack = (r: Review) => { justBack = r }

/** who wants what, and next to an idea how far he is with his lighthouse */
export function Wants({ review }: { review: Review }) {
  const far = litUp(review.lighthouse)
  return <><b className="n">{review.by}</b> {review.thing ? 'wants one thing painted' : WANTS[review.what]}{far && <b className={`lit-up ${far.endsWith('finished') ? 'teal' : 'dim'}`}>{far}</b>}</>
}

/** everything in a group that waits for a yes, in one list. an idea gets its answer right here, and a map opens first */
export function WaitingPage({ home, again, id }: With & { id: string }) {
  const [list, setList] = useState<Waiting[]>(), { busy, wrong, run } = useDo()
  // sending something back by accident isn't the end of it
  const [back, setBack] = useState(justBack?.group.id === id ? justBack : null)
  useEffect(() => { justBack = null }, [])
  const undo = async () => { if (await run(() => mapvis.unsay(back!.id))) { setBack(null); load(); await again() } }
  const load = () => void run(() => mapvis.waiting()).then((r) => r && setList(r.list.filter((w) => w.group.id === id)))
  useEffect(load, [])
  useBack(load)
  const done = async (w: Waiting) => { setList((all) => all?.filter((q) => q !== w)); await again() }
  const join = async (w: Joins, yes: boolean) => { if (await run<unknown>(() => (yes ? mapvis.setRole(w.group.id, w.person.id, 'member') : mapvis.takeOut(w.group.id, w.person.id)))) await done(w) }
  // a whole club opens the link in the same minute, and nobody wants to say yes twenty times
  const joins = list?.filter((w): w is Joins => w.kind === 'join') ?? []
  const everybody = async () => { for (const w of joins) { if (!(await run(() => mapvis.setRole(w.group.id, w.person.id, 'member')))) break; setList((all) => all?.filter((q) => q !== w)) } await again() }
  return (
    <Shell home={home} again={again} here={`yes ${id}`} title="Needs a yes" count={list && many(list.length, 'thing')} say={home.groups.find((g) => g.id === id)?.kit === 'ocean' ? 'Look at it first. A yes to a finished map puts it into the game.' : 'Look at it first. A yes to a finished map makes it live.'}>
      <Wrong say={wrong} />
      {list && !list.length && !back && <Empty say="Nothing needs a yes right now. It shows up here when somebody asks."><A className="a-btn" to={`/group/${id}`}>Go to all maps</A></Empty>}
      <ul className="a-waits">
        {back && <li><p className="a-what"><b className="n">{back.map.title}</b> went back to <b className="n">{back.by}</b></p><span className="many"><button type="button" className="a-btn" disabled={busy} onClick={undo}>Undo</button></span></li>}
        {joins.length > 2 && <li><p className="a-what">{joins.length} people want to join</p><span className="many"><button type="button" className="a-btn" disabled={busy} onClick={everybody}>Yes to all of them</button></span></li>}
        {list?.map((w, i) => w.kind === 'join'
          ? <li key={w.person.id + w.group.id}><p className="a-what"><b className="n">{w.person.nick}</b> wants to join <b className="n">{w.group.name}</b></p><span className="many"><button type="button" className="a-btn" disabled={busy} onClick={() => join(w, false)}>No</button><button type="button" className="a-btn" disabled={busy} onClick={() => join(w, true)}>Yes</button></span></li>
          : <Row key={w.id} asked={w} i={i} done={() => done(w)} sent={() => setBack(w)} />)}
      </ul>
    </Shell>
  )
}

/** one island in the list */
function Row({ asked, i, done, sent }: { asked: Asked; i: number; done: () => Promise<void>; sent: () => void }) {
  const [pic, setPic] = useState<string | null>(), [says, setSays] = useState<string[]>([]), [back, setBack] = useState(false), { busy, wrong, run } = useDo()
  useEffect(() => {
    void mapvis.review(asked.id).then(async ({ files }) => {
      if (asked.what === 'idea') { const idea = await ideaIn(files); if (idea) setSays(inShort(idea)) }
      setPic(await pictureIn(files))
    }).catch(() => {})
  }, [asked.id])
  const who = <p className="a-what"><Sent review={asked} /><span className="dim">{when(asked.at)}</span></p>, way = `/waiting/${asked.id}`
  if (asked.what !== 'idea') return <li><A className="a-shot" to={way} tabIndex={-1} aria-hidden><Look url={pic} i={i} /></A><div>{who}{asked.says && <p className="n">{asked.says}</p>}</div><span className="many"><A className="a-btn" to={way}>Look at it</A></span></li>
  const yes = async () => { if (await run(() => mapvis.answer(asked.id, 'yes', ''))) await done() }
  return (
    <li>
      <div>{who}{says.map((s) => <p className="n" key={s}>{s}</p>)}<Wrong say={back ? '' : wrong} /></div>
      <span className="many"><A className="a-btn quiet" to={way}>Read all of it</A><button type="button" className="a-btn" disabled={busy} onClick={() => setBack(true)}>Send it back</button><button type="button" className="a-btn" disabled={busy} onClick={yes}>Yes</button></span>
      {back && <NotYet title={asked.map.title} ask="What should be different?" word="Send it back" close={() => setBack(false)} send={async (words) => { if (await run(() => mapvis.answer(asked.id, 'not yet', words))) { sent(); await done() } }} busy={busy} wrong={wrong} />}
    </li>
  )
}

/** a no needs a few words, so the other one knows what to do. free means there are notes on the island already */
export function NotYet({ title, ask, word, close, send, busy, wrong, free }: { title: string; ask: string; word: string; close: () => void; send: (words: string) => Promise<void>; busy: boolean; wrong: string; free?: boolean }) {
  const [words, setWords] = useState('')
  return (
    <Over title={title} close={close} onSubmit={() => send(words.trim())}>
      <Sentences label={ask} value={words} set={setWords} most={1000} />
      <Wrong say={wrong} />
      <button className="button go" disabled={busy || (!free && !words.trim())}>{word}</button>
    </Over>
  )
}
