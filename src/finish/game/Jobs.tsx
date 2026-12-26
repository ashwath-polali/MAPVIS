import { useState, type ReactNode } from 'react'
import { Btn, Field, Mini, NumberField } from '../../ui/pro.tsx'
import { change, type Now } from './edit.ts'
import { play } from '../sounds.ts'
import { DO, DOES, JOBS, jobOf, KEYS, NEEDS, noteOf, NOTES, PLAYERS, READY, SAYS, soundName, SOUNDS, WHENS, withJob, type Do, type Job, type Then, type When } from './jobs.ts'
import { base, type Thing } from './kept.ts'
import { Small } from './Left.tsx'
import { Pop } from './Pickers.tsx'
import type { Pictures } from './pictures.ts'

// what somebody can say about a thing: whole jobs from a list, and under each one the few words and numbers that are different every time

export const OUT = <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 4l8 8M12 4l-8 8" /></svg>
const MORE = <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2"><path d="M8 2.5v11M2.5 8h11" /></svg>

/** a few words with a list behind them. the list lies over everything, so a click on it never gets to what's under it */
export function Drop<T extends string>({ now, all, set, hint, wide = 200 }: { now: T | undefined; all: { id: T; name: string; pic?: ReactNode }[]; set: (v: T) => void; hint?: string; wide?: number }) {
  const [at, open] = useState<DOMRect | null>(null), one = all.find((o) => o.id === now)
  return <>
    <button type="button" className={`gp-drop ${one ? '' : 'none'}`} aria-haspopup="listbox" onClick={(e) => open(e.currentTarget.getBoundingClientRect())}>{one?.pic}<span>{one?.name ?? hint ?? 'Pick one'}</span></button>
    {at && <Pop at={at} close={() => open(null)} wide={wide} className="gp-list"><div role="listbox">{all.map((o) => <button key={o.id} type="button" role="option" aria-selected={o.id === now} className={o.id === now ? 'on' : ''} onClick={() => { open(null); set(o.id) }}>{o.pic}{o.name}</button>)}{!all.length && <p className="dim">Put something in first.</p>}</div></Pop>}
  </>
}

/** a sound or a note. every click plays it, so somebody picks with his ears */
function Sound({ now, set }: { now?: string; set: (say: string) => void }) {
  const [at, open] = useState<DOMRect | null>(null), note = noteOf(now), [who, setWho] = useState<string>(note?.who ?? PLAYERS[0]), take = (say: string) => { play(say); set(say) }
  return <>
    <button type="button" className="gp-drop" aria-haspopup="listbox" onClick={(e) => open(e.currentTarget.getBoundingClientRect())}><span>{soundName(now)}</span></button>
    {at && <Pop at={at} close={() => open(null)} wide={284} className="gp-sounds">
      <div className="p-three">{SOUNDS.map(([id, name]) => <Btn key={id} on={id === now} go={() => take(id)}>{name}</Btn>)}</div>
      <div className="gp-choice">{PLAYERS.map((p) => <button key={p} type="button" className={p === who ? 'on' : ''} aria-pressed={p === who} onClick={() => { setWho(p); if (note) take(`note ${p} ${now!.split(' ')[2]}`) }}>{p}</button>)}</div>
      <div className="gp-keys">{NOTES.map((n) => <button key={n} type="button" className={note && now === `note ${who} ${n}` ? 'on' : ''} aria-label={n} onClick={() => take(`note ${who} ${n}`)}>{n[0]}</button>)}</div>
    </Pop>}
  </>
}
const KEYLIST = KEYS.map(({ id, name }) => ({ id, name }))

type Look = { now: Now; art: Record<string, unknown>; pics: Pictures; tick: number }
const bars = (look: Look, not?: string) => others(look, not).filter((o) => look.now.kept.things.find((t) => t.id === o.id)?.kind === 'bar')
/** everything in the game a job can be about, and of the same ones only the first */
const others = ({ now, art, pics, tick }: Look, not?: string) => now.kept.things.filter((t, i, all) => t.kind !== 'thor' && t.id !== not && all.findIndex((o) => base(o.name) === base(t.name)) === i).map((t) => ({ id: t.id, name: t.name.replace(/ \d+$/, ''), pic: <Small pics={pics} thing={t} art={art} size={20} tick={tick} /> }))
/** the one the list shows for it, because egg 3 is an egg too */
const first = (now: Now, id: string | undefined) => { const t = now.kept.things.find((o) => o.id === id); return t && now.kept.things.find((o) => o.kind !== 'thor' && base(o.name) === base(t.name))?.id }

