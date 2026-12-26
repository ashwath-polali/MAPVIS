import { seat, type Person } from './cards.ts'
import type { Ask, Row } from './db.ts'
import { problems } from './floor.ts'
import { guided } from './guide.ts'
import { lighthouse, type Lighthouse } from './lighthouse.ts'
import { find } from './maps.ts'
import { mayMap, needMap } from './may.ts'
import { listed, type FileInfo, type Sheet } from './names.ts'
import { broken, id, line, missing, No } from './no.ts'
import { sizeOf } from './png.ts'
import { publish } from './publish.ts'
import { keep } from './save.ts'
import type { Me, Site } from './site.ts'
import { painted } from './gray.ts'
import type { Spot } from './spots.ts'

export interface Note { id: string; x: number; y: number; on: string; says: string; by: string | null; at: string; done: boolean }
/** what somebody can ask a yes for */
export type What = 'idea' | 'paint' | 'game'
export interface Review {
  id: string
  what: What
  map: { id: string; slug: string; title: string; /** its place on the ocean */ spot: string | null }
  group: { id: string; name: string }
  rev: number
  says: string
  by: string | null
  at: string
  answer: 'yes' | 'not yet' | null
  words: string
  answeredBy: string | null
  answeredAt: string | null
  /** how many paintings of each kind the yes is good for */
  tries: number
  notes: Note[]
  /** nothing changed since he asked */
  still: boolean
  /** the one giant thing out of somebody's words it's about. then nobody looks at the whole island yet */
  thing?: string
  /** how far whoever has the idea is with his lighthouse, and null when he hasn't one yet. only for the ones who answer, and only where the ocean says that everybody builds it first */
  lighthouse?: Lighthouse | null
}

/** is it still what he asked with. the painter only gets the blocks and the words, so a yes for painting is a yes to exactly those, and one for an idea only to the idea */
export const STILL = `(case when r.thing is not null then true when r.what = 'idea' then v.files->'idea.json' is not distinct from m.files->'idea.json' when r.what = 'paint' then v.files->'plan.json' is not distinct from m.files->'plan.json' and v.files->'paint.txt' is not distinct from m.files->'paint.txt' and v.files->'drafts/people.txt' is not distinct from m.files->'drafts/people.txt' else v.files = m.files and v.spots = m.spots end)`
const REVIEW = `r.id, r.by_id, r.what, r.thing, r.map_id, r.version_id, r.says, r.at, r.answer, r.words, r.answered_at, r.tries, u.nick by, a.nick answered_by, v.rev, m.slug, m.title, m.spot, m.group_id, g.name group_name, ${STILL} still,
  case when r.what = 'idea' and u.id is not null and g.places->>'first' = 'lighthouse' then coalesce(u.lighthouse, '{}') end lighthouse,
  coalesce((select json_agg(json_build_object('id', n.id, 'x', n.x, 'y', n.y, 'on', n.place, 'says', n.says, 'by', w.nick, 'at', n.at, 'done', n.done) order by n.at) from notes n left join users w on w.id = n.by_id where n.review_id = r.id), '[]') notes`
const REVIEW_FROM = 'reviews r join versions v on v.id = r.version_id join maps m on m.id = r.map_id join groups g on g.id = m.group_id left join users u on u.id = r.by_id left join users a on a.id = r.answered_by'

const shown = (r: Row, answers = false): Review => ({
  id: r.id, what: r.what, map: { id: r.map_id, slug: r.slug, title: r.title, spot: r.spot }, group: { id: r.group_id, name: r.group_name }, rev: r.rev, says: r.says, by: r.by, at: new Date(r.at).toISOString(),
  answer: r.answer, words: r.words, answeredBy: r.answered_by, answeredAt: r.answered_at && new Date(r.answered_at).toISOString(), tries: r.tries,
  notes: r.notes.map((n: Note) => ({ ...n, at: new Date(n.at).toISOString() })), still: !!r.still, ...(r.thing && { thing: r.thing }),
  ...(answers && r.lighthouse && { lighthouse: lighthouse(r.lighthouse) }),
})

