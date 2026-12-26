import { write as writePlan } from '../blocks/file.ts'
import { backOrOn, Box as Ask, Btn, Frame, InBar, Line, Panel, Part as Section, Row as Shot, Undos, Used, useKeys, Yes, Zoom } from '../ui/pro.tsx'
import { useNear } from '../ui/near.ts'
import { onPaint } from '../page/shortcuts.ts'
import { sendToSide } from '../page/sent.ts'
import { useSpots, type Row as Open } from './spots.ts'
import './pro.css'
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { mapvis, Nope, type Job, type Review } from '../../server/client.ts'
import { painted, STANDS } from '../../server/gray.ts'
import type { IslandPage } from '../app/island.ts'
import { read as readPlan } from '../blocks/file.ts'
import { NATURAL, type Plan } from '../blocks/plan.ts'
import { useBright } from '../ui/bright.ts'
import { change as renamed } from '../finish/game/edit.ts'
import { sceneOf, useYears } from '../finish/code/files.ts'
import type { Kept } from '../finish/game/kept.ts'
import { saved as asFile } from '../finish/kit.tsx'
import { sendTo, useErrand } from '../finish/wrong.ts'
import { filled } from './ofgame.ts'
import { asHost, filesAs, filesOf, fromHost, less, more as another_, named as fileFor, notesAs, noted, PEOPLE as FOLK, peopleIn, PERSON } from './people.ts'
import { Folk } from './People.tsx'
import { bigOnes, fitted, turnedIn } from './big.ts'
import { BigOnes, useSizes } from './Big.tsx'
import { Check } from './Check.tsx'
import { clickedIn, clickedOn, onIsland, onPlace, undrawn, type Stop } from './close.ts'
import { cleared, foundOn, withExtras, wordsOn } from './back.ts'
import { saidOf, saidOn, type Extra } from './extra.ts'
import { Bad, tight } from './cut.ts'
import { areas } from './closeup.ts'
import { Cutout, NEAR, nearFor, type From } from './Cutout.tsx'
import { firstWords, gone, isMany, missing, says, sentence, type Idea } from './first.ts'
import { Guess } from './Guess.tsx'
import { strange, unseen, wordOf, wrongly } from './guess.ts'
import { answer as answersTo, answered, letter, missed, pageLine, sight, type Look } from './look.ts'
import { Isle, type Shown } from './Isle.tsx'
import { coverFiles, keep, keepMove } from './keep.ts'
import { idea as better, moveIdea, noFigures } from './lessons.ts'
import { Movers, usePics, useStrip, Watch } from './Moves.tsx'
import { artOf, ends, long, movesOf, price as moveCosts, still, stripIn, Stuck, type How, type Move } from './moves.ts'
import { Cant, costs, fixed, orders, restOf, some, wanted, type Kind } from './orders.ts'
import { news } from './part.ts'
import { canvasOf, cutOut, drawn, fileOf, pixOf, smaller, type Drawn, type Pix } from './pics.ts'
import { around, type Box } from './piece.ts'
import { Gift, GIFTS, Shelf } from './Shelf.tsx'
import { headOver, inFiles, keyOf, lacksIn, more, perYear, undrawn as stillGray, withYears } from './cards.ts'
import { inYear } from './years.ts'
import { covered, drawing, forYear, GUIDE, next as upNext, same, where, type Asked, type At, type Notes, type Now, type Slot } from './where.ts'
import { Place } from './Place.tsx'
import { described, doing, questions, twice } from './questions.ts'
import { flat as drawFlat, H, readStage, recolored, START, tinted, unsaid, W, wet, type Stage } from './stage.ts'
import { Lines } from './Lines.tsx'
import { nameOf } from './lines.ts'
import { knows, useHint } from '../ui/hint.ts'
import { body, cant, names, PEOPLE, put, read, type Part, type Thing } from './words.ts'
import { go as goTo } from '../app/way.tsx'
import css from './paint.css?inline'


type Tab = { part: Part; name: string; like: string; kinds: Kind[]; /** a place or things of a later school year */ year?: number }
const ALL: Tab[] = [
  { part: 'ISLAND', name: 'Island', like: 'A high green island. On the left stands ...', kinds: ['island'] },
  { part: 'GAME', name: 'Place', like: 'A big room with a floor of light wood. At the back ...', kinds: ['game'] },
  { part: 'THINGS', name: 'Things', like: 'soup pot: a small copper pot with two handles', kinds: ['things'] },
  { part: 'MOVES', name: 'Moves', like: 'soup pot, boil: boils over and puffs steam', kinds: ['moves'] },
  { part: 'HOST', name: 'Person', like: 'A tall sailor with a purple hat. While waiting, she ...', kinds: ['host', 'breathing', 'busy', 'face'] },
  { part: 'COVER', name: 'Cover', like: 'A copper pot seen from very close.', kinds: ['cover'] },
  { part: 'TROPHY', name: 'Trophy', like: 'a small copper pot', kinds: ['trophy'] },
]
/** a map that isn't for a game only needs its own painting */
const tabsOf = (kit: 'plain' | 'ocean'): Tab[] => (kit === 'ocean' ? ALL : [{ ...ALL[0], name: 'Map', like: 'A high green hill. On the left stands ...' }])
const COUNT = ['', 'one', 'two', 'three', 'four', 'five', 'six']
/** what the gold button says before each one gets painted */
const PAINT: Record<Kind, string> = { island: 'Paint it', giant: 'Paint it', game: 'Paint it', things: 'Paint them', moves: 'Paint it', host: 'Paint them', breathing: 'Let them breathe', busy: 'Paint what they do', face: 'Paint the face', cover: 'Paint it', trophy: 'Paint it' }
/** and about how long that takes */
const LONG: Record<Kind, string> = { island: 'About four minutes', giant: 'About a minute', game: 'About four minutes', things: 'About four minutes', moves: 'About two minutes', host: 'About three minutes', breathing: 'About four minutes', busy: 'About two minutes', face: 'A minute', cover: 'A minute', trophy: 'About three minutes' }