function Thens({ all, set, look, t }: { all: Then[]; set: (all: Then[], live?: boolean) => void; look: Look; t: Thing }) {
  const goes = !!(jobOf(t, 'line') || jobOf(t, 'falls')), one = (i: number, more: Partial<Then>, live?: boolean) => set(all.map((a, j) => (j === i ? { ...a, ...more } : a)), live), tanks = bars(look), choices = DOES.filter((id) => (id !== 'fill' || tanks.length > 0 || all.some((a) => a.do === 'fill')) && (t.kind !== 'bar' || !['gone', 'again', 'else', 'into', 'take', 'fly'].includes(id))).map((id) => ({ id, name: DO[id] }))
  const fresh = (id: Do): Then => ({ do: id, ...(id === 'point' && { n: 1 }), ...(id === 'say' && { say: 'Hi' }), ...(id === 'sound' && { say: 'bell' }), ...(id === 'fill' && { n: 10, to: tanks[0]?.id }), ...(NEEDS.includes(id) && { to: others(look, t.id)[0]?.id }) })
  return <div className="gp-thens">
    {all.map((a, i) => <div className="gp-then" key={i}>
      <Drop now={a.do} all={choices} set={(id) => set(all.map((o, j) => (j === i ? fresh(id) : o)))} />
      {a.do === 'point' && <NumberField name="" tip="How many" value={a.n ?? 1} step={1} min={1} max={999} per={6} set={(n, live) => one(i, { n }, live)} />}
      {a.do === 'sound' && <Sound now={a.say} set={(say) => one(i, { say })} />}
      {a.do === 'fill' && <><NumberField name="" tip="How much. A full bar has 100" value={a.n ?? 10} step={5} min={-100} max={100} per={3} set={(n, live) => one(i, { n }, live)} />{tanks.length > 1 && <Drop now={first(look.now, a.to)} all={tanks} set={(to) => one(i, { to })} />}</>}
      {a.do === 'say' && <Field label="What it says" value={a.say ?? ''} set={(say) => one(i, { say })} />}
      {NEEDS.includes(a.do) && <Drop now={first(look.now, a.to)} all={others(look, a.do === 'fly' || a.do === 'into' ? t.id : undefined)} set={(to) => one(i, { to })} />}
      {a.do === 'take' && <button type="button" className={a.more ? 'gp-more on' : 'gp-more'} aria-pressed={!!a.more} data-tip={a.more ? 'There are always more' : 'There is only this one'} onClick={() => one(i, { more: a.more ? undefined : true })}>{a.more ? 'one of many' : 'only one'}</button>}
      <Mini pic={OUT} tip="Take it out" go={() => set(all.filter((_, j) => j !== i))} />
    </div>)}
    <button type="button" className="gp-and" onClick={() => set([...all, fresh(all.some((a) => a.do === 'point') ? (goes ? 'again' : 'gone') : 'point')])}>{MORE}And</button>
  </div>
}