const answers = (m: Row, r: Row, me: string) => mayMap({ ...seat(m, me), asked: r.by_id === me }).includes('answer')

/** the newest ones of a map */
export const reviewsOf = async (t: Ask, m: Row, me: string): Promise<Review[]> => (await t.many(`select ${REVIEW} from ${REVIEW_FROM} where r.map_id = $1 order by r.at desc limit 20`, [m.id])).map((r) => shown(r, answers(m, r, me)))

/** one review with the files he asked with, and the map with how he stands to it */
async function open(t: Ask, me: string, which: string, lock = false) {
  const what = id(which, 'That')
  if (lock) await t.run('select 1 from reviews where id = $1 for update', [what])
  const r = await t.one(`select ${REVIEW}, v.files, v.spots from ${REVIEW_FROM} where r.id = $1`, [what])
  if (!r) throw missing()
  return { r, m: await find(t, me, r.map_id) }
}

export async function ask(site: Site, me: Me, which: string, b: Row): Promise<Review> {
  const what = b.what
  if (what !== 'idea' && what !== 'paint' && what !== 'game') throw broken("what has to be 'idea', 'paint' or 'game'.")
  const says = line(b.says, 1000, 'What you wrote'), thing = b.thing === undefined || what !== 'paint' ? null : line(b.thing, 300, 'What it is')
  if (thing === '') throw new No(422, 'words', 'Say what it is first.')
  const got = await site.db.tx(async (t) => {
    const m = await find(t, me.id, which, { lock: true })
    if (!m.group_id) throw new No(422, 'alone', "This is your own island, so you don't need a yes from anybody.")
    needMap(seat(m, me.id), 'ask')
    // one giant thing gets painted before there's an island to look at
    const wrong = thing ? [] : await notReady(site, m, what)
    if (wrong.length) throw new No(422, 'not ready', wrong[0], { problems: wrong })
    // nobody has to look at something that can't be painted, and what gets painted later is there from now on
    if (what === 'paint' && !thing) await guided(site, t, m)
    // a yes for the whole island is good for the giant thing too, so nobody has to answer both
    if (what === 'paint' && !thing) await t.run("delete from reviews where map_id = $1 and what = 'paint' and answer is null and thing is not null", [m.id])
    const version = await keep(t, m, 'asked')
    // whoever may answer himself says yes with the same click. that also works while the whole island still waits for somebody
    const own = !!thing && mayMap({ ...seat(m, me.id), asked: true }).includes('answer')
    const r = await t.one(`insert into reviews (map_id, what, version_id, says, by_id, thing${own ? ', answer, answered_by, answered_at' : ''}) values ($1, $2, $3, $4, $5, $6${own ? ", 'yes', $5, now()" : ''}) on conflict (map_id, what) where answer is null do nothing returning id`, [m.id, what, version, says, me.id, thing])
    if (!r) throw new No(409, 'asked', 'Somebody asked already, and there is no answer yet. Take that one back first if you changed something.')
    return r.id as string
  })
  return shown((await open(site.db, me.id, got)).r)
}

/** what's missing before anybody should have to look at it */
async function notReady(site: Site, m: Row, what: What): Promise<string[]> {
  const files = m.files as Sheet, at = (n: string) => site.files.get(`maps/${m.id}/${files[n][0]}`)
  if (what === 'idea') {
    if (!files['idea.json']) return ["There's no idea yet that somebody could read."]
    const raw = await at('idea.json')
    if (!raw) throw new Error('a file is missing in the storage')
    // how good it is decides a person
    const idea = Object(JSON.parse(raw.toString('utf8'))) as Row, empty = (v: unknown) => typeof v !== 'string' || !v.trim()
    return [empty(idea.about) && "It doesn't say yet what the island is about.", empty(idea.big) && "There's no giant thing yet.", empty(idea.game) && "It doesn't say yet what somebody does in the game."].filter((s) => s !== false)
  }
  if (what === 'paint') return files['plan.json'] ? [] : ["There's nothing built yet that somebody could look at."]
  if (!painted(files)) return ["There's no painting yet."]
  if (!files['map/map.json'] || !files['map/levels.png']) return ["Nothing says where Thor can walk yet. That's on the page Finish."]
  const [map, levels, scene] = await Promise.all([at('map/map.json'), at('map/levels.png'), at('map/scene.png')])
  if (!map || !levels || !scene) throw new Error('a file is missing in the storage')
  return problems(JSON.parse(map.toString('utf8')), levels, sizeOf(scene), m.spots)
}

