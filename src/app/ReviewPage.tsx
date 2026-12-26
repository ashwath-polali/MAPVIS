import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { mapvis, type FileInfo, type Note, type Review, type Spot } from '../../server/client.ts'
import type { Idea } from '../idea/idea.ts'
import { useHint } from '../ui/hint.ts'
import { plain, useDo, Wrong } from '../ui/Say.tsx'
import type { With } from './App.tsx'
import type { IslandPage, MapData } from './island.ts'
import { Sorry } from './Island.tsx'
import { codeOf, gameOf } from './play.ts'
import { part } from './pages.tsx'
import { ideaIn } from './told.ts'
import { Blocks } from './Viewer.tsx'
import { NotYet, Wants, wentBack } from './WaitingPage.tsx'
import { go } from './way.tsx'
import { Top } from '../ui/Page.tsx'
import { Btn, Panel } from '../ui/pro.tsx'
import { painted as isPainted } from '../../server/gray.ts'

const Painted = lazy(() => part(() => import('./Painted.tsx'))), Seen = lazy(async () => ({ default: (await part(() => import('../idea/Seen.tsx'))).Seen }))
const Calm = () => <div className="sea"><img src="/look/sea.webp" alt="" className="calm" /></div>

/** the bar on top and the panel at the right lie over the island */
const COVERED: [number, number, number, number] = [12, 56, 272, 16]

interface Got { review: Review; files: Record<string, FileInfo>; spots: Spot[]; map: MapData; text: string | null; idea: Idea | null }

