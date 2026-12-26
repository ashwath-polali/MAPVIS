// a giant thing out of somebody's words. the painter paints it alone, and then it stands on the island like any other thing
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { mapvis, Nope, type Job, type Review } from '../../server/client.ts'
import { painted } from '../blocks/painted.ts'
import type { Stage } from '../page/stage.ts'
import { Box, Btn, Part } from '../ui/pro.tsx'
import { plain } from '../ui/Say.tsx'
import type { IslandPage } from './island.ts'
import './words.css'

interface Live { painting: { left: number; most: number } | null; reviews: Review[]; paintings: Job[] }
/** how it was the last time, so the pictures are there at once when the panel comes back */
const last = new Map<string, Live>()
/** one yes is good for this many tries */
const MOST = 10
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
/** what it's called on the island */
const wordsOf = (typed: string) => typed.trim().replace(/\s+/g, ' ').replace(/^(?:an?|the)\s+/i, '').replace(/,?\s+as (?:big|large|tall|high) as (?:an?|the) house$/i, '')
/** its name is the front of the words, up to where they say what it's made of or what it does */
const nameOf = (typed: string) => (wordsOf(typed).split(/[,.]| (?:with|made|built|tied|carved|painted|out of|that|which|standing|sitting|lying|looking|holding|hanging|full|and|in|on) /i)[0].split(' ').slice(0, 5).join(' ') || wordsOf(typed)).slice(0, 40).trim()

async function pixelsOf(url: string) {
  const bit = await createImageBitmap(await (await fetch(url)).blob()), paper = document.createElement('canvas')
  paper.width = bit.width
  paper.height = bit.height
  const pen = paper.getContext('2d', { willReadFrequently: true })!
  pen.drawImage(bit, 0, 0)
  return { w: bit.width, h: bit.height, rgba: pen.getImageData(0, 0, bit.width, bit.height).data }
}