/** his own map goes live when he says so. it has to be as finished as one in a group */
export async function goLive(site: Site, me: Me, which: string) {
  await site.db.tx(async (t) => {
    const m = await find(t, me.id, which, { lock: true })
    needMap(seat(m, me.id), 'go live')
    if (m.live !== null && !m.works) throw new No(409, 'live', "It's live already, and nothing changed since then.")
    const wrong = await notReady(site, m, 'game')
    if (wrong.length) throw new No(422, 'not ready', wrong[0], { problems: wrong })
    await publish(site, t, m, { files: m.files, spots: m.spots, version_id: await keep(t, m, 'live') })
  })
}

export async function look(site: Site, me: Me, which: string): Promise<{ review: Review; files: Record<string, FileInfo>; spots: Spot[] }> {
  const { r, m } = await open(site.db, me.id, which)
  return { review: shown(r, answers(m, r, me.id)), files: listed(site, `maps/${r.map_id}`, r.files), spots: r.spots }
}

export async function answer(site: Site, me: Me, which: string, b: Row): Promise<Review> {
  if (b.answer !== 'yes' && b.answer !== 'not yet') throw broken("answer has to be 'yes' or 'not yet'.")
  const words = line(b.words, 1000, 'What you wrote'), tries = b.tries === undefined ? 1 : b.tries
  if (!Number.isInteger(tries) || tries < 1 || tries > 5) throw new No(422, 'tries', 'One yes is good for 1 to 5 paintings of each kind.')
  await site.db.tx(async (t) => {
    const { r, m } = await open(t, me.id, which, true)
    needMap({ ...seat(m, me.id), asked: r.by_id === me.id }, 'answer')
    if (r.answer) throw new No(409, 'answered', `${r.answered_by ?? 'Somebody'} answered already.`, { answer: r.answer })
    await t.run('update reviews set answer = $2, words = $3, answered_by = $4, answered_at = now(), tries = $5 where id = $1', [r.id, b.answer, words, me.id, tries])
    // exactly what he asked with goes into the game, and not what he changed since
    if (r.what === 'game' && b.answer === 'yes') await publish(site, t, m, r)
  })
  return shown((await open(site.db, me.id, which)).r)
}

/** he sent it back by accident, so it waits for his answer again. a yes stays a yes, because things came out of it already */
export async function unsay(site: Site, me: Me, which: string): Promise<Review> {
  await site.db.tx(async (t) => {
    const { r, m } = await open(t, me.id, which, true)
    needMap({ ...seat(m, me.id), asked: r.by_id === me.id }, 'answer')
    if (r.answer === 'yes') throw new No(409, 'answered', `${r.answered_by ?? 'Somebody'} said yes already.`, { answer: r.answer })
    if (!r.answer) return
    if (await t.one('select 1 from reviews where map_id = $1 and what = $2 and at > (select at from reviews where id = $3)', [m.id, r.what, r.id])) throw new No(409, 'asked', 'Somebody asked again already, so answer that one.')
    await t.run("update reviews set answer = null, words = '', answered_by = null, answered_at = null where id = $1", [r.id])
  })
  return shown((await open(site.db, me.id, which)).r)
}

export async function takeBack(site: Site, me: Me, which: string) {
  await site.db.tx(async (t) => {
    const { r, m } = await open(t, me.id, which, true)
    needMap(seat(m, me.id), 'ask')
    if (r.answer) throw new No(409, 'answered', `${r.answered_by ?? 'Somebody'} answered already.`, { answer: r.answer })
    await t.run('delete from reviews where id = $1', [r.id])
  })
}