/** an island that waits for a yes. it's exactly the one somebody asked with, also when he went on building since then */
export function ReviewPage({ id, home, again }: With & { id: string }) {
  const [got, setGot] = useState<Got>(), [no, setNo] = useState(''), [walks, setWalks] = useState(false), [game, setGame] = useState<string | null>(), [has, setHas] = useState(false), [plays, setPlays] = useState(false), [spot, setSpot] = useState<{ x: number; y: number } | null>(null), [says, setSays] = useState(''), [notes, setNotes] = useState<Note[]>([]), [back, setBack] = useState(false), { busy, wrong, run } = useDo()
  useEffect(() => {
    void mapvis.review(id).then(async (r) => {
      const { map } = await mapvis.map(r.review.map.id), plan = r.files['plan.json'], text = plan ? await (await fetch(plan.url)).text() : null
      setNotes(r.review.notes)
      setGot({ ...r, text, idea: r.review.what === 'idea' ? await ideaIn(r.files) : null, map: { ...map, files: r.files, spots: r.spots, may: [] } })
      if (r.review.what !== 'game') return
      const to = await gameOf(r).catch(() => null)
      if (!to) setHas(!!(await codeOf(r.review.map).catch(() => null)))
      setGame(to)
    }).catch((e) => setNo(plain(e)))
  }, [id])
  const page = useMemo<IslandPage | null>(() => got ? { map: got.map, file: async (n) => (got.files[n] ? (await fetch(got.files[n].url)).blob() : null), change: () => {}, save: async () => {}, look: async () => {}, may: [], go: () => {}, play: () => {} } : null, [got])
  useHint(got && got.review.what !== 'idea' && !got.review.answer && !walks ? 'note' : '', 'Click a spot for a note.', !!spot || notes.length > 0)
  if (no) return <Sorry say={no} />
  if (!got || !page) return <Calm />
  const { review, files, text, idea } = got, painted = review.what === 'game' && isPainted(files), on = painted ? 'painting' as const : 'blocks' as const, isle = !idea && (painted || !!text)

  const answer = async (yes: boolean, words = '') => {
    if (!(await run(() => mapvis.answer(id, yes ? 'yes' : 'not yet', words)))) return
    if (!yes) wentBack(review)
    await again()
    // whoever says the last yes sees the island come up out of the ocean
    go(yes && review.what === 'game' && got.map.spot ? `/map/${review.map.slug}/ocean` : `/group/${review.group.id}/yes`)
  }
  const write = async () => {
    const at = spot!, words = says.trim()
    if (!words) return setSpot(null)
    const r = await run(() => mapvis.addNote(id, { ...at, on, says: words }))
    if (!r) return
    setNotes([...notes, r.note])
    setSpot(null)
    setSays('')
  }
  const drop = async (n: Note) => { if (await run(() => mapvis.dropNote(n.id))) setNotes(notes.filter((q) => q !== n)) }
  const click = (x: number, y: number) => { if (!review.answer) { setSpot({ x: Math.round(x), y: Math.round(y) }); setSays('') } }
  const pins = walks ? null : <>
    {notes.filter((n) => n.on === on).map((n) => <div key={n.id} data-x={n.x} data-y={n.y}><p className="noted n">{n.says}{n.by === home.me!.nick && !review.answer && <button className="gone" aria-label="Take the note away" onClick={() => drop(n)} />}</p></div>)}
    {spot && <div key="new" data-x={spot.x} data-y={spot.y}><form className="noted" onSubmit={(e) => (e.preventDefault(), void write())}><input autoFocus value={says} maxLength={1000} placeholder="What should change here?" aria-label="The note" onChange={(e) => setSays(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setSpot(null)} /></form></div>}
  </>
  const how = { walking: walks, click, pins, stopped: () => setWalks(false) }
  // he says it here, or right after playing in the bar over the game
  const decide = !review.answer && <><Btn off={busy} go={() => setBack(true)}>Send it back</Btn><Btn gold off={busy} go={() => void answer(true)}>Yes</Btn></>
  const why = back && <NotYet title={review.map.title} ask={notes.length ? 'Something else?' : 'What should be different?'} word="Send it back" free={notes.length > 0} close={() => setBack(false)} send={(words) => answer(false, words)} busy={busy} wrong={wrong} />

  // the real game, with this island in it. the school year is changed in the game itself, and what somebody does in there gets written down nowhere
  if (game && plays) return (
    <>
      <iframe className="plays" src={game} title={review.map.title} allow="autoplay" referrerPolicy="origin" onLoad={(e) => e.currentTarget.contentWindow?.focus()} />
      {/* the keys still belong to the game after a click up here */}
      <header className="p-bar" onMouseDown={(e) => e.preventDefault()}><div className="p-home around-home"><button type="button" className="p-back" aria-label="Back to the island" data-tip="Back to the island" onClick={() => setPlays(false)} /><span className="p-name"><span className="n">{review.map.title}</span></span></div><div className="p-saved" /><div className="p-slot">{decide}</div></header>
      {wrong && !back && <p className="plate asks trouble quiet"><Wrong say={wrong} /></p>}
      {why}
    </>
  )

  const mine = notes.filter((n) => n.on === on)
  return (
    <>
      <div className={`rv-view${idea ? ' of-idea' : ''}`}><Suspense fallback={<Calm />}>
        {idea ? <Seen idea={idea} school /> : painted ? <Painted page={page} {...how} covered={COVERED} /> : text ? <Blocks text={text} map={review.map} {...how} covered={COVERED} /> : <Calm />}
      </Suspense></div>
      <Top back={`/group/${review.group.id}/yes`} tip="Needs a yes" name={review.map.title} say={review.answer ? <><b className="n">{review.answeredBy}</b> said {review.answer}</> : <Wants review={review} />}>
        {isle && <Btn on={walks} go={() => { setSpot(null); setWalks(!walks) }}>{walks ? 'Stop' : 'Walk'}</Btn>}
        {game && <Btn go={() => { setSpot(null); setWalks(false); setPlays(true) }}>Play it</Btn>}
        {decide}
      </Top>
      <div className="p-frame no-rail no-list rv">
        <Panel right title={idea ? 'The idea' : 'Notes'}>
          {review.says && <p className="n rv-says">{review.says}</p>}
          {game === null && !review.answer && review.what === 'game' && <p className={`rv-says ${has ? 'dim' : 'alarm'}`}>{has ? 'It has its code, and you can play it once it\'s in the game.' : 'No code yet.'}</p>}
          {mine.map((n) => <div key={n.id} className="rv-note"><span className="n">{n.says}</span>{n.by === home.me!.nick && !review.answer && <button type="button" aria-label="Take the note away" onClick={() => void drop(n)} />}</div>)}
          {isle && !review.answer && !mine.length && <p className="rv-says dim">Click a spot on the island to write one.</p>}
          {wrong && !back && <p className="rv-says alarm"><Wrong say={wrong} /></p>}
        </Panel>
      </div>
      {why}
    </>
  )
}