interface Live { painting: { left: number; most: number } | null; reviews: Review[]; paintings: Job[] }
type Row = Record<string, unknown>
type Own = Row & { extras?: Row & { trophy?: string } }
/** the paintings somebody looked at from close by, in this browser */
const LOOKED = 'mapvis.looked'
/** stands in for a picture where only the words count */
const ANY = new Uint8Array(32)
/** how a move ends, in one word each. what they add to the line is in moves.ts */
const ENDS: Record<How, [string, string]> = { once: ['Goes back', 'It looks like before again.'], again: ['Never ends', 'It goes round and round, like a wheel.'], stays: ['Stays', 'It stays like that, like an open chest.'] }
/** a yes is good for this many moves, and the server counts them too */
const SMALL = 10
const json = <T,>(s: string | null | undefined, or: T): T => { try { return s ? (Object(JSON.parse(s)) as T) : or } catch { return or } }
const sha256 = async (s: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('')

const KEYS = onPaint(ALL.map((x, i) => [x.name, String(i + 1)]))

const NO_IDEA: Idea = {}
const RICHER = 'Paint it richer'
export function PaintPage(props: IslandPage) {
  const { map, file, change, may, go } = props, here = useRef(props)
  here.current = props
  const [card_, setCard] = useState('ISLAND'), [text, setText] = useState<string>(), [plan, setPlan] = useState<Plan | null>(null), [idea, setIdea] = useState<Idea | null>(null), [notes_, setNotes] = useState<Notes>({}), [known, setKnown] = useState<string[]>([])
  const [live, setLive] = useState<Live>({ painting: map.painting, reviews: map.reviews, paintings: map.paintings }), [asked, setAsked] = useState<Asked>()
  const [busy, setBusy] = useState(''), [wrong, setWrong] = useState(''), [draft, setDraft] = useState<{ kind: Kind; text: string } | null>(null), [old, setOld] = useState<string>(), [pick, setPick] = useState<Record<string, number>>(() => json(localStorage.getItem(`mapvis.picks.${map.id}`), {})), [written, setWriting] = useState<{ all: string[]; n: number } | null>(null), [came, setCame] = useState('')
  const [set, setSet] = useState<Stage | null>(null)
  /** the thing that shows all its tries */
  const [big, setBig] = useState('')
  /** the close look: which thing somebody is at. it's one of the big ones, or one they clicked on. null is all of the painting, and as long as nobody
      went anywhere the page goes to the thing that got painted again */
  const [closer, setCloser] = useState<number | Stop | null>(), [looked, setLooked] = useState(() => { const l = json<string[]>(localStorage.getItem(LOOKED), []); return Array.isArray(l) ? l : [] })
  /** what nobody drew on the painting somebody looks closer at. they stay in the row when they got their answer */
  const [round, setRound] = useState<{ id: string; all: Extra[] }>()
  /** the two looks before somebody asks: what the painter gets wrong, and then the own island next to a finished one */
  const [checks, setChecks] = useState<'' | 'full'>(''), [atSpot, setAtSpot] = useState(''), [fly, setFly] = useState<{ name: string; box: Stop['box'] } | null>(null), [trial, setTrial] = useState<{ id: string; now: Plan; pic: Drawn; was: boolean } | null>(null), [who, setWho] = useState<string[]>([])
  /** what somebody types into the big box, and in which part */
  const [box, setBox] = useState<{ part: string; text: string } | null>(null), emptied = useRef(false)
  /** what every answer changed, so the last one can be taken back */
  const [said_, setSaid] = useState<{ part: string; words: string; /** the part after that answer */ then: string; set: Stage | null; id: string; reply: string; first: Notes['first']; answers: Notes['answers'] }[]>([]), again_ = useRef('')
  // everything the painter reads is a list behind one button, and `over_` is the line of it under the mouse
  const [list_, setList] = useState(true), [sought, setSought] = useState<{ word: string; n: number } | null>(null), [over_, setOver] = useState('')
  const [reply, setReply] = useState(''), [past, setPast] = useState<Record<string, number>>({}), [fresh_, setNew] = useState<[number, number] | null>(null), field = useRef<HTMLInputElement>(null), since = useRef(0)
  /** the thing somebody gives a move to, or the move they look at */
  const [mover, setMover] = useState<{ who: string; key: string }>({ who: '', key: '' }), [taken, setTaken] = useState<Record<string, number[]>>({}), [start, setStart] = useState<{ key: string; price: number; no: string }>()
  /** the part of a finished island somebody paints again anyway */
  const [anew, setAnew] = useState('')
  /** the only thing that gets painted again, when it's small enough for that */
  const [one, setOne] = useState<Box | null>(null)
  /** somebody cuts the cover out of a painting: which one, and how close */
  const [cutting, setCutting] = useState<{ from: number; near: number } | null>(null), cut = useRef<(() => Pix) | null>(null)
  // which try somebody took is still there after the page was loaded again, also before they keep it
  useEffect(() => { localStorage.setItem(`mapvis.picks.${map.id}`, JSON.stringify(Object.fromEntries(Object.entries(pick).slice(-80)))) }, [pick])
  /** the drawing now, and the one the island was painted from */
  const [plans, setPlans] = useState<{ now?: string; kept?: string }>({})
  /** the trophy somebody took out of the ones the game has already */
  const [gift, setGift] = useState('')
  const near_ = useRef(''), waits = useRef(new Set<string>()), over = useRef(false)
  // the first words are about the island, so nobody sees them on another tab
  const itself_ = text ?? '', art = useMemo(() => artOf(map.files), [map.files]), readAll = useMemo(() => perYear((year) => read(itself_, known, art, year)), [itself_, known, art]), scenes = useYears(props)
  const later = useMemo(() => JSON.stringify(more(scenes, art, readAll, card_)), [scenes, art, readAll, card_]), TABS = useMemo(() => withYears(tabsOf(props.map.kit), JSON.parse(later)), [props.map.kit, later])
  const tab = Math.max(0, TABS.findIndex((x) => keyOf(x) === card_)), setTab = (n: number) => setCard(keyOf(TABS[n]))
  /** the people next to the host, and which one of them the page is about. to everything else in here he looks like the host */
  const [folk, setFolk] = useState(''), [who_, setWhoIs] = useState(''), folkNow = useRef(''), folkSha = map.files[FOLK]?.sha
  folkNow.current = folk
  useEffect(() => { if (!folkSha) return setFolk(''); if (!folkSha.startsWith('new ')) void here.current.file(FOLK).then((b) => b?.text()).then((s) => { if (!over.current) setFolk(s ?? '') }).catch(() => {}) }, [folkSha, map.id])
  const putFolk = (now: string) => { folkNow.current = now; setFolk(now); here.current.change({ [FOLK]: now || null }) }
  const t = TABS[tab], person = t.part === 'HOST' && peopleIn(folk).some((p) => p.id === who_) ? who_ : '', notes = useMemo(() => (person ? notesAs(notes_, person) : notes_), [notes_, person]), files = useMemo(() => (person ? filesAs(map.files, person) : map.files), [map.files, person])
  const words = person ? asHost(itself_, folk, person) : itself_, readIn = useMemo(() => (words === itself_ ? readAll : perYear((year) => read(words, known, art, year))), [words, itself_, readAll, known, art])
  const me = keyOf(t), all = readIn(t.year), builds = may.includes('build'), writing = t.part === 'ISLAND' ? written : null

  // ---- the files this page works with ----
  const planSha = map.files['plan.json']?.sha, drewSha = map.files['drafts/plan.json']?.sha, wordsSha = map.files['paint.txt']?.sha, mine = useRef('')
  /** the files the way they were read last. the same plan read again would be drawn again, and that takes a second or two */
  const was_ = useRef<(string | null | undefined)[]>([]), read_ = useRef('')
  const load = useCallback(async () => {
    const got = await Promise.all(['plan.json', 'paint.txt', 'idea.json', 'tool/paint.json', 'island.json', 'drafts/plan.json'].map((f) => here.current.file(f).then((b) => b?.text() ?? null)))
    if (over.current) return
    const [p, w, i, n, island, painted] = got, other = got.map((x, k) => x !== was_.current[k])
    was_.current = got
    if (other[0]) {
      let now: Plan | null = null
      try { now = p ? readPlan(p) : null } catch { now = null }
      setPlan(now)
    }
    if (other[0] || other[5]) setPlans({ now: drawing(p), kept: drawing(painted) })
    if (other[2]) setIdea(json<Idea | null>(i, null))
    setNotes(json<Notes>(n, {}))
    if (other[4]) { const own = json<Own>(island, {}), took = own.extras?.trophy ?? ''; setKnown(names(own as Row)); setGift(took in GIFTS ? took : '') }
    if (w !== mine.current) { mine.current = w ?? ''; setText(w ?? '') }
  }, [])
  useEffect(() => {
    // with every letter somebody writes the file gets a new number that starts with new, and then there's nothing to read
    const now = `${map.id} ${planSha} ${drewSha}`
    if (wordsSha?.startsWith('new ') && read_.current === now) return
    read_.current = now
    void (async () => {
      // now and then the browser can't read a file it put away a moment ago, and right after that it can
      for (let n = 0; ; n++) {
        try { return await load() } catch (e) {
          if (over.current) return
          if (e instanceof Nope) return setWrong(e.message)
          if (n > 3) { console.error(e); return setWrong("Your island didn't open all the way. Load the page again.") }
          await new Promise((ok) => setTimeout(ok, 200 * 2 ** n))
        }
      }
    })()
  }, [planSha, drewSha, wordsSha, map.id])
  useEffect(() => () => { over.current = true }, [])

  const note = (more: Notes) => { const now = person ? noted(notes_, more, person) : { ...notes_, ...more }; setNotes(now); here.current.change({ 'tool/paint.json': JSON.stringify(now, null, 1) }) }
  const write = useCallback((now: string) => { mine.current = now; setText(now); here.current.change({ 'paint.txt': now }) }, [])

  /** a finished island has its painting cut out already. one that came in finished was never painted here */
  // what somebody wrote and set in here, one step for everything that's typed without a break
  type Was = { words: string; plan: Plan | null; folk: string }
  const steps = useRef<{ undo: Was[]; redo: Was[]; at: number }>({ undo: [], redo: [], at: 0 }), textNow = useRef(''), planNow = useRef(plan), [keys, keysBox] = useKeys(KEYS)
  textNow.current = text ?? ''
  planNow.current = plan
  const stepped = (typing = false) => { const s = steps.current, now = performance.now(); if (!typing || !s.undo.length || now - s.at > 1200) s.undo = [...s.undo.slice(-80), { words: textNow.current, plan: planNow.current, folk: folkNow.current }]; Object.assign(s, { redo: [], at: typing ? now : 0 }) }
  /** another drawing, for what gets repaired on this page. it isn't read again when it comes back from the server */
  const putPlan = (now: Plan) => { const s = writePlan(now); was_.current[0] = s; planNow.current = now; setPlan(now); setPlans((p) => ({ ...p, now: drawing(s) })); here.current.change({ 'plan.json': s }) }
  const puts_ = (now: string) => {
    // the words of somebody next to the host stand in a file of their own
    if (person) { const next = fromHost(now, folkNow.current, person); if (next !== folkNow.current) { stepped(true); putFolk(next) } return }
    const s = steps.current
    // Escape puts the words back the way they were, so that isn't a step
    if (s.undo.at(-1)?.words === now) Object.assign(s, { undo: s.undo.slice(0, -1), at: 0 })
    else stepped(true)
    write(now)
  }
  const jump = (way: 'undo' | 'redo') => {
    const s = steps.current, was = here.current.may.includes('build') && s[way].at(-1), other = way === 'undo' ? 'redo' : 'undo', now = planNow.current
    if (!was) return
    Object.assign(s, { [way]: s[way].slice(0, -1), [other]: [...s[other], { words: textNow.current, plan: now, folk: folkNow.current }], at: 0 })
    setBox(null)
    if (was.folk !== folkNow.current) putFolk(was.folk)
    if (was.words !== textNow.current) write(was.words)
    if (was.plan && now !== was.plan) putPlan(was.plan)
  }
  const jumps = useRef(jump)
  jumps.current = jump
  useEffect(() => {
    const key = (e: globalThis.KeyboardEvent) => { const way = (e.target as Element).closest?.('.p-over, .over, .reply') ? null : backOrOn(e); if (way) { e.preventDefault(); jumps.current(way) } }
    addEventListener('keydown', key, true)
    return () => removeEventListener('keydown', key, true)
  }, [])
  // it came in finished, it's a copy of one, or somebody only looks at it. then its painting is the one of the game, whatever else was tried on the way
  const scene = painted(map.files), brought = scene && (!map.files['drafts/island.png'] || !builds || (!notes_.kept?.island && !live.paintings.some((j) => j.what === 'island' && !notes_.aside?.includes(j.id))))

  // ---- the drawing ----
  const pic = useMemo<Drawn | null>(() => { try { return plan?.blocks.length ? drawn(plan) : null } catch { return null } }, [plan])
  /** what somebody really sees on it, and which thing is the big one of the idea */
  const seeing = useMemo(() => { try { return plan && pic ? sight(plan, pic, idea ?? {}) : null } catch (e) { console.error(e); return null } }, [plan, pic, idea])
  /** the big thing of the idea that nobody finds on the drawing */
  // the ground can't be the big thing of an idea, so nobody gets asked if it is
  const couldBe = seeing?.all.filter((s) => s.own && !NATURAL.includes(s.kind)) ?? [], lost_ = couldBe.length ? seeing!.big.find((g) => !g.is)?.words : undefined
  const spots = useSpots(plan, idea ?? NO_IDEA, builds && !brought && t.part === 'ISLAND')
  const mark = useMemo(() => { let h = 5381; for (const c of JSON.stringify(plan?.blocks ?? null)) h = (Math.imul(h, 33) ^ c.charCodeAt(0)) >>> 0; return h.toString(36) }, [plan])

  // the first words write themselves, and they write themselves again when the drawing changes, as long as nobody touched them
  useEffect(() => {
    // whoever only looks at a finished island doesn't change it
    if (text === undefined || !plan || !pic || !builds || (brought && anew !== 'ISLAND')) return
    const own = body(text, 'ISLAND'), before = notes.first?.ISLAND
    if (own.trim() ? !(before && same(own, before)) : emptied.current) return
    const blank = firstWords(own.trim() ? put(text, 'ISLAND', '') : text, plan, idea, seeing ? letter(plan, idea ?? {}, pic) : undefined), names = new Set(pic.names.map((n) => n.name))
    // what somebody answered about a thing stays, wherever the thing is now
    const now = Object.entries(notes.answers ?? {}).reduce((s, [name, said]) => { const l = seeing?.all.find((o) => o.name === name), line = l && pageLine(seeing!, l); return line && s.includes(line) ? s.replace(line, () => answered(seeing!, l, said, (start) => described(start, plan, name, said))) : names.has(name) && !seeing ? described(s, plan, name, said) : s }, body(blank, 'ISLAND')), next = put(blank, 'ISLAND', now)
    if (same(now, own)) return
    note({ first: { ...notes.first, ISLAND: now } })
    if (!own.trim() && !matchMedia('(prefers-reduced-motion: reduce)').matches) setWriting({ all: now.split(/(?<=[.!?])\s+/), n: 1 })
    write(next)
  }, [text, plan, pic, idea, builds, brought, anew])
  // what somebody told the Idea page already is there when they open the person, the cover or the trophy
  useEffect(() => {
    if (!['HOST', 'COVER', 'TROPHY'].includes(t.part) || text === undefined || !builds || scene || body(text, t.part).trim() || notes.first?.[t.part] !== undefined) return
    const now = body(firstWords(text, null, idea), t.part).trim()
    if (!now) return
    note({ first: { ...notes.first, [t.part]: now } })
    write(put(text, t.part, now))
  }, [tab, text, idea, builds, scene])

  useEffect(() => {
    if (!written) return
    const t = setTimeout(() => setWriting((w) => (w && w.n < w.all.length + 2 ? { ...w, n: w.n + 1 } : null)), written.n < written.all.length ? 210 : 300)
    return () => clearTimeout(t)
  }, [written])

  // ---- what the server knows. asked for when somebody does something or comes back, and never on a timer ----
  // the frame looks now and then while somebody waits for a yes, and what it finds belongs on this page too
  const seen = useRef(map.reviews)
  useEffect(() => { if (seen.current !== map.reviews) { seen.current = map.reviews; setLive({ painting: map.painting, reviews: map.reviews, paintings: map.paintings }) } }, [map.reviews])
  const look = useCallback(async () => {
    const { map: m } = await mapvis.map(here.current.map.id)
    if (!over.current) setLive({ painting: m.painting, reviews: m.reviews, paintings: m.paintings })
  }, [])
  useEffect(() => {
    void look().catch(() => {})
    const back = () => { if (document.visibilityState === 'visible') void look().catch(() => {}) }
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [map.id])
  const review = live.reviews.find((r) => r.what === 'paint' && !r.thing)
  /** what lies on the server next to that question */
  const sentWith = async (id: string) => {
    const { files } = await mapvis.review(id), [words, plan, people] = await Promise.all(['paint.txt', 'plan.json', FOLK].map(async (n) => (files[n] ? fetch(files[n].url).then((r) => r.text()) : '')))
    if (!over.current) setAsked({ id, words, plan: drawing(plan), stage: files[GUIDE]?.sha, guides: Object.fromEntries(Object.entries(files).map(([n, f]) => [n, f.sha])), people })
  }
  useEffect(() => { if (review && asked?.id !== review.id) void sentWith(review.id).catch(() => {}) }, [review?.id])

  // whoever waits for a yes wants to know from whom
  useEffect(() => {
    if (!map.group || !review || review.answer || who.length) return
    void mapvis.group(map.group.id).then(({ group }) => !over.current && setWho(group.people.filter((p) => p.role === 'owner' || (p.role === 'helper' && !map.people.some((b) => b.id === p.id))).map((p) => p.nick))).catch(() => {})
  }, [review?.id, review?.answer])

  /** somebody who went to another tab reads it up there when a painting is back */
  const calls = () => {
    if (document.visibilityState === 'visible') return
    const was = document.title, back = () => { if (document.visibilityState === 'visible') { document.title = was; document.removeEventListener('visibilitychange', back) } }
    document.title = `Painted: ${here.current.map.title}`
    document.addEventListener('visibilitychange', back)
  }
  // somebody waits for every painting that's on its way, as long as this page is open
  useEffect(() => {
    for (const j of live.paintings) {
      if (j.state !== 'painting' || waits.current.has(j.id)) continue
      waits.current.add(j.id)
      void (async () => {
        for (let bad = 0; !over.current;) {
          try {
            const { job } = await mapvis.painting(j.id)
            bad = 0
            if (over.current) return
            setLive((l) => ({ ...l, paintings: l.paintings.map((x) => (x.id === job.id ? job : x)) }))
            if (job.state !== 'painting') {
              if (job.state === 'done') calls()
              else if (job.piece) setWrong(job.say)
              break
            }
          } catch (e) {
            if (e instanceof Nope && e.status && e.status < 500) break
            await new Promise((ok) => setTimeout(ok, Math.min(20_000, 1500 * 2 ** bad++)))
          }
        }
        waits.current.delete(j.id)
        if (!over.current) void look().catch(() => {})
      })()
    }
  }, [live.paintings])

  // ---- what the game needs ----
  // a name somebody just gave counts right away, until the file is there
  const loaded = scenes.find((s) => s.year === (t.year ?? 1))?.kept ?? null, [gave, setGave] = useState<{ was: Kept; now: Kept } | null>(null), game = gave && gave.was === loaded ? gave.now : loaded
  const lacks_ = useMemo(() => lacksIn(scenes, t.year, game, art, all), [scenes, t.year, game, art, all]), nameless = lacks_.find((n) => !n.name)
  // everything that lies in the game stands in the list already, once for all of the same
  useEffect(() => {
    if (t.part !== 'THINGS' || text === undefined || !builds || !lacks_.length) return
    const was = body(text, 'THINGS', t.year), now = filled(was, lacks_, notes.game ?? [])
    if (now.text === was) return
    note({ game: now.had })
    write(put(text, 'THINGS', now.text, t.year))
  }, [me, text, builds, lacks_, notes.game])

  // ---- where this painting is ----
  /** the things that are too big for the sheet, and get a picture of their own */
  const { sizes, scenes: raws } = useSizes(map, file), large = useMemo(() => bigOnes(all.things, sizes), [all.things, sizes])
  /** everything that can move: what stands under THINGS, and then every other picture somebody put there */
  const moving = t.part === 'MOVES', movers = useMemo(() => [...new Set([...all.things.map((x) => x.name), ...art])].filter((n) => art.includes(n)), [all, art]), move = moving ? all.moves.find((m) => m.key === mover.key) : undefined
  /** where its picture and its wish are written down. every move has its own */
  const slot = (k: Kind, m = move): Slot => (k === 'moves' ? `moves ${m?.key ?? ''}` : inYear(k, t.year))
  /** a cover can be cut out of the own painting, and the game has a few trophies. the painter isn't needed for either of them */
  const isFree = (x: Tab) => x.part === 'COVER' || x.part === 'TROPHY'
  /** its pictures are there, and none of them was painted here */
  const thingsOf = (x: Tab) => readIn(x.year).things, had = (x: Tab) => (scene || isFree(x)) && anew !== keyOf(x) && x.part !== 'MOVES' && !x.kinds.some((k) => notes.kept?.[inYear(k, x.year)]) && (x.part === 'ISLAND' ? brought : (x.part === 'TROPHY' && !!gift) || !!smallOf(x, files, thingsOf(x)) && (x.part !== 'THINGS' || thingsOf(x).every((y) => art.includes(y.name))))
  // what should be different next time. it's kept with the map, because a yes can take a day
  const mine_ = t.kinds.map((k) => slot(k)).find((k) => notes.wish?.[k] !== undefined), wish = draft && t.kinds.includes(draft.kind) ? draft.text : mine_ ? notes.wish![mine_]! : null
  const whole: Now = { words: text === undefined ? text : words, part: t.part, kinds: t.kinds, plan: plans.now, stage: map.files[inYear(GUIDE, t.year)]?.sha, drawn: !!plan?.blocks.length, group: !!map.group, had: had(t), looks: !builds, free: !brought && isFree(t), review, asked: asked && person ? { ...asked, words: asHost(asked.words, asked.people, person) } : asked, jobs: live.paintings.filter((j) => !PERSON.includes(j.what) || (j.who ?? '') === person), notes, wishes: wish !== null }, base = forYear(whole, t.year)
  /** the same questions about another card */
  const card = (x: Tab): Now => forYear({ ...whole, part: x.part, kinds: x.kinds, stage: map.files[inYear(GUIDE, x.year)]?.sha, had: had(x), free: !brought && isFree(x), wishes: x.kinds.some((k) => notes.wish?.[inYear(k, x.year)] !== undefined) }, x.year)
  /** the same questions about one move of one thing. it stands on any yes, and that one is good for a few of them */
  const ofMove = (m: Move | undefined, wishes = notes.wish?.[slot('moves', m)] !== undefined): Now => {
    const yes = live.reviews.find((r) => r.what === 'paint' && r.answer === 'yes' && !r.thing), small = yes ? SMALL - live.paintings.filter((j) => j.review === yes.id && j.what === 'moves' && j.state !== 'refused').length : 0
    return { ...whole, part: 'MOVES', kinds: ['moves'], drawn: movers.length > 0, plan: map.files[`art/${m?.who}.png`]?.sha, had: false, review: small > 0 ? yes : review, small, jobs: live.paintings.filter((j) => j.move && j.move.key === m?.key), notes: { ...notes, kept: { moves: notes.kept?.[slot('moves', m)] } }, wishes }
  }
  const state = moving ? ofMove(move, wish !== null) : base, at = where(state), { kind, job, no } = upNext(state), kept = state.notes.kept, keptJob = (k: Kind) => state.jobs.find((j) => j.id === kept?.[k])
  const movesAt = Object.fromEntries(all.moves.map((m): [string, At] => [m.key, where(m.key === move?.key ? state : ofMove(m))]))
  /** every painting of it that came back. somebody who tried again can still take the one from before */
  const dones = state.jobs.filter((j) => j.what === kind && j.state === 'done'), showJob = at === 'some' ? job! : at === 'here' || at === 'kept' ? dones.find((j) => j.id === old) ?? (at === 'here' ? job! : keptJob(kind) ?? null)
    // whoever writes down what should be different sees the one it's about
    : (wish !== null && at !== 'painting' ? dones.find((j) => j.id === old) ?? dones.at(-1) : null) ?? keptJob(kind) ?? null
  /** an island that changed part by part is still the same painting, so only its newest one is in the row, or the one somebody looks at */
  const tries_ = dones.filter((j) => !j.root || (dones.some((o) => o.root === j.root && o.id === showJob?.id) ? j.id === showJob?.id : dones.findLast((o) => o.root === j.root) === j))
  /** why the last try came to nothing. it stays there for a day, also when the one from before is good enough */
  const reason = builds && no && wish === null && (at === 'ready' || (at === 'words' ? no.from['paint.txt']?.sha === wordsSha : ['here', 'kept', 'some'].includes(at) && Date.now() - Date.parse(no.at) < 864e5)) ? no.say : ''
  /** the drawing is another one than the one it was painted from. it can get painted again, but nobody has to */
  const redrawn = kind === 'island' && !!plans.kept && plans.kept !== plans.now
  /** every sheet of things that came back, the oldest one first. they lie on top of each other, because a second one only has the things that got new words */
  const sheets = kind === 'things' ? dones : [], under = (j: Job) => sheets.slice(0, sheets.findIndex((x) => x.id === j.id) + 1 || sheets.length), sheetIds = sheets.map((j) => j.id).join()
  const layered = (j: Job | null | undefined) => {
    if (!j || kind !== 'things') return j
    const left_ = new Set(all.things.map((x) => x.name)), waits_ = j.state === 'done' ? [] : j.only ?? [...left_]
    return { ...j, pictures: [...under(j)].reverse().flatMap((x) => x.pictures.filter((p) => (x.id === j.id || left_.has(p.part)) && !waits_.includes(p.part))) }
  }
  /** how each thing was described when it got painted last */
  const [were, setWere] = useState<Record<string, string> | null>(null)
  useEffect(() => {
    setWere(null)
    if (!sheetIds) return
    let gone = false
    void Promise.all(sheets.map(async (j) => [j, j.from['paint.txt'] ? read(await fetch(j.from['paint.txt'].url).then((r) => r.text()), [], [], j.year).things : []] as const)).catch(() => []).then((list) => {
      if (!gone) setWere(Object.fromEntries(list.flatMap(([j, things]) => things.filter((x) => j.pictures.some((p) => p.part === x.name)).map((x) => [x.name, x.look]))))
    })
    return () => { gone = true }
  }, [sheetIds])
  /** the big ones that only have a little picture. somebody pulled them up after they were painted */
  const grown = kind === 'things' && large.length ? large.filter((b) => { const p = layered(showJob)?.pictures.find((x) => x.part === b.name); return p && Math.max(p.w, p.h) < Math.max(b.w, b.h) / 2 }).map((b) => b.name) : []
  /** what gets painted on a second sheet: the things with new words, and the ones somebody names. what's fine stays, and the page says so */
  const named = were ? all.things.filter((x) => were[x.name] !== x.look || (!!wish && says(wish, x.name.replaceAll('_', ' ')))).map((x) => x.name) : [], fresh = named.length ? named : grown, only = fresh.length && fresh.length < all.things.length ? fresh : undefined
  const stay = only ? all.things.map((x) => x.name.replaceAll('_', ' ')).filter((n) => !only.includes(n) && !only.includes(n.replaceAll(' ', '_'))) : [], stays = stay.length > 2 ? `The other ${COUNT[stay.length] ?? stay.length} stay.` : stay.length ? `The ${stay.join(' and the ')} stay${stay.length > 1 || isMany(stay[0]) ? '' : 's'}.` : ''
  const setWish = (text: string | null) => {
    setDraft(text === null ? null : { kind, text })
    if (text === null) setOne(null)
    if (text === null && mine_) note({ wish: { ...notes.wish, [mine_]: undefined } })
  }

  // ---- the flat drawing of the place. a picture somebody made somewhere else stays what it is ----
  const PLACE = inYear('drafts/stage.json', t.year), setSha = map.files[PLACE]?.sha, setMine = useRef<Record<string, string>>({}), picture_ = !!state.stage && !setSha && !set
  useEffect(() => { delete setMine.current[PLACE]; setSet(null) }, [PLACE])
  useEffect(() => {
    let gone = false
    if (setSha) void here.current.file(PLACE).then((b) => b?.text()).then((s) => { if (s && s !== setMine.current[PLACE] && !gone) { setMine.current[PLACE] = s; setSet(readStage(s)) } })
    return () => { gone = true }
  }, [PLACE, setSha])
  const draws = (next: Stage, done: boolean) => {
    const now = wet(next, body(words, 'GAME', t.year))
    // a thing with another color has another color in the words too
    const other = now.shapes.length === set?.shapes.length ? now.shapes.findIndex((s, i) => s.name && s.name === set.shapes[i].name && s.color !== set.shapes[i].color) : -1
    setSet(now)
    if (!done) return
    if (other >= 0) { const was = body(words, 'GAME', t.year), said = recolored(was, set!.shapes[other], now.shapes[other].color); if (said !== was) write(put(words, 'GAME', said, t.year)) }
    const text_ = (setMine.current[PLACE] = JSON.stringify(now))
    void fileOf(new ImageData(new Uint8ClampedArray(drawFlat(noFigures(now))), W, H)).then((b) => { if (setMine.current[PLACE] === text_) here.current.change({ [PLACE]: text_, [inYear(GUIDE, t.year)]: b }) })
  }
  // there are words for the place and nobody drew it. then it's the plain one everybody sees on Game, because without a drawing nobody can paint it
  const bare = builds && !brought && !!body(words, 'GAME', t.year).trim() && !setSha && !map.files[inYear(GUIDE, t.year)] && !map.files[inYear('art/stage.png', t.year)]
  useEffect(() => { if (bare) draws(START, true) }, [bare])

  // ---- the questions, one after the other. the words write themselves out of the answers ----
  // a part has no spaces at its end in the file, and somebody who writes needs the one behind every word, so the box shows what they typed as long as it's the same words
  const own = body(words, t.part, t.year), shown_ = box?.part === me && box.text.replace(/^\s*\n/, '').trimEnd() === own ? box.text : own, fault = all.faults[t.part]?.[0] ?? (kind === 'busy' ? all.faults.WAITING?.[0] : undefined)
  // somebody said yes to exactly these words, so nobody has to change them any more. a move costs so little that its words never need one
  const open = builds && (at === 'words' || at === 'no' || (at === 'ready' && (!map.group || moving)) || (at === 'asked' && moving)) && wish === null
  /** without a move that's open it's about the thing somebody clicked on, or the first one that can't do anything yet */
  const about = mover.who || (movers.find((n) => !all.moves.some((m) => m.who === n)) ?? movers[0] ?? '')
  const unknown = useMemo(() => (nameless ? { id: `name ${nameless.ids[0]}`, name: nameless.ids[0], ask: 'What is this?', like: 'paper lantern', put: (s: string) => s } as ReturnType<typeof questions>[number] : null), [nameless?.ids.join()])
  const list = useMemo(() => (!open || (lost_ && t.part === 'ISLAND') ? [] : t.part === 'THINGS' && unknown ? [unknown] : moving ? (move || !about ? [] : [doing(about, all.moves.filter((m) => m.who === about).map((m) => m.move))]) : questions(t.part, own, plan, set, seeing).filter((q) => !past[`${me} ${q.id}`])), [open, lost_, me, own, plan, past, set, move, about, all, unknown]), q = writing || checks ? undefined : list[0]
  const why = useHint(q?.why ? `why ${q.why}` : '', q?.why ?? '', !!reply.trim())
  const bad = q && reply.trim() ? cant(t.part, reply, known) ?? (moving && reply.trim().split(/\s+/).length < 3 ? { say: 'Say a little more about what happens.' } : t.part === 'THINGS' && q.id.startsWith('more') && twice(own, reply) ? { say: `There's one called ${reply.trim()} already. Give this one another name.` } : null) : null, box_ = q?.name && t.part === 'ISLAND' ? spots.rows.find((l) => l.name === q.name && l.id.startsWith('box ')) : undefined, been = Object.keys(past).filter((k) => k.startsWith(`${me} `)).length
  const answer = () => {
    if (!q || bad) return
    // a name goes to all of the same ones in the game, and then their line comes by itself
    if (game && q === unknown) {
      const now = renamed({ kept: game, place: START }, nameless!.ids, { name: reply.trim().toLowerCase() }).kept
      setGave({ was: loaded!, now }); setReply('')
      since.current = performance.now()
      return here.current.change({ [sceneOf(t.year ?? 1)]: asFile(now) })
    }
    const now = q.put(own, reply), a = now.length - own.length
    setPast({ ...past, [`${me} ${q.id}`]: 1 })
    if (now !== own && !moving) setSaid([...said_, { part: me, words, then: now, set, id: `${me} ${q.id}`, reply, first: notes.first, answers: notes.answers }])
    since.current = performance.now()
    setReply('')
    if (now === own) return
    // and then it's about how that one ends
    if (moving) { const m = read(put(words, t.part, now), known, art).moves.at(-1); if (m) setMover({ who: m.who, key: m.key }) }
    // the new piece shows itself in the text for a moment
    let i = 0
    while (i < own.length && now[i] === own[i]) i++
    setNew(a > 0 ? [i, i + a] : null)
    puts_(put(words, t.part, now, t.year))
    if (t.part === 'GAME' && !picture_ && set) { const next = tinted(set, q.id, reply); if (next !== set) draws(wet(next, reply), true) }
    if (t.part === 'ISLAND' && notes.first?.ISLAND && same(notes.first.ISLAND, own)) note({ first: { ...notes.first, ISLAND: now }, ...(q.name && { answers: { ...notes.answers, [q.name]: reply } }) })
  }
  /** the last answer goes out of the words again, and the question comes back with it. what somebody wrote by hand after it never goes away */
  const last_ = said_.at(-1)?.part === me && same(own, said_.at(-1)!.then) ? said_.at(-1)! : null
  const back_ = () => {
    if (!last_) return
    setSaid(said_.slice(0, -1))
    setPast(Object.fromEntries(Object.entries(past).filter(([k]) => k !== last_.id)))
    again_.current = last_.reply
    since.current = performance.now()
    if (t.part === 'GAME' && last_.set && last_.set !== set) draws(last_.set, true)
    puts_(last_.words)
    note({ first: last_.first, answers: last_.answers })
  }
  useEffect(() => { setReply(again_.current); again_.current = ''; if (q && !(document.activeElement instanceof HTMLTextAreaElement)) field.current?.focus({ preventScroll: true }) }, [q?.id, me])
  useEffect(() => { if (!fresh_) return; const x = setTimeout(() => setNew(null), 1800); return () => clearTimeout(x) }, [fresh_])

  // ---- the one sentence under the words ----
  // when the drawing is only a sketch, what stands in it gets into the order by itself, so nobody has to write all of it down
  const line = useMemo<{ say: string; must?: boolean; word?: string; add?: string } | null>(() => {
    if (!own.trim() || !open) return null
    if (fault) return { say: fault.say, must: true, word: fault.word }
    if (t.part === 'ISLAND' && plan && seeing) { const m = missed(seeing, own)[0]; if (m) return { say: gone(plan, m.name), must: !!plan.exact, add: pageLine(seeing, m) } }
    else if (t.part === 'ISLAND' && plan) { const m = missing(plan, own)[0]; if (m) return { say: gone(plan, m), must: !!plan.exact, add: sentence(plan, m) } }
    if (t.part === 'GAME') { if (!state.stage) return { say: 'Draw what stands in it.', must: true }; const m = set && unsaid(set, own)[0]; if (m) return { say: `The ${m.name} isn't in it.`, must: true } }
    const soft = move ? moveIdea(move) : better(t.part, t.year ? put(words, t.part, own) : words)
    return soft && { say: soft.say, word: soft.word, add: 'add' in soft ? (soft.add as string | undefined) : undefined }
  }, [own, fault, words, plan, t.part, open, set, state.stage, move, seeing])
  // the whole request gets put together here too, so somebody hears that it's too long before anybody says yes
  const cannot = useMemo(() => {
    if (moving) return start && start.key === move?.key ? start.no : ''
    if (!own.trim() || fault || !plan) return ''
    try { orders(kind, { words: all, plan, wish: wish?.trim(), file: (n) => raws[n] ?? ANY, ours: () => ANY, onto: () => ANY, rough: () => ANY }); return '' } catch (e) { return e instanceof Cant ? e.message : '' }
  }, [kind, all, plan, wish, fault, own, moving, move, start, raws])
  // what a move costs depends on how big the thing is
  const stillSha = move && map.files[`art/${move.who}.png`]?.sha
  useEffect(() => {
    if (!move || !stillSha) return
    let gone = false
    void file(`art/${move.who}.png`).then((b) => b && pixOf(b)).then((p) => {
      if (!p || gone) return
      try { setStart({ key: move.key, price: moveCosts(long(move) ? 16 : 8, still(p, move).pix.width), no: '' }) } catch (e) { setStart({ key: move.key, price: 1, no: (e as Error).message }) }
    }).catch(() => {})
    return () => { gone = true }
  }, [move?.key, move?.how, move?.jump, stillSha])
  /** "the copper pot" alone doesn't say what's wrong with it */
  const half = !!near_.current && wish?.trim() === `the ${near_.current}`
  const good = !cannot && !!own.trim() && (moving ? !!move && !cant('MOVES', move.does, known) : !fault && !line?.must) && (wish === null || ((!!wish.trim() || redrawn || !!only || !!grown.length) && !half)) && (wish === null || !sheets.length || !!were)

  // ---- doing something ----
  const run = async (what: string, f: () => Promise<void>) => {
    if (busy) return
    setBusy(what)
    setWrong('')
    try { await f() } catch (e) { const said = e instanceof Nope || e instanceof Bad || e instanceof Stuck; if (!said) console.error(e); setWrong(said ? (e as Error).message : 'Something broke. Try it again.') } finally { setBusy('') }
  }
  /** everything is on the server, and the picture of the drawing with it */
  const saved = async () => {
    const plan_ = await here.current.file('plan.json').then((b) => b?.text() ?? null)
    if (plan_ && pic) {
      const sha = await sha256(plan_), old = json<Row>(await here.current.file('guide.json').then((b) => b?.text()), {})
      const has = here.current.map.files
      // a picture from before the edges filled up was plain, so an island nobody painted yet gets a new one
      if (old.plan !== sha || !has['guide.png'] || (!old.edges && !has['drafts/island.png'] && !painted(has))) here.current.change({ 'guide.png': await fileOf(pic.sky), 'guide.json': JSON.stringify({ by: 'mapvis', origin: pic.origin, paper: [pic.sky.width, pic.sky.height], plan: sha, edges: 1 }) })
    }
    await here.current.save()
  }
  const askYes = (yes = false) => run(yes ? 'paint' : 'ask', async () => {
    if (draft?.text.trim()) note({ wish: { ...notes.wish, [slot(kind)]: draft.text.trim() } })
    await saved()
    if (review && !review.answer) await mapvis.takeBack(review.id)
    const { review: r } = await mapvis.ask(map.id, 'paint', wish?.trim() ? `${t.name}: ${wish.trim()}` : '')
    await sentWith(r.id)
    // the owner has nobody else to ask, so for him it's all one step
    if (yes) { await mapvis.answer(r.id, 'yes', '', 1); await look(); return paints() }
    await look()
  })
  const paintIt = () => run('paint', async () => { await saved(); await paints() })
  /** one that got lost gets looked up at the painter, and that's free. then it's there, or it's still on its way, or the button is back */
  const find = () => run('look', async () => { const { job: j } = await mapvis.lookUp(job!.id); setLive((l) => ({ ...l, paintings: l.paintings.map((x) => (x.id === j.id ? j : x)) })); await look() })
  /** the other cards the same yes is good for. somebody who asked for all of them at once doesn't want to press seven buttons */
  const others = at === 'ready' && !moving && wish === null && !one ? TABS.filter((x) => x !== t && x.part !== 'MOVES' && !readIn(x.year).faults[x.part] && !!body(words, x.part, x.year).trim() && where(card(x)) === 'ready') : []
  const paintAll = () => run('paint', async () => {
    await saved()
    // the one that costs the most to look at first, and it's also the one everybody waits for
    for (const x of TABS.filter((y) => y === t || others.includes(y))) goes_((await mapvis.paint(map.id, upNext(card(x)).kind, '', undefined, x.year, x.part === 'HOST' ? person : '')).job)
  })
  const sayYes = () => run('yes', async () => { await mapvis.answer(review!.id, 'yes', '', 1); await look() })
  const paints = async () => {
    // the rest of a painting is the same request again, with what somebody wished for the first time
    const r = await (move ? mapvis.paintMove(map.id, move.key, wish?.trim()) : mapvis.paint(map.id, kind, at === 'some' ? job!.wish : wish?.trim(), only, t.year, person)).catch(slow)
    setCloser(null)
    if (r) goes_(r.job)
    else { setWish(null); await look() }
  }
  /** the painter can take longer than a page waits. it goes on without the page, and what it made comes by itself */
  const slow = (e: unknown) => { if (e instanceof Nope && !e.status) return null; throw e }
  const goes_ = (j: Job) => {
    setWish(null)
    setOld(undefined)
    setLive((l) => ({ ...l, paintings: [...l.paintings.filter((x) => x.id !== j.id), j], painting: l.painting && { ...l.painting, left: Math.max(0, l.painting.left - j.cost) } }))
  }
  /** what gets painted again is one of the squares, so nobody has to say what's wrong with it */
  const square_ = !!one && !!showJob?.squares?.some((b) => b.join() === one.join())
  /** only one thing on it, for 1. somebody stays right there and sees how it comes in */
  const paintOne = () => run('one', async () => {
    const { job: j } = square_ ? await mapvis.paintPart(map.id, showJob!.id, one!, wish!.trim()) : await mapvis.paintPiece(map.id, kind as 'island' | 'game', showJob!.id, one!, wish!.trim(), t.year)
    setCloser(spot)
    goes_(j)
  })
  /** all of it once more from close up, a square after the other. whoever closes the page finds it further on when he comes back */
  const paintCloser = () => run('paint', async () => {
    const j = showJob!
    try { setCloser(null); goes_((await mapvis.paintCloser(map.id, j.id, squares[j.id])).job) }
    catch (e) { if (e instanceof Nope && e.code === 'price' && typeof e.more.cost === 'number') setSquares((all) => ({ ...all, [j.id]: e.more.cost as number })); throw e }
  })
  /** a part of it like it was before, and with another click like it was after */
  const partBack = (box: Box) => run('back', async () => { const { job: j } = await mapvis.partBack(map.id, showJob!.id, box); setCloser(spot); goes_(j) })
  /** the try somebody took, now or the last time they kept it */
  const picked = (part = '') => {
    // a thing that isn't on the newest sheet is still the one somebody took from the sheet before
    for (const j of showJob ? (kind === 'things' ? [...under(showJob)].reverse() : [showJob]) : []) { const k = `${j.id} ${part}`, n = pick[k] ?? notes.pick?.[k]; if (n !== undefined) return n; if (j.pictures.some((p) => p.part === part)) return 0 }
    return 0
  }
  const keepIt = () => run('keep', async () => {
    const j = showJob
    if (!j) return
    if (j.move) {
      change(await keepMove(j, without, Object.keys(map.files)))
      note({ kept: { ...notes.kept, [slot(kind)]: j.id }, without: { ...notes.without, [j.id]: without }, aside: [...new Set([...(notes.aside ?? []), ...dones.map((d) => d.id)])].filter((id) => id !== j.id) })
      setOld(undefined)
      // it goes on by itself next to the others, and somebody can give the next thing a move
      return setMover({ who: '', key: '' })
    }
    const came_ = inFiles(await keep(kind, layered(j)!, picked, said), t.year), kept_ = person ? Object.fromEntries(Object.entries(came_).map(([n, f]) => [fileFor(n, person), f])) : came_
    // in a minigame he's a picture like everything else, and he can get moves there
    const front = person && kind === 'host' ? kept_[`drafts/${person}/south.png`] : null
    if (front instanceof Blob) kept_[`art/${peopleIn(folk).find((p) => p.id === person)!.code}.png`] = await fileOf(tight(await pixOf(front)))
    change(kept_)
    // the painting takes the place of what somebody drew himself
    const mine = new Map(kind === 'things' ? stillGray(scenes, all.things.map((x) => x.name)).map((s) => [sceneOf(s.year), asFile(s.kept)] as const) : [])
    for (const [n, s] of mine) change({ [n]: s })
    // and what's big in the game stays as big as it was there, in every year
    for (const [n, b] of kind === 'things' && large.length ? Object.entries(raws) : []) {
      const was = mine.get(n) ?? new TextDecoder().decode(b)
      let now = was
      for (const l of large) { const p = kept_[`art/${l.name}.png`]; if (p instanceof Blob) { const { width: w, height: h } = await pixOf(p); now = fitted(now, l.name, { w, h }, l) } }
      if (now !== was) change({ [n]: now })
    }
    // somebody else on the island has to learn to breathe again
    const other = kind === 'host' && notes.kept?.host && notes.kept.host !== j.id ? { breathing: undefined, busy: undefined } : {}
    note({ kept: { ...notes.kept, [slot(kind)]: j.id, ...other }, pick: { ...notes.pick, ...Object.fromEntries(Object.entries(pick).filter(([k]) => (kind === 'things' ? under(j) : [j]).some((x) => k.startsWith(`${x.id} `)))) }, aside: [...new Set([...(notes.aside ?? []), ...dones.map((d) => d.id)])].filter((id) => id !== j.id) })
    setOld(undefined)
    setCloser(null)
  })
  /** what's wrong starts with its name, when somebody was just looking at it. something small gets painted again alone */
  const other = (at_?: Stop) => {
    near_.current = at_?.name ?? ''
    setDraft({ kind, text: at_?.name ? `the ${at_.name} ` : '' })
    setOne(at_ && pix && around(at_.box, pix.width, pix.height) ? at_.box : null)
    setOld(showJob?.id)
  }

  // ---- the pictures in the middle ----
  /** one thing that's getting painted again or just came back, and which painting it's on */
  const piece = (at === 'painting' ? job : at === 'here' || wish !== null ? showJob : null)?.piece, flat = kind === 'island' || kind === 'game'
  const [paintings, setPaintings] = useState<Record<string, Pix>>({}), loads = useRef(new Set<string>())
  /** how many squares an island has when it's painted again from close up. that's what it costs */
  const [squares, setSquares] = useState<Record<string, number>>({})
  /** one that goes on from square to square has another picture every time */
  const grows = (j: Job | null | undefined) => j?.state === 'painting' && j.piece?.how === 'closer', stepOf = (j: Job, n = j.there[0]) => (grows(j) ? `${j.id} ${n}` : j.id)
  useEffect(() => {
    if (!flat) return
    for (const j of live.paintings.filter((x) => (x.state === 'done' && (x.id === showJob?.id || x.id === piece?.of)) || (grows(x) && x.id === job?.id))) {
      const key = stepOf(j)
      if (paintings[key] || loads.current.has(key) || !j.pictures[0]) continue
      loads.current.add(key)
      // a painting is a megabyte in the memory, and nobody needs more than the last few
      void pixOf(j.pictures[0].url).then((p) => {
        if (j.what === 'island' && !j.squares) { const n = areas({ w: p.width, h: p.height, rgba: new Uint8Array(p.data.buffer) }).length; if (!over.current) setSquares((all) => ({ ...all, [j.id]: n })) }
        return grows(j) ? p : wordsOn(p, j)
      }).then((p) => (j.what !== 'island' ? p : grows(j) ? cutOut(p) : withExtras(cutOut(p), j))).then((p) => !over.current && setPaintings((all) => ({ ...Object.fromEntries(Object.entries(all).slice(-4)), [key]: p }))).catch(() => {}).finally(() => loads.current.delete(key))
    }
  }, [flat, showJob?.id, piece?.of, live.paintings])
  /** the newest of its pictures that's here already */
  const newest = grows(job) ? Array.from({ length: job!.there[0] }, (_, i) => paintings[stepOf(job!, job!.there[0] - i)]).find((p) => p) : undefined
  const [stage, setStage] = useState<Pix>()
  const guide = map.files[inYear(GUIDE, t.year)]?.sha
  useEffect(() => {
    let gone = false
    if (guide) void file(inYear(GUIDE, t.year)).then((b) => b && pixOf(b)).then((p) => p && !gone && setStage(p)); else setStage(undefined)
    return () => { gone = true }
  }, [guide, t.year])

  // the painting of a finished island is one of its files. when the drawing has another size the two can't lie on each other
  const mine_had = at === 'had' && flat ? map.files[kind === 'island' ? 'map/scene.png' : inYear('art/stage.png', t.year)] : undefined
  useEffect(() => { if (mine_had && !paintings[mine_had.sha]) void pixOf(mine_had.url).then((p) => !over.current && setPaintings((all) => ({ ...Object.fromEntries(Object.entries(all).slice(-3)), [mine_had.sha]: p }))).catch(() => {}) }, [mine_had?.sha])
  // a dark island can be bright for a while, the same way as on Build
  const sunny = useBright(), time = kind === 'island' ? plan?.time : undefined, lit_ = (p: Drawn) => (sunny ? p.pic : p.eve)
  // what somebody took out is gone everywhere, also while one thing on it gets painted again
  const about_ = at === 'painting' ? job : showJob, said = useMemo(() => (about_ ? saidOn(about_, live.paintings, notes.extra) : []), [about_, live.paintings, notes.extra]), raw = (!mine_had && flat && showJob && paintings[showJob.id]) || null
  const pix = (mine_had ? paintings[mine_had.sha] : raw && cleared(raw, said)) || null, was = newest ?? ((piece && paintings[piece.of] && cleared(paintings[piece.of], said)) || null), drew = was ?? (kind === 'island' ? (pic && lit_(pic)) ?? null : kind === 'game' ? stage ?? null : null), from = mine_had && (!pix || drew?.width !== pix.width || drew.height !== pix.height) ? null : drew
  // while the first words come, everything a sentence is about lights up. after that it's the thing the line under the words is about
  const told = writing ? writing.all[writing.n - 1] : over_, pointed = atSpot.startsWith('which ') ? [atSpot.slice(6)] : atSpot ? spots.rows.filter((s) => s.id === atSpot && s.name).map((s) => s.name) : writing || over_ ? (told && pic ? pic.names.filter((x) => x.own && says(told, x.name)).map((x) => x.name) : []) : at === 'here' || at === 'kept' ? [] : q?.name ? [q.name] : []
  // nobody keeps a painting that isn't all there yet, because Enter is quick
  const all_ = !flat || (!!showJob && came === showJob.id), tray = useMemo(() => (pic && !flat ? canvasOf(pic.pic).toDataURL() : undefined), [pic, flat]), now = at === 'painting' || busy === 'paint'
  const shown: Shown = { from: trial ? lit_(trial.was ? pic! : trial.pic) : from, to: checks || now ? null : pix, part: was && piece ? piece.box : undefined, mode: now ? 'waits' : checks ? 'still' : pix && at === 'here' && (!piece || was) && !(piece?.how === 'closer' || piece?.how === 'back') ? 'comes' : pix ? 'both' : 'still', half: at === 'here' && piece?.how === 'closer', key: showJob?.id ?? '', drawn: kind === 'island' ? (trial && !trial.was ? trial.pic : pic) : null, lit: kind === 'island' && !trial ? (fly && !atSpot && !over_ ? [fly.name] : pointed) : [], island: kind === 'island' }

  // ---- the close look at a painting, before somebody keeps it ----
  const there = pix ?? was, extra = raw && kind === 'island' ? foundOn(raw) : [], unsaid_ = extra.filter((e) => saidOf(said, e) === undefined)
  const stops = useMemo(() => [...(round && round.id === showJob?.id ? round.all : unsaid_).map((e) => undrawn(e, saidOf(said, e))), ...(!there || !flat ? [] : kind === 'game' ? onPlace(set) : showJob?.squares ? showJob.squares.map((box, i): Stop => ({ name: '', ask: 'Is this part right?', box, square: i + 1 })) : pic && pic.pic.width === there.width ? onIsland(pic) : [])], [there, raw, said, round, flat, kind, set, pic, showJob])
  /** the last time something happened to one square, and what that was */
  const lastAt = (box: Box): Job | null => { for (let j: Job | null | undefined = showJob, n = 0; j && n < 90; j = live.paintings.find((x) => x.id === j!.piece?.of), n++) if (j.piece?.how && (j.piece.how === 'closer' ? j.squares! : [j.piece.box]).some((b) => b.join() === box.join())) return j; return null }
  /** the thing that got painted again. it's one of the big ones, or one that somebody clicked on */
  const again = useMemo((): number | Stop | null => { if (!piece || piece.how === 'closer') return null; const i = stops.findIndex((s) => s.box.join() === piece.box.join()); return i < 0 ? { name: '', ask: 'Is it right now?', box: piece.box } : i }, [piece?.box.join(), stops])
  const spot = closer === undefined ? (at === 'painting' || (at === 'here' && !looked.includes(showJob?.id ?? '')) ? again : null) : closer
  const stop_ = !there || spot === null || !(at === 'here' || at === 'kept' || wish !== null || (at === 'painting' && piece)) ? undefined : typeof spot === 'number' ? stops[spot] : spot, stop = stop_?.extra ? undrawn(stop_.extra, saidOf(said, stop_.extra)) : stop_
  /** the painter gave back the same thing */
  const nothing = useMemo(() => at === 'here' && !!piece && (!piece.how || piece.how === 'part') && !!pix && !!was && !news(was, pix), [at, piece, pix, was])
  /** the answer stays with the painting, for everybody. one that's kept already gets kept again the way it is now */
  const tell = (e: Extra, out: boolean) => {
    const j = showJob!, now = { ...notes.extra, [j.id]: [...(notes.extra?.[j.id] ?? []).filter((s) => s.box.join() !== e.box.join()), { box: e.box, out }] }
    note({ extra: now })
    if (j.id === kept?.[kind] && out !== !!saidOf(said, e)) void run('keep', async () => { change(await keep(kind, j, picked, saidOn(j, live.paintings, now))) })
  }
  const yes_ = () => {
    since.current = performance.now() - 950
    // the next big thing, as long as nobody looked at all of them yet
    if (typeof spot === 'number' && spot < stops.length - 1 && !looked.includes(piece?.of ?? showJob!.id)) return setCloser(spot + 1)
    const now = [...looked.filter((x) => x !== showJob!.id), showJob!.id].slice(-60)
    localStorage.setItem(LOOKED, JSON.stringify(now))
    setLooked(now)
    setCloser(null)
  }
  const clicked = (x: number, y: number) => {
    if (!builds || wish !== null || at === 'had') return
    // a click on something nobody drew, or where it was, and somebody can say something else about it
    const e = pix && extra.find((o) => o.mask[y * pix.width + x])
    if (e) { since.current = performance.now() - 950; return setCloser(undrawn(e)) }
    // next to the island there's only water, and that's the way back
    if (kind === 'island' && pix && !pix.data[(y * pix.width + x) * 4 + 3]) return setCloser(null)
    since.current = performance.now() - 950
    setCloser(kind === 'game' ? clickedIn(set, x, y) : pic && pic.pic.width === pix?.width ? clickedOn(pic, x, y) : null)
  }

  // ---- a move that came back ----
  const without = (showJob && (taken[showJob.id] ?? notes.without?.[showJob.id])) || [], watched = moving && (at === 'here' || at === 'kept') && wish === null ? showJob : null, tryPics = usePics(watched), { made, no: stuck } = useStrip(watched, tryPics, without)
  const toggle = (n: number) => showJob && setTaken({ ...taken, [showJob.id]: without.includes(n) ? without.filter((x) => x !== n) : [...without, n] })
  /** a click on a thing or on one of its moves */
  const choose = (who: string, key = '') => { setMover({ who, key }); setDraft(null); setOld(undefined); setWrong(''); since.current = performance.now() - 950; requestAnimationFrame(() => field.current?.focus({ preventScroll: true })) }
  /** another end for a move, in its line */
  const endIt = (how: How) => { if (move) puts_(put(words, 'MOVES', own.split('\n').map((l) => (movesOf(l, all.things, [], art).out[0]?.key === move.key ? ends(l, how) : l)).join('\n'))) }

  /** what it costs to paint this one again from close up, and 0 when that can't be done right now. it's only for somebody who wants more in it, and nobody has to */
  const offer = kind === 'island' && flat && (at === 'here' || at === 'kept') && all_ && wish === null && !stop && !!showJob && (!map.group || !!showJob.review) && may.includes('paint') ? (showJob.squares?.length ?? squares[showJob.id] ?? 0) : 0, richly = offer > 0 && (!live.painting || live.painting.left >= offer)
  // what to look at, one sentence for each of them. it's what went wrong on our own islands
  const team = kind === 'things' && all.things.some((x) => PEOPLE.test(x.look)), closes = at === 'here' && all_ && !!stops.length && !!showJob && !looked.includes(showJob.id)
  const tip = grows(job) ? `Painting it from close up, ${Math.min(job!.there[0] + 1, job!.there[1])} of ${job!.there[1]}` : at !== 'here' || wish !== null || (flat && (closes || stop || !all_)) ? '' : flat ? "Click on anything that isn't right." : kind === 'things' ? (big ? (team ? 'Who has the best face?' : 'Which one is best?') : team ? 'Click somebody to see the face.' : 'Click one for its other tries.')
    : kind === 'cover' && dones.at(-1)!.pictures.length > 1 ? 'Which one is nowhere cut off?' : kind === 'trophy' ? 'Which one is clear when tiny?' : ''
  // which one is best is the question there. the others are only for somebody who doesn't know yet that he can click on it
  const asks_ = !!big || kind === 'cover' || kind === 'trophy' || grows(job), trick = !tip || asks_ ? '' : flat ? 'click a painting' : 'click a try', later_ = useHint(trick, tip), tip_ = asks_ ? tip : later_
  useEffect(() => { if (wish !== null && flat) knows('click a painting'); if (big) knows('click a try') }, [wish !== null, big, flat])

  const [sure, setSure] = useState<{ say: string; price: number; act: () => Promise<unknown> } | null>(null)
  // ---- keys ----
  // a game can do without moves, so somebody hears about them once, right after the things. somebody who stands still is fine too, when there's nothing left to let them breathe
  const lacks = (x: Tab) => !brought && !had(x) && (x.part === 'MOVES' ? (all.moves.length ? all.moves.some((m) => !notes.kept?.[slot('moves', m)]) : t.part === 'THINGS') : x.kinds.some((k, i) => !notes.kept?.[inYear(k, x.year)] && !(i && live.painting && costs(k, all.things, sizes) > live.painting.left)))
  const next = TABS.findIndex((x, i) => i !== tab && lacks(x)), boss = may.includes('answer')
  // while somebody waits for a yes there's always another one to write
  const write_ = TABS.findIndex((x, i) => i !== tab && x.part !== 'MOVES' && lacks(x) && !covered(card(x), x.kinds[0], x.part)), money = live.painting, price = one ? 1 : move ? (start?.key === move.key ? start.price : 1) : at === 'some' && kind === 'things' && job ? restOf(job, all.things, sizes) : costs(kind, some(all.things, only), sizes), poor = !!money && price > money.left, sum = price + others.reduce((n, x) => n + costs(upNext(card(x)).kind, thingsOf(x), sizes), 0), every = others.length > 0 && !poor && (!money || sum <= money.left)
  /** a move that somebody can do something with right now. one that came back is the first */
  const waiting = moving ? all.moves.find((m) => ['here', 'some', 'lost'].includes(movesAt[m.key])) ?? all.moves.find((m) => ['words', 'ready'].includes(movesAt[m.key])) : undefined
  // before anybody asks or pays for an island there's one look at what the painter gets wrong, and one next to a finished one.
  // both come again when the drawing is another one. a drawing gets another sha when it's saved, so it's known by what's on it
  // the Build page says it again there, and holds on to the thing somebody clicked
  const toBuild = (first?: Open) => {
    const key = `mapvis.looks.${map.id}`, all = (first ? [first, ...spots.rows.filter((l) => l !== first)] : spots.rows).filter((l) => l.name && !l.can && !l.side)
    if (all.length) sessionStorage.setItem(key, JSON.stringify(all.map(({ name, say }) => ({ name, say }))))
    else sessionStorage.removeItem(key)
    if (first?.side) { const [part, ...id] = first.side.split(' '); sendToSide({ block: first.blocks[0], part: Number(part), id: id.join(' ') }) }
    go('build')
  }
  /** what the button of a spot does. whatever can be repaired right here changes the drawing, and undo takes it back */
  const repair = (s: Open, said?: string) => run('fix', async () => {
    if (!s.can) return toBuild(s)
    const now = await spots.fix(s.id, said)
    // it can't be done without breaking something, so somebody does it on Build with that thing in the hand
    if (!now) return toBuild(s)
    if (s.asks) { stepped(); return putPlan(now) }
    // before and after take turns until somebody says which one it is
    setFly(null)
    setTrial({ id: s.id, now, pic: drawn(now), was: false })
  })
  const takes = (yes: boolean) => { if (yes && trial) { stepped(); putPlan(trial.now) } setTrial(null) }
  useEffect(() => { if (!trial) return; const t = setInterval(() => setTrial((o) => o && { ...o, was: !o.was }), 1100); return () => clearInterval(t) }, [trial?.id])
  useEffect(() => setTrial(null), [plan])
  useEffect(() => { setFly(null); setTrial(null) }, [t.part])
  /** it comes close, and everything else gets dark. the same click again goes back */
  const flyTo = (name: string, at?: [number, number]) => {
    const l = seeing?.all.find((o) => o.name === name || o.has.includes(name)), [x0, y0, x1, y1] = l?.box ?? (at ? [at[0] - 40, at[1] - 40, at[0] + 40, at[1] + 40] : [0, 0, 0, 0])
    setFly((f) => (f?.name === name || x1 <= x0 ? null : { name, box: [x0, y0, x1 - x0, y1 - y0] as unknown as Stop['box'] }))
  }
  /** that thing on the drawing is what the idea means */
  const tie = (name: string) => {
    const s = seeing?.all.find((o) => o.name === name), said = lost_ && answersTo(idea ?? {}, lost_)
    if (!s || !said || !plan) return
    const g = plan.blocks[s.who[0]].group
    let top = g
    while (top && plan.groups?.[top]?.in) top = plan.groups[top].in
    stepped()
    putPlan(top && plan.groups?.[top] ? { ...plan, groups: { ...plan.groups, [top]: { ...plan.groups[top], answers: said } } } : { ...plan, blocks: plan.blocks.map((b, i) => (i === s.who[0] ? { ...b, answers: said } : b)) })
  }
  // the big things, and what somebody saw in them who doesn't know the island. it comes by itself once, before anybody asks or pays
  const [guess, setGuess] = useState<Look[] | null>(null), guessed = useRef(false), bigs = kind === 'island' && builds && !brought && seeing && !lost_ && at !== 'painting' ? strange(seeing) : [], new_ = unseen(bigs, notes.seen), wrong_ = wrongly(bigs, notes.seen)
  const CHECKED = `mapvis.checked.${map.id}`, look_ = (act: () => void) => () => {
    if (new_.length && pic && !pic.big && !guessed.current) { guessed.current = true; return setGuess(new_) }
    // an island that fits on no paper can't get painted at all, whatever somebody looked at or said yes to
    if (kind !== 'island' || !pic || (!pic.big && (checks === 'full' || localStorage.getItem(CHECKED) === mark))) { setChecks(''); return act() }
    since.current = performance.now() - 700
    localStorage.setItem(CHECKED, mark)
    setChecks('full')
  }
  // whoever repairs something while the two pictures are open has looked at this one too
  useEffect(() => { if (checks === 'full') localStorage.setItem(CHECKED, mark) }, [checks, mark, CHECKED])
  /** what the gold button says. somebody with a name gets called by it */
  const called = person || idea?.host?.yes === false ? '' : (idea?.host?.name ?? '').trim(), call = kind === 'breathing' && /^[\p{L}'-]{2,12}$/u.test(called) ? `Let ${called} breathe` : PAINT[kind]
  const start_ = (act: () => Promise<void>) => (map.group && !(kind === 'island' && pic?.big) ? () => void act() : look_(() => void act()))
  /** what a cover can be cut out of */
  const sources = useMemo((): From[] => {
    const f = map.files, isle = f['drafts/island.png'] ?? (painted(f) ? f['map/scene.png'] : undefined), big = pic && f['drafts/island.png'] ? onIsland(pic).reduce<Stop | null>((a, b) => (!a || b.box[2] * b.box[3] > a.box[2] * a.box[3] ? b : a), null) : null
    return [...(isle ? [{ name: 'Island', url: isle.url, isle: true, ...(big && { first: big.box }) }] : []), ...(f['art/stage.png'] ? [{ name: 'Place', url: f['art/stage.png'].url }] : [])]
  }, [map.files['drafts/island.png']?.sha, map.files['map/scene.png']?.sha, map.files['art/stage.png']?.sha, pic])
  const cuts = kind === 'cover' && builds && !!sources.length && wish === null && ['words', 'no', 'asked', 'ready', 'had', 'lost'].includes(at), startCut = () => setCutting({ from: 0, near: nearFor(sources[0].first) })
  const near = useNear(tab)
  const closer_ = useCallback((way: 1 | -1) => setCutting((c) => c && { ...c, near: Math.max(0, Math.min(NEAR.length - 1, c.near + way)) }), [])
  /** what's done or lost in this part doesn't come up again when somebody took a free one */
  const aside = () => [...new Set([...(notes.aside ?? []), ...state.jobs.filter((j) => t.kinds.includes(j.what)).map((j) => j.id)])]
  const takeCut = () => run('keep', async () => {
    const p = cut.current?.()
    if (!p) return
    change(await coverFiles(p))
    note({ kept: { ...notes.kept, cover: undefined }, aside: aside() })
    setCutting(null); setAnew('')
  })
  /** a trophy of the game goes into the file that python reads too, and the shelf in the game looks there */
  const give = (name: string) => void run('gift', async () => {
    const own = json<Own>(await here.current.file('island.json').then((b) => b?.text()), {})
    here.current.change({ 'island.json': `${JSON.stringify({ ...own, extras: { ...own.extras, trophy: name } })}\n` })
    note({ aside: aside() })
    setGift(name); setAnew('')
  })
  const another = !!showJob && (showJob.id !== kept?.[kind] || (!!showJob.move && without.join() !== (notes.without?.[showJob.id] ?? []).join()) || Object.keys(pick).some((k) => k.startsWith(`${showJob.id} `) && pick[k] !== (notes.pick?.[k] ?? 0)))
  const keeps = kind === 'things' || kind === 'host' ? 'Keep them' : 'Keep it'
  /** nothing gets paid before somebody said yes to the price, in a box that isn't where the button was */
  const pay = (say: string, price: number, act: () => Promise<unknown>) => setSure({ say, price, act })
  const stateOf = (x: Tab): string => { const all = x.part === 'MOVES' ? Object.values(movesAt) : [text === undefined ? '' : where(card(x))]; return all.some((a) => a === 'here' || a === 'some') ? 'painted' : all.includes('painting') ? 'painting' : x.part === 'MOVES' ? (all.includes('kept') ? 'chosen' : map.live !== null ? 'in the code' : 'not yet') : had(x) || all.includes('kept') ? 'chosen' : all.includes('asked') ? 'asked' : 'not yet' }
  /** nobody looks for something on a finished island that it never had */
  const lacking = (x: Tab) => !builds && scene && x.part !== 'ISLAND' && ['not yet', 'asked'].includes(stateOf(x))
  // the button in the bar only ever goes to the next page. what this page does is down here, with the paintings it uses up on it
  const goes: { say: string; act: () => void; off?: boolean; uses?: number } | null = !builds ? null
    : at === 'empty' ? (moving ? { say: 'Things', act: () => to(TABS.findIndex((x) => x.part === 'THINGS')) } : { say: 'Build it', act: () => go('build') })
    // nothing is open, so it's the answer, the next move that needs somebody, or the next tab
    : moving && !move ? (reply.trim() ? { say: 'Next', act: answer, off: !!bad } : waiting ? { say: movesAt[waiting.key] === 'here' ? 'Look at it' : 'Next', act: () => choose(waiting.who, waiting.key) } : next < 0 ? null : { say: `Next: ${TABS[next].name}`, act: () => to(next) })
    : moving && at === 'painting' ? { say: 'Another move', act: () => choose('') }
    : moving && at === 'kept' && !another ? { say: 'Another move', act: () => choose('') }
    : one && wish !== null ? (may.includes('paint') ? { say: square_ ? 'Paint this part' : 'Paint only this', act: () => pay(square_ ? 'Paint this part' : 'Paint only this', price, paintOne), off: (!wish.trim() && !square_) || half || poor, uses: price } : null)
    // a click on one of the tries takes it, so there's nothing else to press
    : big && (at === 'here' || at === 'kept') ? null
    : (at === 'here' || at === 'kept') && stop ? (all_ ? (stop.extra && !stop.gone ? { say: 'Leave it', act: () => { tell(stop.extra!, false); yes_() } } : { say: !stop.gone ? 'Yes' : typeof spot === 'number' ? 'Next' : 'Done', act: yes_ }) : null)
    : at === 'had' ? (next < 0 ? null : { say: `Next: ${TABS[next].name}`, act: () => to(next) })
    : at === 'kept' && another ? { say: 'Take this one', act: () => void keepIt() }
    // the lines and the spots of the island can be drawn as soon as it's painted, and they write the python that somebody else types in by hand
    : at === 'kept' && kind === 'island' && next >= 0 ? null
    : at === 'kept' ? (next < 0 ? null : { say: `Next: ${TABS[next].name}`, act: () => setTab(next) })
    : at === 'some' ? (may.includes('paint') ? { say: 'Paint the rest', act: () => pay('Paint the rest', price, paintIt), uses: price } : null)
    : at === 'here' && closes ? { say: showJob?.squares ? 'Look at every part' : 'Look closer', act: () => { since.current = performance.now() - 950; setRound({ id: showJob!.id, all: unsaid_ }); setCloser(0) } }
    : at === 'here' ? (all_ ? { say: keeps, act: () => void keepIt(), off: moving && !made } : null)
    : at === 'lost' ? (may.includes('paint') ? { say: 'Look it up', act: () => void find() } : null)
    // whoever doesn't want to watch the first words come has them all at once
    : writing ? { say: 'Next', act: () => { since.current = performance.now() - 800; setWriting(null) } }
    : q && !q.loose ? { say: 'Next', act: answer, off: !!bad }
    // when nothing is left to pay with, the free way comes first, and an island can go on without the rest
    : at === 'ready' && poor && cuts ? { say: 'Cut it out', act: startCut }
    : at === 'ready' && poor && (scene || notes.kept?.island) ? null
    : at === 'ready' && may.includes('paint') ? { say: every ? `Paint all ${COUNT[others.length + 1]}` : call, act: start_(async () => pay(every ? `Paint all ${COUNT[others.length + 1]}` : call, every ? sum : price, every ? paintAll : paintIt)), off: !good || poor, uses: every ? sum : price }
    : at === 'asked' && boss ? { say: 'Say yes', act: () => pay('Say yes', price, sayYes), uses: price }
    : at === 'asked' ? (write_ < 0 ? null : { say: `Next: ${TABS[write_].name}`, act: () => setTab(write_) })
    : at === 'words' && boss && may.includes('ask') ? { say: call, act: look_(() => pay(call, price, () => askYes(true))), off: !good || poor, uses: price }
    : (at === 'words' || at === 'no') && may.includes('ask') ? { say: review && !review.answer ? 'Ask again' : 'Ask for a yes', act: look_(() => void askYes()), off: !good || at === 'no' } : null
  // too big for one painting can't get paid for at all
  // nobody pays for a picture of something that has no name, and no paper is big enough for an island that's too big
  const gold = goes?.uses && kind === 'island' && (pic?.big || spots.rows.some((s) => s.asks)) ? { ...goes, off: true } : goes
  useEffect(() => {
    const key = (e: globalThis.KeyboardEvent) => {
      if (sure || guess) return
      const typing = (e.target as HTMLElement).matches?.('textarea, input'), button = (e.target as HTMLElement).matches?.('button, a')
      // the gold button behind the window isn't there right now, and it would paint all of them
      if (cutting && cuts && e.key === 'Escape') return setCutting(null)
      if (cutting && cuts && e.key === 'Enter') { if (button) return; e.preventDefault(); if (!e.repeat && !busy) void takeCut(); return }
      if (e.key === 'Escape' && typing) return (e.target as HTMLElement).blur()
      if (e.key === 'Escape') { setBig(''); if ((at === 'here' || at === 'kept') && wish === null) setCloser(null); return }
      if (e.key === 'Enter' && e.target === field.current && !e.ctrlKey && !(moving && !reply.trim())) { e.preventDefault(); return answer() }
      // Enter for the last question must not ask or paint right away
      if (e.key === 'Enter' && (e.repeat || performance.now() - since.current < 1200)) return e.preventDefault()
      if (e.key === 'Enter' && gold && !gold.off && !busy && ((typing && (e.ctrlKey || e.metaKey || e.target === field.current)) || (!typing && !button))) { e.preventDefault(); return gold.act() }
      if (typing || e.ctrlKey || e.metaKey || e.altKey) return
      const n = Number(e.key) - 1
      // the number is for the tab, and not for the field that gets the focus there
      if (n >= 0 && n < TABS.length) { e.preventDefault(); to(n) }
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  })

  /** the same thing is chosen when the Game page opens */
  const toGame = (id: string) => { sendTo({ say: '', there: false, page: 'game', pick: id }); if (t.year) goTo(`/map/${map.slug}/game?year=${t.year}`); else go('game') }
  /** the moves of an island that's in the game come out of its code, so there's no page for them */
  const inCode = (x: Tab) => x.part === 'MOVES' && stateOf(x) === 'in the code'
  const to = (n: number) => {
    if (inCode(TABS[n])) return
    setTab(n); setAnew(''); setDraft(null); setMover({ who: '', key: '' }); setOne(null); setOld(undefined); setWrong(''); setChecks(''); setCloser(undefined); setBig(''); setCutting(null)
    // a click on a tab takes the focus away from the field, also when it's the tab somebody is on
    requestAnimationFrame(() => field.current?.focus({ preventScroll: true }))
  }
  // somebody clicked the trophy in the list of what's missing, so its tab comes up
  const errand = useErrand('paint')
  // the one of a later year comes a moment after the page does
  useEffect(() => { if (!errand) return; const n = TABS.findIndex((x) => keyOf(x) === errand.tool); if (n >= 0) to(n); if (n >= 0 || !/-\d$/.test(errand.tool ?? '')) sendTo(null) }, [errand, TABS])
  const typed = (value: string) => {
    // whoever empties the box wants to write it on their own, so the first words stay away
    if (t.part === 'ISLAND') emptied.current = !value.trim()
    // and the questions start over
    if (!value.trim()) setPast((all) => Object.fromEntries(Object.entries(all).filter(([k]) => !k.startsWith(`${me} `))))
    setBox({ part: me, text: value })
    puts_(put(words, t.part, value, t.year))
  }
  /** the word the sentence is about gets chosen in the words, and a missing one gets its sentence */
  const fix = () => {
    if (!line) return
    if (line.add) return puts_(put(words, t.part, `${own.replace(/\s+$/, '')} ${line.add}`, t.year))
    if (line.word) seek(line.word)
    else setList(true)
  }
  /** opens the list at the line with this word in it */
  const seek = (word: string) => { setList(true); setSought((f) => ({ word, n: (f?.n ?? 0) + 1 })) }

  /** one question goes along with every card that has its words, so somebody hears how many that are */
  const asks = at === 'asked' && !moving ? TABS.filter((x) => x.part !== 'MOVES' && covered(card(x), x.kinds[0], x.part)).length : 0, odd = kind === 'things' ? all.things.find((x) => x.name.includes('_'))?.name : undefined
  const panel = !checks && !(cutting && cuts) && at !== 'empty' && at !== 'loads' && at !== 'had' && !((at === 'here' || at === 'kept' || (at === 'painting' && piece)) && wish === null)
  const say = wrong || (panel ? '' : reason) || (map.pretend && ['painting', 'some', 'here'].includes(at) ? 'Only a test.' : at === 'painting' ? (grows(job) ? 'You can leave. It goes on when you come back.' : `${piece ? 'About a minute' : LONG[kind]}. You can leave.`) : (at === 'here' || at === 'kept') && showJob?.piece?.how === 'closer' && showJob.say ? showJob.say : at === 'asked' ? (boss ? '' : `${asks > 1 ? `All ${COUNT[asks]} wait` : 'Waiting'} for ${who.length && who.length < 4 ? who.join(' or ') : 'a yes'}.`) : at === 'some' ? `${job!.there[0]} of ${job!.there[1]} came back. ${job!.say}` : at === 'no' && !q ? 'Change something first.' : at === 'kept' && redrawn ? 'The drawing changed since then.' : at === 'kept' && odd && !big ? `In python it's called ${odd}.` : at === 'had' ? (kind === 'island' && !pic ? 'Painted without a drawing.' : '') : at === 'empty' ? (moving ? 'First your things need a picture.' : 'Nothing is drawn yet.') : at === 'lost' ? `${job!.say || 'PixelLab never answered.'}${boss || !map.group ? '' : ` If nothing helps, ${map.group.owner} can give it back.`}` : poor && at === 'ready' ? `Your group can't pay that this month.${cuts ? ' Cut one out for free.' : ''}` : !builds && at !== 'loads' ? 'Only its builders can paint it.' : '')
  const heard = !map.group || !review?.answer || (wish !== null && at !== 'no') ? '' : review.answer === 'yes' ? (at === 'ready' ? review.words || 'Yes.' : '') : at === 'no' || at === 'words' ? review.words || 'Not yet.' : ''
  /** nobody needs the painter for one more cloud. somebody who got an anchor instead drew it in two minutes and loved it */
  const byHand = kind === 'things' && builds && !!all.things.length && <p className="line dim type">Or draw it: <b>draw {(only ?? all.things.map((x) => x.name))[0]}</b> in the terminal.</p>
  const point = (name: string) => seek(name.split(' ').at(-1)!)
  /** closed, it's one small button, and somebody who has nothing in it yet gets the empty line right away. the first words of an island come by themselves */
  const lines = (may: boolean) => own.trim() ? <>
    <button className={`button lister${list_ ? ' on' : ''}`} aria-expanded={list_} onClick={(e) => { setList(!list_); setSought(null); setOver(''); if (e.detail) e.currentTarget.blur() }}>Words for the painter</button>
    {list_ && <Lines text={shown_} part={t.part} like={t.like} may={may} word={line?.word} fresh={fresh_} find={sought} change={typed} over={kind === 'island' ? setOver : undefined} />}
  </> : q || writing || (t.part === 'ISLAND' && !emptied.current) ? null : <Lines text={shown_} part={t.part} like={t.like} may={may} fresh={null} find={null} change={typed} />
  return (
    <Frame className={`paint${time && !sunny ? ` ${time}` : ''}`} rail={false}>
      <style>{css}</style>
      <Panel className="shots" title="Pictures">
        <div role="listbox" aria-label="Pictures">
          {TABS.map((x, i) => inCode(x) || lacking(x) ? null : <Fragment key={keyOf(x)}>{headOver(TABS, i) && <h4 className="of-year" role="presentation">{headOver(TABS, i)}</h4>}<Shot className={`pict${i !== tab && stateOf(x) === 'painted' ? ' fresh' : ''}`} on={i === tab} name={x.name.split(',')[0]} go={() => to(i)} data-keys={i < 9 ? `${i + 1}` : undefined} data-tip={x.name} data-side="right" pic={<Small tab={x} n={i + 1} files={map.files} things={thingsOf(x)} gift={x.part === 'TROPHY' && had(x) ? gift : ''} done={x.part !== 'MOVES' || (all.moves.length > 0 && !lacks(x))} />}><i className={`is-${stateOf(x).replace(/ /g, '-')}`}>{stateOf(x)}</i></Shot></Fragment>)}
        </div>
      </Panel>
      <div className="p-view" ref={near.view}>
      <div className="p-near" style={near.style}>
      {cutting && cuts ? <div className="sea"><img src="/look/sea.webp" alt="" /><div className="tray wide"><Cutout from={sources[cutting.from] ?? sources[0]} near={cutting.near} closer={closer_} take={cut} /></div></div> : checks === 'full' && pic && plan ? <Check mine={pic.pic} plan={plan} spots={spots.rows} lit={atSpot} over={setAtSpot} /> : at === 'empty' && kind === 'island' && builds ? <Check /> : kind === 'game' && !picture_ && ['words', 'no', 'asked', 'ready'].includes(at) && !now ? <Place key={me} map={map} file={file} year={t.year} lit={q?.name ? [q.name] : []} open={toGame} />
        : kind === 'things' && !!game && (nameless || (q && !q.loose)) && ['words', 'no', 'asked', 'ready'].includes(at) && !now ? <Place key={me} map={map} file={file} year={t.year} lit={q === unknown ? nameless?.ids : lacks_.find((n) => q?.id === `look ${n.name}`)?.ids} open={toGame} />
        : flat ? <Isle shown={shown} choose={lost_ && !q ? tie : point} came={setCame} wide={(at === 'here' || at === 'kept' || at === 'had' || (at === 'painting' && !!piece)) && wish === null} low={!!tip} near={stop ?? (fly && !trial && kind === 'island' ? { name: fly.name, ask: '', box: fly.box } : undefined)} frame={one ?? (at === 'painting' && was ? piece?.box : stop?.square ? stop.box : undefined)} pick={clicked} spots={kind === 'island' && builds && !brought && !writing && !q && !trial && !lost_ ? spots.rows : []} lit={atSpot} overSpot={setAtSpot} pins={heard && review!.answer !== 'yes' && kind === 'island' ? review!.notes.filter((n) => n.on === 'blocks' && !n.done) : []} />
        : <div className="sea"><img src="/look/sea.webp" alt="" /><div className={`tray${(at === 'here' || at === 'kept' || at === 'had') && wish === null ? ' wide' : ''}`}>{moving ? (watched ? <Watch key={watched.id} job={watched} pics={tryPics} made={made} no={stuck} toggle={toggle} /> : <Movers who={movers} moves={all.moves} states={movesAt} files={map.files} now={move?.key ?? about} choose={choose} />) : <Shelf key={person} kind={kind} job={layered(at === 'painting' ? job : showJob)} files={files} pick={picked} choose={(n, part = '') => showJob && setPick({ ...pick, [`${showJob.id} ${part}`]: n })} things={all.things} gift={gift} give={builds ? give : undefined} island={tray} open={at === 'here' || at === 'kept' ? big : ''} setOpen={setBig} />}</div></div>}
      </div>
      {tip_ && <h2 className="full near">{tip_}</h2>}
      {cutting && cuts && <h2 className="full near">Drag it until it looks good.</h2>}
      {checks === 'full' && <h2 className="full">Is yours as full as this one?</h2>}
      {at === 'empty' && kind === 'island' && builds && <h2 className="full near">Your blocks turn into this.</h2>}
      {stop && wish === null && at !== 'painting' && all_ && <h2 className="full near">{typeof spot === 'number' && <span className="pips">{stops.map((s, i) => <s key={s.name} className={i < spot ? 'done' : i === spot ? 'now' : ''} />)}</span>}{nothing ? 'Nothing changed. Is it right like this?' : stop.ask}</h2>}
      </div>
      <Panel right className="goes-in" title={t.name} foot={cutting && cuts ? <div className="buys">
        <button className="button" onClick={() => setCutting(null)}>Back</button>
        {sources.length > 1 && <button className="button" onClick={() => { const from = 1 - cutting.from; setCutting({ from, near: nearFor(sources[from].first) }) }}>{sources[1 - cutting.from].name}</button>}
        <button className="button" onClick={() => setCutting({ ...cutting, near: (cutting.near + 1) % NEAR.length })}>{cutting.near < NEAR.length - 1 ? 'Closer' : 'Far away'}</button>
        <Btn gold off={!!busy} go={() => void takeCut()}>{busy ? 'Saving' : 'Take this'}</Btn>
      </div> : <div className="buys">
        {money && builds && (at === 'words' || at === 'no' || at === 'ready') && <Money left={money.left} most={money.most} price={every ? sum : price} />}
        {cuts && at !== 'asked' && gold?.say !== 'Cut it out' && <button className="button" onClick={startCut}>Cut it out</button>}
        {every && gold?.say.startsWith('Paint all') && !checks && <button className="button" disabled={!!busy || !good} onClick={start_(async () => pay(call, price, paintIt))}>Only this one</button>}
        {checks === 'full' && <button className="button" onClick={() => toBuild()}>Build more</button>}
        {at === 'asked' && builds && !one && <button className="button" disabled={!!busy} onClick={() => run('back', async () => { await mapvis.takeBack(review!.id); await look() })}>Take it back</button>}
        {at === 'lost' && (boss || !map.group) && <button className="button" disabled={!!busy} onClick={() => void run('lost', async () => { await mapvis.neverPainted(job!.id); await look() })}>Give it back</button>}
        {at === 'some' && builds && <button className="button" disabled={!!busy} onClick={() => void keepIt()}>Keep it like this</button>}
        {at === 'had' && builds && (kind !== 'island' || pic) && <button className="button" onClick={() => { setAnew(me); since.current = performance.now() }}>{!brought && isFree(t) ? 'Paint my own' : kind === 'things' || kind === 'host' ? 'Paint them again' : 'Paint it again'}</button>}
        {(at === 'here' || at === 'kept') && all_ && builds && wish === null && !stop && !big && <button className="button" onClick={() => other()}>Try again</button>}
        {at === 'kept' && kind === 'island' && next >= 0 && builds && !another && !stop && wish === null && <button className="button" onClick={() => to(next)}>{TABS[next].name}</button>}
        {(at === 'here' || at === 'kept') && stop && all_ && builds && wish === null && <button className="button" onClick={() => (stop.extra ? tell(stop.extra, !stop.gone) : other(stop))}>{stop.square ? 'This part again' : !stop.extra ? 'Not right' : stop.gone ? 'Put it back' : 'Take it out'}</button>}
        {(at === 'here' || at === 'kept') && stop?.square && all_ && may.includes('paint') && wish === null && lastAt(stop.box) && <button className="button" disabled={!!busy} onClick={() => void partBack(stop.box)}>{lastAt(stop.box)!.piece!.how === 'back' ? 'The new one' : 'How it was'}</button>}
        {offer > 0 && builds && !stop && !big && !(at === 'here' && closes) && <button className="button" disabled={!!busy || !richly} onClick={() => pay(RICHER, offer, paintCloser)}>{RICHER}</button>}
        {at === 'here' && closes && builds && !stop && wish === null && <button className="button" disabled={!!busy} onClick={() => void keepIt()}>{keeps}</button>}
        {wish !== null ? <button className="button" onClick={() => setWish(null)}>Back</button> : last_ && !checks && !writing && (at === 'words' || at === 'ready' || at === 'no') && <button className="button" onClick={back_}>Back</button>}
        {one && wish !== null && <button className="button" onClick={() => setOne(null)}>Paint all of it</button>}
        {gold && <Btn className={gold.uses ? 'pays_' : 'main_'} off={gold.off || !!busy || !!trial} go={gold.act}>{busy === 'ask' || busy === 'paint' || busy === 'one' ? 'Saving' : gold.uses && kind === 'island' && spots.rows.length && gold.say === call ? 'Paint anyway' : gold.say}{!!gold.uses && <i className="uses">{money ? `${gold.uses} of ${Math.floor(money.left).toLocaleString('en-US')}` : gold.uses}</i>}</Btn>}
      </div>}>
      {at === 'had' && <Section name={map.live !== null ? 'In the game' : 'From before'}><p className="line">{map.live !== null ? 'The game shows this one right now. It stays until a new one gets its yes.' : 'This one came with the island.'}</p></Section>}
      {kind === 'island' && builds && !brought && !cutting && wish === null && ['words', 'no', 'ready', 'asked'].includes(at) && !q && !writing && !lost_ && (spots.rows.length > 0 || wrong_.length > 0 || checks === 'full') && <Section name="Before you pay" className={`spots${spots.looks ? ' looks' : ''}`}>
        {spots.rows.map((s, i) => <Todo key={s.id} n={i + 1} row={s} on={s.id === atSpot} over={(on) => setAtSpot(on ? s.id : '')} off={!!busy || spots.looks} act={(said) => void repair(s, said)} fly={() => flyTo(s.name, s.at)} trial={trial?.id === s.id ? (trial.was ? 'Before' : 'After') : undefined} takes={takes} />)}
        {wrong_.map((s, i) => <div key={`saw ${s.name}`} className={`todo saws${atSpot === `which ${s.name}` ? ' on' : ''}`} onPointerEnter={() => setAtSpot(`which ${s.name}`)} onPointerLeave={() => setAtSpot('')}>
          <button type="button" className="goes_" onClick={() => flyTo(s.name)}><i>{spots.rows.length + i + 1}</i><span>{`They saw ${notes.seen![s.name].saw}, not ${wordOf(s.name)}`}</span></button>
          <Btn go={() => { note({ seen: { ...notes.seen, [s.name]: { saw: wordOf(s.name), px: s.px } } }); point(s.name) }}>Say what it is</Btn>
          <Btn go={() => { sessionStorage.setItem(`mapvis.looks.${map.id}`, JSON.stringify([{ name: s.name, say: `They saw ${notes.seen![s.name].saw}` }])); go('build') }}>Change it</Btn>
        </div>)}
        {!spots.rows.length && !wrong_.length && !spots.looks && <p className="line good">Good to go.</p>}
      </Section>}
      {lost_ && panel && kind === 'island' && builds && !brought && !q && !writing && wish === null && <Section name="Which one is it?" className="which">
        <p className="line">{lost_}</p>
        <div className="p-two">{couldBe.slice(0, 6).map((s) => <span key={s.name} onPointerEnter={() => setAtSpot(`which ${s.name}`)} onPointerLeave={() => setAtSpot('')}><Btn go={() => { setAtSpot(''); tie(s.name) }}>{s.name}</Btn></span>)}</div>
      </Section>}
      {t.part === 'HOST' && !brought && <Folk all={peopleIn(folk)} now={person} taken={[...map.spots.map((q) => q.name), ...art]} pick={(id) => { setWhoIs(id); setDraft(null); setOld(undefined); setWrong(''); setBox(null); setPast({}); since.current = performance.now() - 700 }} add={builds ? (name) => { stepped(); const next = another_(folk, name); putFolk(next); setWhoIs(peopleIn(next).at(-1)!.id); setDraft(null); setBox(null); setPast({}) } : undefined} drop={builds && person && at !== 'painting' ? () => { stepped(); putFolk(less(folk, person)); change(Object.fromEntries(filesOf(map.files, person).map((n) => [n, null]))); setWhoIs('') } : undefined} place={person && files['drafts/host/south.png'] && !map.spots.some((q) => q.placement === person) ? () => go('spots') : undefined} />}
      {kind === 'things' && large.length > 0 && <BigOnes all={large} small={at === 'painting' ? [] : grown} turn={builds && wish === null && ['words', 'no', 'ready'].includes(at) ? (b, whole) => puts_(put(words, 'THINGS', turnedIn(own, b, whole))) : undefined} again={builds && wish === null && (at === 'here' || at === 'kept') ? () => other() : undefined} />}
      {panel && (
        <section className={`panel words${!list_ && !reason && !heard && wish === null && !(q || writing || (move && open) || line || (cannot && open) || stays || ((poor || !!no) && byHand)) ? ' only' : ''}`}>
          {reason ? <p className="said n">{reason}</p> : heard && <p className={`said n${review!.answer === 'yes' ? ' good' : ''}`}><b>{review!.answeredBy}</b> {heard}</p>}
          {wish !== null
            ? <>
                <h2>What should be different?</h2>
                <input autoFocus className="reply" value={wish} maxLength={300} placeholder="the roof is blue" onFocus={(e) => e.target.setSelectionRange(300, 300)} onChange={(e) => setWish(e.target.value)} spellCheck={false} autoComplete="off" aria-label="What should be different?" />
                {stays && <p className="line good">{stays}</p>}
                {!wish.trim() && byHand}
                <p className="line dim">{cannot && !one ? <span className="must">{cannot}</span> : half ? "Say what's wrong with it." : wish.trim() ? (one && !square_ ? fixed : wanted)(wish) : square_ ? 'Leave it empty and it only tries again.' : redrawn ? 'The painter gets your new drawing.' : ''}</p>
                {!one && lines(builds && at !== 'painting' && at !== 'asked')}
              </>
            : <>
                {q && !q.loose && been + list.length > 1 && <span className="pips">{Array.from({ length: Math.min(9, been + list.length) }, (_, i) => <s key={i} className={i < been ? 'done' : i === been ? 'now' : ''} />)}</span>}
                {writing ? <p className="scan">{nameOf(writing.all[Math.min(writing.n, writing.all.length) - 1], t.part)[0]}</p> : (q || (move && open)) && <h2>{q ? q.ask : 'How does it end?'}</h2>}
                {!q && move && open && <div className="ends">{(Object.keys(ENDS) as How[]).map((h) => <button key={h} className={`button${move.how === h ? ' on' : ''}`} data-tip={ENDS[h][1]} aria-pressed={move.how === h} onClick={(e) => { endIt(h); if (e.detail) e.currentTarget.blur() }}>{ENDS[h][0]}</button>)}</div>}
                {q && <input ref={field} className="reply" value={reply} placeholder={q.like} maxLength={200} spellCheck={false} autoComplete="off" aria-label={q.ask} onChange={(e) => setReply(e.target.value)} />}
                {q && (bad?.say ?? q.must ?? box_?.say ?? why) && <p className={`line${bad || q.must || box_ ? ' warm' : ' dim'}`}>{bad?.say ?? q.must ?? box_?.say ?? why}</p>}
                {q?.line && t.part === 'ISLAND' && <p className="line sentence">{reply.trim() && !bad ? q.put(q.line, reply) : q.line}</p>}
                {!q && line && (line.must || !cannot) ? <button className={`line${line.must ? ' must' : ''}`} onClick={fix}><i />{line.say}</button> : !q && cannot && open ? <p className="line must"><i />{cannot}</p> : !q && at !== 'painting' && <>{stays && <p className="line good">{stays}</p>}{(poor || !!no) && byHand}</>}
                {!writing && lines(builds && at !== 'painting')}
              </>}
        </section>
      )}
        {(at === 'here' || at === 'kept') && wish === null && all_ && !stop && kind !== 'things' && tries_.length > 1 && <div className={`olds_${flat ? ' side' : ''}`}>{tries_.slice(-6).map((j) => <button key={j.id} className={`pickone${j.id === showJob?.id ? ' pick' : ''}`} aria-label="Another try" onClick={() => setOld(j.id)}><Thumb job={j} /></button>)}</div>}
        {panel && kind === 'island' && plan && !checks && wish === null && (
          <>
            <Counts exact={!!plan.exact} set={(exact) => (stepped(), putPlan({ ...plan, exact: exact || undefined }))} />
            <Section><Yes name="Plants grow by themselves" on={plan.edges !== 'bare'} set={(on) => (stepped(), putPlan({ ...plan, edges: on ? undefined : 'bare', ...(on && { free: undefined }) }))} /></Section>
          </>
        )}
      </Panel>
      <Line left={<span role="status">{say || (kind === 'island' && panel ? 'Click a thing to change its words' : '')}</span>} middle={money && <Used part={1 - money.left / Math.max(1, money.most)}>{`${Math.floor(money.left)} left`}</Used>} right={<Zoom now={near.now} by={near.by} all={near.all} name={kind === 'island' ? 'Whole map' : 'Whole picture'} time={time} />} help={keys} />
      {guess && pic && <Guess all={guess} pic={pic} said={(name, saw) => note({ seen: { ...notes.seen, [name]: saw } })} close={() => setGuess(null)} />}
      {sure && <Ask title={`${sure.say}?`} close={() => setSure(null)}>
        <p className="pays-say">{`Costs ${sure.price}.`}{map.pretend ? ' This is a test, so nothing gets paid.' : money ? ` Then ${Math.max(0, Math.floor(money.left - sure.price))} are left.` : ''}</p>
        <div className="p-yesno"><Btn go={() => setSure(null)}>Not now</Btn><Btn gold className="pays" go={() => { const { act } = sure; setSure(null); void act() }}>{sure.say}</Btn></div>
      </Ask>}
      <InBar>
        {builds && <Undos undo={!!steps.current.undo.length && (() => jump('undo'))} redo={!!steps.current.redo.length && (() => jump('redo'))} />}
      </InBar>
      {keysBox}
    </Frame>
  )
}

/** one spot that isn't right yet: its number, what it is, and the button that does something about it */
function Todo({ n, row, on, off, over, act, fly, trial, takes }: { n: number; row: Open; on: boolean; off: boolean; over: (on: boolean) => void; act: (said?: string) => void; fly: () => void; /** which one of the two is on the picture right now */ trial?: string; takes: (yes: boolean) => void }) {
  const [said, setSaid] = useState('')
  return (
    <div className={`todo${on ? ' on' : ''}`} onPointerEnter={() => over(true)} onPointerLeave={() => over(false)} onFocus={() => over(true)}>
      <button type="button" className="goes_" onClick={fly}><i>{n}</i><span>{trial ?? row.say}</span></button>
      {trial ? <><Btn go={() => takes(false)}>No</Btn><Btn go={() => takes(true)}>Keep it</Btn></> : row.asks ? <input className="p-field" value={said} placeholder="fire pit" maxLength={40} spellCheck={false} autoComplete="off" aria-label={row.say} disabled={off} onChange={(e) => setSaid(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter' && said.trim()) act(said) }} onBlur={() => said.trim() && act(said)} /> : <Btn off={off} go={() => act()}>{row.button}</Btn>}
    </div>
  )
}

/** a painting very small, without the blue behind an island */
function Thumb({ job }: { job: Job }) {
  const [src, setSrc] = useState<string>()
  useEffect(() => { const p = job.pictures[job.move ? job.pictures.length >> 1 : 0]; if (p) void pixOf(p.url).then((x) => setSrc(canvasOf(smaller(job.what === 'island' ? tight(cutOut(x)) : job.what === 'game' || job.what === 'cover' ? x : tight(x), 150)).toDataURL())).catch(() => {}) }, [job.id])
  return src ? <img src={src} alt="" /> : <i />
}

/** the picture a tab shows. an island that came in finished has other names than one that was painted here */
const smallOf = (tab: Tab, files: IslandPage['map']['files'], things: Thing[]) => ({ ISLAND: ['drafts/island-small.png', ...(painted(files) ? ['pictures/sea-small.webp', 'map/scene.png'] : [])], GAME: [inYear('art/stage.png', tab.year)], THINGS: (tab.year ? things.map((x) => x.name) : artOf(files).filter((n) => !files[`drafts/${n.replace(/_/g, '-')}/south.png`])).map((n) => `art/${n}.png`), MOVES: Object.keys(files).flatMap((f) => stripIn(f) ?? []).map((s) => `art/${s.who}.png`), HOST: ['drafts/host/south.png', ...(files[STANDS] ? [] : ['map/assets/host/south-0.png'])], COVER: ['pictures/cover-left.webp'], TROPHY: ['pictures/trophy.png'] })[tab.part].find((f) => files[f])
/** what's there shows itself, and what isn't has the number of its key */
function Small({ tab, n, files, things, done, gift }: { tab: Tab; n: number; files: IslandPage['map']['files']; things: Thing[]; done: boolean; gift: string }) {
  if (gift) return <Gift name={gift} />
  const name = smallOf(tab, files, things)
  return done && name ? <img className={`pixels${tab.part === 'HOST' ? ' whole-body' : ''}`} src={files[name].url} alt="" /> : <span className="number">{n}</span>
}

/** the painter takes a drawing as a sketch and finds better shapes, and that's what makes an island rich. a court needs every line where it is */
const Counts = ({ exact, set }: { exact: boolean; set: (exact: boolean) => void }) => <Section name="How much does your drawing count?" className="counts">
  <div className="p-two"><Btn on={!exact} go={() => set(false)}>It's a sketch</Btn><Btn on={exact} go={() => set(true)}>Exactly like this</Btn></div>
  <p className="line dim">{exact ? 'Every line stays where you drew it. Good for a court or a floor with squares.' : 'Things stay where they are, and the painter finds better shapes.'}</p>
</Section>

/** what the group has left this month, and the bite this painting takes out of it */
function Money({ left, most, price }: { left: number; most: number; price: number }) {
  const part = (n: number) => `${Math.max(0, Math.min(100, (n / Math.max(1, most)) * 100))}%`, poor = price > left, n = Math.floor(left)
  return <div className="plate money"><b>{price > 0 ? `Costs ${price}, ` : ''}{n > 0 ? `${n} left` : 'none left'}</b><span className="bar"><i style={{ width: part(left - (poor ? 0 : price)) }} />{price > 0 && <u className={poor ? 'poor' : ''} style={{ width: part(Math.min(price, left)) }} />}</span></div>
}
export default PaintPage