function One({ job, set, out, look, t }: { job: Job; set: (j: Job, live?: boolean) => void; out: () => void; look: Look; t: Thing }) {
  const g = look.now.kept.grid, squares = g ? g.across * g.down : 0, head = (name: ReactNode) => <div className="gp-jobhead">{name}<Mini pic={OUT} tip="Take it out" go={out} /></div>, thor = t.kind === 'thor'
  if (job.how === 'when') {
    const moves = !!(jobOf(t, 'line') || jobOf(t, 'falls')), bar = t.kind === 'bar', whens = WHENS.filter((w) => w === job.is || (bar ? ['full', 'empty', 'key', 'every', 'click'].includes(w) : w === 'full' || w === 'empty' ? false : w === 'lands' ? moves : true))
    return <div className="gp-job">
      {head(<Drop now={job.is} all={whens.map((id) => ({ id, name: SAYS[id] }))} set={(is: When) => set({ how: 'when', is, then: job.then, ...((is === 'gets' || is === 'meets') && { of: job.of ?? others(look, t.id)[0]?.id }), ...(is === 'every' && { secs: job.secs ?? 3 }), ...(is === 'key' && { key: job.key ?? ' ' }) })} />)}
      {job.is === 'key' && <Drop now={job.key ?? ' '} all={KEYLIST} set={(key) => set({ ...job, key })} wide={120} />}
      {(job.is === 'gets' || job.is === 'meets') && <Drop now={first(look.now, job.of)} all={others(look, t.id)} set={(of) => set({ ...job, of })} />}
      {job.is === 'every' && <NumberField name="seconds" value={job.secs ?? 3} step={0.5} min={0.2} max={120} set={(secs, live) => set({ ...job, secs }, live)} />}
      <Thens all={job.then} set={(then, live) => set({ ...job, then }, live)} look={look} t={t} />
    </div>
  }
  if (job.how === 'wants') {
    const all = others(look, t.id).filter((o) => { const x = look.now.kept.things.find((y) => y.id === o.id)!; return x.kind === 'box' || x.kind === 'thing' }), on = job.all.map((id) => first(look.now, id))
    return <div className="gp-job">
      {head(<span>{JOBS.wants}</span>)}
      <div className="gp-wants">{all.map((o) => <button key={o.id} type="button" className={on.includes(o.id) ? 'on' : ''} aria-pressed={on.includes(o.id)} aria-label={o.name} data-tip={o.name} onClick={() => set({ ...job, all: on.includes(o.id) ? job.all.filter((id) => first(look.now, id) !== o.id) : [...job.all, o.id] })}>{o.pic}</button>)}{!all.length && <span className="dim">Put something in first.</span>}</div>
      <span className="gp-tag">Right one</span><Thens all={job.then} set={(then, live) => set({ ...job, then }, live)} look={look} t={t} />
      <span className="gp-tag">Wrong one</span><Thens all={job.wrong} set={(wrong, live) => set({ ...job, wrong }, live)} look={look} t={t} />
    </div>
  }
  if (job.how === 'holds') return <div className="gp-job">
    {head(<span>{JOBS.holds}</span>)}
    <Drop now={job.key ?? ''} all={[{ id: '', name: 'By itself' }, { id: 'mouse', name: 'Hold the mouse' }, ...KEYLIST.map((k) => ({ ...k, name: `Hold ${k.name}` }))]} set={(key) => { const { key: _, ...rest } = job; set(key ? { ...rest, key } : rest) }} />
    <div className="p-two">
      {job.key && <NumberField name="held" tip="How much comes in a second" value={job.up} step={5} min={-400} max={400} per={3} set={(up, live) => set({ ...job, up }, live)} />}
      <NumberField name={job.key ? 'let go' : 'a second'} tip={job.key ? 'And how much when nobody holds it' : 'How much comes in a second'} value={job.down} step={5} min={-400} max={400} per={3} set={(down, live) => set({ ...job, down }, live)} />
      <NumberField name="starts at" tip="0 is empty and 100 is full" value={job.start} step={5} min={0} max={100} per={3} set={(start, live) => set({ ...job, start }, live)} />
    </div>
  </div>
  const fast = 'fast' in job && !('by' in job && job.by) ? <NumberField name="fast" tip="Pixels in a second. Thor walks 150" value={job.fast} step={10} min={5} max={900} per={2} set={(v, live) => set({ ...job, fast: v } as Job, live)} /> : null
  return <div className="gp-job">
    {head(<span>{thor && job.how === 'line' ? 'Goes by himself' : JOBS[job.how]}</span>)}
    {job.how === 'line' && bars(look, t.id).length > 0 && <Drop now={job.by ? first(look.now, job.by) : ''} all={[{ id: '', name: 'On its own' }, ...bars(look, t.id).map((b) => ({ ...b, name: `As far as ${b.name}` }))]} set={(by) => { const { by: _, ...rest } = job; set(by ? { ...rest, by } : rest) }} />}
    {fast}
    {job.how === 'line' && !job.by && <div className="gp-choice">{([[undefined, 'And back'], ['again', 'Again'], ['stay', 'Stays']] as const).map(([v, name]) => <button key={name} type="button" className={job.end === v ? 'on' : ''} aria-pressed={job.end === v} onClick={() => { const { end: _, ...rest } = job; set(v ? { ...rest, end: v } : rest) }}>{name}</button>)}</div>}
    {job.how === 'falls' && <><NumberField name="seconds" tip="How long it falls" value={job.secs} step={0.1} min={0.2} max={30} per={6} set={(secs, live) => set({ ...job, secs }, live)} /><div className="gp-choice"><button type="button" className={job.any ? '' : 'on'} onClick={() => { const { any: _, ...rest } = job; set(rest) }}>Here</button><button type="button" className={job.any ? 'on' : ''} onClick={() => set({ ...job, any: true })}>Anywhere</button></div><div className="p-two"><NumberField name="at once" tip="So many fall at the same moment" value={job.many ?? 1} step={1} min={1} max={60} per={6} set={(many, live) => { const { many: _, ...rest } = job; set(many > 1 ? { ...rest, any: true, many } : rest, live) }} />{squares > 2 && <Btn on={job.many === squares - 1} tip="One square stays free" go={() => set({ ...job, any: true, many: squares - 1 })}>All but one</Btn>}</div></>}
    {job.how === 'blinks' && <div className="p-two"><NumberField name="there" tip="Seconds it's there" value={job.on} step={0.1} min={0.1} max={60} per={6} set={(on, live) => set({ ...job, on }, live)} /><NumberField name="gone" tip="Seconds it's gone" value={job.off} step={0.1} min={0.1} max={60} per={6} set={(off, live) => set({ ...job, off }, live)} /></div>}
    {job.how === 'spins' && <NumberField name="seconds" tip="Once around" value={job.secs} step={0.1} min={-60} max={60} per={6} set={(secs, live) => set({ ...job, secs: secs || 1 }, live)} />}
  </div>
}