// ---- notes on the map ----

export async function note(site: Site, me: Me, which: string, b: Row): Promise<Note> {
  const says = line(b.says, 1000, 'The note', true), on = ['blocks', 'painting', 'game'].includes(b.on) ? b.on : 'blocks'
  if (![b.x, b.y].every((n) => typeof n === 'number' && Math.abs(n) < 20_000)) throw broken('A note needs the x and y of its spot.')
  return site.db.tx(async (t) => {
    const { r, m } = await open(t, me.id, which)
    needMap(seat(m, me.id), 'answer')
    if (r.notes.length >= 100) throw new No(409, 'full', "That's a hundred notes already, so talk to each other instead.")
    const n = await t.one('insert into notes (review_id, x, y, place, says, by_id) values ($1, $2, $3, $4, $5, $6) returning id, at', [r.id, b.x, b.y, on, says, me.id])
    return { id: n!.id, x: b.x, y: b.y, on, says, by: me.nick, at: new Date(n!.at).toISOString(), done: false }
  })
}

/** who wrote it changes or deletes it. the people who build the map say when it's done */
export async function changeNote(site: Site, me: Me, which: string, b: Row | null) {
  await site.db.tx(async (t) => {
    const n = await t.one('select n.id, n.by_id, r.map_id from notes n join reviews r on r.id = n.review_id where n.id = $1 for update of n', [id(which, 'That note')])
    if (!n) throw missing('That note')
    const s = seat(await find(t, me.id, n.map_id), me.id)
    if (b === null || b.says !== undefined) {
      if (n.by_id !== me.id && s.role !== 'owner') throw new No(403, 'not yours', 'Only the one who wrote it can change it.')
      if (b === null) return void await t.run('delete from notes where id = $1', [n.id])
      await t.run('update notes set says = $2 where id = $1', [n.id, line(b.says, 1000, 'The note', true)])
    }
    if (b.done !== undefined) {
      if (n.by_id !== me.id) needMap(s, 'build')
      await t.run('update notes set done = $2 where id = $1', [n.id, !!b.done])
    }
  })
}

// ---- everything that waits for him ----

export type Waiting = { kind: 'join'; group: { id: string; name: string }; person: Person; at: string } | ({ kind: 'review' } & Review)

/** the reviews this person may answer: all of a group he owns, and as a helper the ones he doesn't build himself */
export const MINE = `m.gone_at is null and r.answer is null and (g.owner_id = $1 or (exists(select 1 from members x where x.group_id = g.id and x.user_id = $1 and x.role = 'helper') and m.made_by is distinct from $1 and r.by_id is distinct from $1 and not exists(select 1 from builders b where b.map_id = m.id and b.user_id = $1)))`

export async function waiting(site: Site, me: Me): Promise<Waiting[]> {
  const reviews = await site.db.many(`select ${REVIEW} from ${REVIEW_FROM} where ${MINE} order by r.at limit 200`, [me.id])
  const joins = await site.db.many(`select g.id, g.name, u.id user_id, u.nick, x.at from groups g join members x on x.group_id = g.id and x.role = 'asked' join users u on u.id = x.user_id where g.owner_id = $1 order by x.at limit 200`, [me.id])
  const all: Waiting[] = [
    ...joins.map((j) => ({ kind: 'join' as const, group: { id: j.id, name: j.name }, person: { id: j.user_id, nick: j.nick }, at: new Date(j.at).toISOString() })),
    ...reviews.map((r) => ({ kind: 'review' as const, ...shown(r, true) })),
  ]
  return all.sort((a, b) => (a.at < b.at ? -1 : 1))
}

export const HOW_MANY = `(select count(*)::int from reviews r join maps m on m.id = r.map_id join groups g on g.id = m.group_id where ${MINE}) + (select count(*)::int from members x join groups g on g.id = x.group_id where g.owner_id = $1 and x.role = 'asked')`