export function FromWords({ map, may, stage, text, say }: { map: IslandPage['map']; may: IslandPage['may']; stage: Stage; text: string; /** null closes it */ say: (text: string | null) => void }) {
  const [live, set] = useState<Live>(() => last.get(map.id) ?? { painting: map.painting, reviews: map.reviews, paintings: map.paintings }), [sure, setSure] = useState(false), [busy, setBusy] = useState(false), [wrong, setWrong] = useState('')
  const gone = useRef(false), waits = useRef(new Set<string>())
  const setLive = useCallback((f: (l: Live) => Live) => set((l) => { const n = f(l); last.set(map.id, n); return n }), [map.id])
  const look = useCallback(async () => {
    const { map: m } = await mapvis.map(map.id)
    if (!gone.current) setLive(() => ({ painting: m.painting, reviews: m.reviews, paintings: m.paintings }))
  }, [map.id, setLive])
  useEffect(() => { gone.current = false; void look().catch(() => {}); return () => { gone.current = true } }, [look])

  // somebody waits for the one that's on its way, as long as the panel is open
  useEffect(() => {
    for (const j of live.paintings) {
      if (j.what !== 'giant' || j.state !== 'painting' || waits.current.has(j.id)) continue
      waits.current.add(j.id)
      void (async () => {
        for (let bad = 0; !gone.current;) {
          try {
            const { job } = await mapvis.painting(j.id)
            bad = 0
            if (gone.current) return
            setLive((l) => ({ ...l, paintings: l.paintings.map((x) => (x.id === job.id ? job : x)) }))
            if (job.state !== 'painting') break
          } catch (e) {
            if (e instanceof Nope && e.status && e.status < 500) break
            await new Promise((ok) => setTimeout(ok, Math.min(20_000, 1500 * 2 ** bad++)))
          }
        }
        waits.current.delete(j.id)
        if (!gone.current) void look().catch(() => {})
      })()
    }
  }, [live.paintings, look, setLive])

  const words = text.trim().replace(/\s+/g, ' '), mine = live.paintings.filter((j) => j.what === 'giant'), tries = mine.filter((j) => same(j.wish, words)), end = tries.at(-1), going = mine.some((j) => j.state === 'painting')
  const money = live.painting, left = money ? Math.floor(money.left) : 1, call = tries.length ? 'Another try' : 'Paint it'
  const asks = live.reviews.filter((r) => r.what === 'paint'), open = asks.find((r) => !r.answer), yes = asks.find((r) => r.answer === 'yes'), no = asks[0]?.thing && asks[0].answer === 'not yet' ? asks[0] : null
  // a map of his own needs nobody's yes, and whoever says yes in the group doesn't have to ask himself first
  const free = !map.group || (!!yes && mine.filter((j) => j.review === yes.id && j.state !== 'refused').length < MOST), boss = !!map.group && may.includes('answer')

  const run = async (act: () => Promise<unknown>) => {
    setBusy(true)
    setWrong('')
    try { await act() } catch (e) { if (!gone.current) setWrong(plain(e)) }
    if (!gone.current) setBusy(false)
  }
  const ask = async () => {
    if (open?.thing) await mapvis.takeBack(open.id)
    return (await mapvis.askGiant(map.id, words)).review
  }
  const paint = () => run(async () => {
    // whoever says yes in the group says it with the same click
    if (!free) { const { review: r } = await mapvis.askGiant(map.id, words); if (!r.answer) await mapvis.answer(r.id, 'yes', '', 1) }
    // the painter can take longer than a page waits. it goes on without the page, and the picture comes by itself
    const came = await mapvis.paintGiant(map.id, words, Math.max(0, ...tries.map((j) => j.round ?? 1)) + 1).catch((e) => { if (e instanceof Nope && !e.status) return null; throw e })
    if (came) setLive((l) => ({ ...l, paintings: [...l.paintings.filter((x) => x.id !== came.job.id), came.job] }))
    await look()
  })
  const put = (j: Job, url: string) => run(async () => {
    const name = nameOf(j.wish), block = painted(await pixelsOf(url), name, undefined, undefined, wordsOf(j.wish))
    if (block) stage.pick({ tool: 'things', thing: { id: `words ${j.id}`, name, blocks: [block] }, called: name, asks: '' })
    else setWrong("There's nothing on that picture.")
  })
  const pictures = mine.flatMap((j) => j.pictures.map((p) => ({ j, url: p.url }))).reverse(), shelf = (all: typeof pictures) => (
    <div className="fw-all">{all.map(({ j, url }) => <button key={j.id + url} type="button" aria-label={`Put it on the island: ${nameOf(j.wish)}`} data-tip={j.wish} onClick={() => void put(j, url)}><img src={url} alt="" draggable={false} /></button>)}</div>
  ), now = pictures.filter(({ j }) => same(j.wish, words)), before = pictures.filter(({ j }) => !same(j.wish, words))
  const bad = wrong || (end?.state === 'refused' ? end.say : !going && left < 1 ? "Your group can't pay that this month." : '')
  return (
    <>
      <Part name="What is it?"><textarea className="fw-what" aria-label="What is it?" rows={3} maxLength={200} placeholder="a stone hand as big as a house" value={text} onChange={(e) => say(e.target.value)} /></Part>
      <Part>
        {going ? <div className="fw-paints" role="status"><i /><span>Painting it. About a minute.</span><span className="dim">You can go on building.</span></div>
          : end?.state === 'lost' ? <Btn off={busy} go={() => void run(async () => { await mapvis.lookUp(end.id); await look() })}>Look it up</Btn>
          : free || boss ? <Btn gold className="fw-pay" off={!words || left < 1 || busy} go={() => setSure(true)}>{call}<i className="uses">{money ? `1 of ${left}` : '1'}</i></Btn>
          : open ? <><p className="fw-say">Waiting for a yes.</p>{open.thing && <Btn off={busy} go={() => void run(async () => { await mapvis.takeBack(open.id); await look() })}>Take it back</Btn>}</>
          : <Btn gold className="fw-pay" off={!words || busy} go={() => void run(async () => { await ask(); await look() })}>Ask for a yes</Btn>}
        {no && !going && !free && <p className="fw-say">{`${no.answeredBy ?? 'Somebody'} said not yet${no.words ? `: ${no.words}` : '.'}`}</p>}
        {bad && <p className="fw-say alarm">{bad}</p>}
      </Part>
      {now.length > 0 && <Part name="Click it, then the island">{shelf(now)}</Part>}
      {before.length > 0 && <Part name="From before">{shelf(before)}</Part>}
      <Part><Btn go={() => say(null)}>Close</Btn></Part>
      {sure && createPortal(
        <Box title={`${call}?`} close={() => setSure(false)}>
          <p className="fw-say">{`Costs 1.${map.pretend ? ' This is a test, so nothing gets paid.' : money ? ` Then ${Math.max(0, left - 1)} are left.` : ''}`}</p>
          <div className="fw-yesno"><Btn go={() => setSure(false)}>Not now</Btn><Btn gold go={() => { setSure(false); void paint() }}>{call}</Btn></div>
        </Box>, document.querySelector('.build') ?? document.body)}
    </>
  )
}
