import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { mapvis, type Group, type Kind, type Painting } from '../../server/client.ts'
import { Over, Sentences, useDo, Wrong } from '../ui/Say.tsx'
import type { With } from './App.tsx'
import { everyNow } from './awake.ts'
import { useGroup } from './group.ts'
import { Empty, Lost, many, Shell } from './Shell.tsx'
import { when } from './time.ts'
import { A } from './way.tsx'

type Wait = Painting['waits'][number]
/** what one painting was of, behind the name of the map */
const WHAT: Record<Kind, string> = { island: '', giant: 'A giant thing', game: 'The game', things: 'Things on it', moves: 'A thing that moves', host: 'The host', breathing: 'The host, breathing', busy: 'The host, busy', face: "The host's face", cover: 'The cover', trophy: 'The trophy' }

/** all about painting in a group: the key that pays for it, what's left, what waits for a yes and what got painted last */
export function PaintingPage({ id, home, again }: With & { id: string }) {
  const { group, no, load, set } = useGroup(id), [got, setGot] = useState<Painting>(), [say, setSay] = useState<Wait | null>(null), { busy, wrong, run } = useDo()
  const look = useCallback(() => mapvis.groupPainting(id).then((r) => setGot(r.painting), () => {}), [id])
  useEffect(() => { void look(); return everyNow(() => void look(), 20_000) }, [look])
  if (no) return <Lost say={no} />
  const boss = group?.role === 'owner', may = boss || group?.role === 'helper'
  const answer = async (w: Wait, yes: boolean, words = '') => { if (await run(() => mapvis.answer(w.id, yes ? 'yes' : 'not yet', words))) { setSay(null); await Promise.all([look(), load(), again()]) } }
  return (
    <Shell home={home} again={again} here={`painting ${id}`} title="Painting">
      {got?.pretend && <p className="a-test">Test mode. Nothing gets paid until it's switched on.</p>}
      {group && got && <>
        <div className="a-parts wide"><Key group={group} boss={boss} set={set} /><Month group={group} boss={boss} set={set} /></div>
        <div className="a-sub"><h2>Waiting for a yes</h2>{got.waits.length > 0 && <span className="a-many">{many(got.waits.length, 'map')}</span>}</div>
        {say ? null : <Wrong say={wrong} />}
        {got.waits.length ? (
          <ul className="a-waits">{got.waits.map((w) => (
            <li key={w.id}>
              <div><p className="a-what"><A className="n" to={`/map/${w.map.slug}`}><b className="n">{w.map.title}</b></A><span className="dim">{w.by ? `${w.by} asked` : 'Asked'} {when(w.at)}</span></p>{w.says && <p className="n">{w.says}</p>}</div>
              <span className="a-cost">Costs {w.price}</span>
              {w.may && <span className="many"><button type="button" className="a-btn" disabled={busy} onClick={() => setSay(w)}>No</button><button type="button" className="a-btn a-yes" disabled={busy} onClick={() => void answer(w, true)}>Approve</button></span>}
            </li>
          ))}</ul>
        ) : <Empty say={may ? 'Nothing waits right now. A map shows up here when somebody wants it painted.' : 'Nothing waits right now. A map shows up here when you ask for a yes on its page Paint.'} />}
        <div className="a-sub"><h2>Painted lately</h2></div>
        {got.lately.length ? (
          <div className="a-table a-spent" role="table" aria-label="Painted lately">
            <div className="a-row a-cols" role="row"><span role="columnheader">Map</span><span role="columnheader">Asked by</span><span role="columnheader">Cost</span><span role="columnheader">When</span></div>
            {got.lately.map((p) => (
              <div className="a-row" role="row" key={p.id}>
                <span role="cell">{p.map ? <A className="n" to={`/map/${p.map.slug}`}>{p.map.title}</A> : 'A deleted map'}{WHAT[p.what] && <span className="dim">, {WHAT[p.what][0].toLowerCase() + WHAT[p.what].slice(1)}{p.year && ` of year ${p.year}`}</span>}</span>
                <span role="cell" className="n">{p.by ?? <span className="dim">somebody who left</span>}</span>
                <span role="cell">{p.cost}</span>
                <span role="cell" className="dim">{p.state === 'painting' ? 'painting right now' : p.state === 'lost' ? `${when(p.at)}, PixelLab never answered` : when(p.at)}</span>
              </div>
            ))}
          </div>
        ) : <Empty say="Nothing got painted yet. Every painting shows up here with its price." />}
      </>}
      {say && <No wait={say} close={() => setSay(null)} send={(words) => answer(say, false, words)} busy={busy} wrong={wrong} />}
    </Shell>
  )
}

/** a no needs a few words, so the other one knows what to do */
function No({ wait, close, send, busy, wrong }: { wait: Wait; close: () => void; send: (words: string) => Promise<void>; busy: boolean; wrong: string }) {
  const [words, setWords] = useState('')
  return (
    <Over title={`Not yet for ${wait.map.title}`} close={close} onSubmit={() => words.trim() && void send(words.trim())}>
      <Sentences label="What should be different?" value={words} set={setWords} most={1000} />
      <Wrong say={wrong} />
      <div className="many"><button className="button go" disabled={busy || !words.trim()}>Send it back</button><button type="button" className="button" onClick={close}>Cancel</button></div>
    </Over>
  )
}

type Of = { group: Group; boss: boolean; set: (g: Group) => void }

/** the key PixelLab wants for every painting. nobody can read it again once it's in, not even the owner */
function Key({ group, boss, set }: Of) {
  const [key, setKey] = useState(''), [out, setOut] = useState(false), { busy, wrong, run } = useDo(), has = group.painting.hasKey
  const put = async (k: string | null) => { const r = await run(() => mapvis.groupKey(group.id, k)); if (r) { set(r.group); setKey(''); setOut(false) } }
  return (<>
    <form className="a-part" aria-label="PixelLab key" onSubmit={(e: FormEvent) => (e.preventDefault(), key.trim() && void put(key.trim()))}>
      <h2>PixelLab key</h2>
      <div className="a-state"><b className={has ? 'teal' : 'dim'}>{has ? "There's a key" : 'No key yet'}</b>{boss && has && <button type="button" className="a-btn quiet" disabled={busy} onClick={() => setOut(true)}>Take it out</button>}</div>
      <p>{boss ? 'PixelLab paints the maps, and this key pays for it.' : 'PixelLab paints the maps. Only the owner can change the key.'}</p>
      {boss && <div className="a-inline"><input className="field" type="password" autoComplete="off" aria-label="PixelLab key" placeholder={has ? 'Paste another one' : 'Paste your key'} value={key} onChange={(e) => setKey(e.target.value)} /><button className="a-btn" disabled={busy || !key.trim()}>Put it in</button></div>}
      {!out && <Wrong say={wrong} />}
    </form>
    {out && <Over title="Take the key out?" close={() => setOut(false)} onSubmit={() => void put(null)}><p>Nobody in {group.name} can paint until there's a new one.</p><Wrong say={wrong} /><div className="many"><button className="button go" disabled={busy}>Take it out</button><button type="button" className="button" onClick={() => setOut(false)}>Keep it</button></div></Over>}
  </>)
}

/** what's left until the first of the next month, and how much there is every month */
function Month({ group, boss, set }: Of) {
  const { most, left, used } = group.painting, [next, setNext] = useState(String(most)), { busy, wrong, run } = useDo(), n = Number(next), good = next.trim() !== '' && Number.isInteger(n) && n >= 0
  useEffect(() => setNext(String(most)), [most])
  const save = async () => { const r = await run(() => mapvis.changeGroup(group.id, { most: n })); if (r) set(r.group) }
  return (
    <form className="a-part" aria-label="This month" onSubmit={(e: FormEvent) => (e.preventDefault(), good && void save())}>
      <h2>This month</h2>
      <div className="a-state"><b>{Math.floor(left)} generations left</b><span className="dim">{Math.ceil(used)} of {most} used</span></div>
      <span className="a-left" role="img" aria-label={`${Math.floor(left)} of ${most} left`}><i style={{ width: `${most ? Math.min(100, (left / most) * 100) : 0}%` }} /></span>
      {boss && <label className="write"><b>How many may be used each month</b><div className="a-inline"><input className="field" type="number" min={0} max={100000} value={next} onChange={(e) => setNext(e.target.value)} /><button className="a-btn" disabled={busy || !good || n === most}>Save</button></div></label>}
      <Wrong say={wrong} />
    </form>
  )
}