/** everything some things do. it's the same for all of them, so five coins get it at once */
export function Jobs({ now, all, keep, art, pics, tick }: Look & { all: Thing[]; keep: (n: Now, same?: string) => void }) {
  const [at, open] = useState<DOMRect | null>(null), [t] = all, does = t.does ?? [], look = { now, art, pics, tick }, thor = t.kind === 'thor'
  /** the points of a line belong to each one of them, wherever it stands */
  const set = (jobs: Job[], live?: boolean, key = '') => { let n = now; for (const o of all) { const dx = o.x - t.x, dy = o.y - t.y; n = change(n, [o.id], { does: jobs.length ? jobs.map((j) => (j.how === 'line' ? { ...j, to: j.to.map(([x, y]): [number, number] => [x + dx, y + dy]) } : j)) : undefined }) } keep(n, live === undefined ? '' : `jobs ${t.id} ${key}${live ? '' : ' done'}`) }
  const same = all.length === 1 ? now.kept.things.filter((o) => o.id !== t.id && o.kind === t.kind && base(o.name) === base(t.name)) : [], work = (o: Thing) => JSON.stringify(o.does?.map((j) => (j.how === 'line' ? { ...j, to: j.to.map(([x, y]) => [x - o.x, y - o.y]) } : j)) ?? []), differ = same.some((o) => work(o) !== work(t))
  const ready = READY.filter((r) => (thor ? ['line', 'when'].includes(r.id) : t.kind === 'light' ? ['line', 'after', 'with'].includes(r.id) : t.kind === 'bar' ? ['when', 'blinks'].includes(r.id) : t.kind === 'rope' ? ['blinks', 'when'].includes(r.id) : t.kind === 'words' ? !['carry', 'wants', 'stops', 'hides'].includes(r.id) : true))
  return <div className="p-part gp-jobs">
    <h4>{thor ? 'What he does' : 'What it does'}<button type="button" className="p-mini gp-plus" aria-label="Something it does" data-tip="Something it does" onClick={(e) => open(e.currentTarget.getBoundingClientRect())}>{MORE}</button></h4>
    {does.map((j, i) => <One key={`${j.how} ${i}`} job={j} look={look} t={t} set={(n, live) => set(does.map((o, k) => (k === i ? n : o)), live, String(i))} out={() => set(does.filter((_, k) => k !== i))} />)}
    {!does.length && <Btn go={(e) => open((e.currentTarget as HTMLElement).getBoundingClientRect())}>{thor ? 'Walks' : 'Nothing yet'}</Btn>}
    {differ && <Btn go={() => { let n = now; for (const o of same) n = change(n, [o.id], { does: t.does?.map((j) => (j.how === 'line' ? { ...j, to: j.to.map(([x, y]): [number, number] => [x + o.x - t.x, y + o.y - t.y]) } : j)) }); keep(n) }}>The same for all {same.length + 1}</Btn>}
    {at && <Pop at={at} close={() => open(null)} wide={220} className="gp-list"><div role="listbox">{ready.map((r) => <button key={r.id} type="button" role="option" aria-selected={false} onClick={() => { open(null); const made = r.make(t); set(withJob(t.does, t.kind === 'bar' && made.how === 'when' ? { how: 'when', is: 'full', then: [{ do: 'say', say: 'Full' }] } : made)) }}>{thor && r.id === 'line' ? 'Goes by himself' : r.name}</button>)}</div></Pop>}
  </div>
}
