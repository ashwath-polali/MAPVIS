import { randomUUID } from 'node:crypto'
import { setTimeout as pause } from 'node:timers/promises'
import { Cant, closeOrder, editOrder, FROM, KINDS, orders, OURS, ROUND, sheet, sizesOf, some, STYLE_PRICE, styleOrder, WAYS, type Ask, type Kind, type Order } from '../src/paint/orders.ts'
import { doubled, little, SCENES } from '../src/paint/big.ts'
import { artOf, still, Stuck, type Move } from '../src/paint/moves.ts'
import { read as readPlan } from '../src/blocks/file.ts'
import { areas, joined } from '../src/paint/closeup.ts'
import { standing, type On } from '../src/paint/richly.ts'
import { drawing } from '../src/paint/where.ts'
import { around, cutOf, into, type Box } from '../src/paint/piece.ts'
import { body, cant, names, read, type Part } from '../src/paint/words.ts'
import { inYear, later, whose } from '../src/paint/years.ts'
import { asHost, named, PEOPLE, peopleIn, PERSON } from '../src/paint/people.ts'
import { seat } from './cards.ts'
import type { Ask as Db, Row } from './db.ts'
import { alike, guided } from './guide.ts'
import { find, groupFor } from './maps.ts'
import { needMap } from './may.ts'
import { left, MONTH, PAID } from './money.ts'
import { address, type Sheet } from './names.ts'
import { broken, id, line, missing, No } from './no.ts'
import type { Came } from './painter.ts'
import { onto, pixels, png, roughly } from './png.ts'
import { MINE } from './reviews.ts'
import type { Me, Site } from './site.ts'
import { sha256 } from './vault.ts'

export interface Picture { n: number; part: string; url: string; w: number; h: number; /** it fills everything from edge to edge, so nothing gets cut out of it */ whole?: true }
export interface Job {
  id: string; map: string | null; what: Kind; wish: string; by: string | null; review: string | null; cost: number; state: 'painting' | 'done' | 'refused' | 'lost'; say: string; at: string
  /** how many of its requests are back, and how many there are */
  there: [number, number]
  /** every picture that came. part says which one it is: 'south', 'south/3', 'soup_pot', '2'. n is for { paint: job, n } in save */
  pictures: Picture[]
  /** the files it was painted from, so a page can see if the drawing changed since then */
  from: Record<string, { sha: string; url: string }>
  /** the things that are on it, when it isn't all of them */
  only?: string[]
  /** the school year it's for, when it's the place or the things of a later one. in the table that's a part of what, like game-2, so every year has its own tries */
  year?: number
  /** only one thing on another painting is new, and this is where. from['of.png'] is the painting before that */
  piece?: { of: string; box: Box; /** all of it was painted again from close up, square by square, or only one of the squares, or that one went back to how it was. box is the square it's at */ how?: How }
  /** the squares this island was painted in from close up. everything that comes after it on the same painting keeps them, and root is the one it all began with */
  squares?: Box[]; root?: string
  /** somebody next to the host, by the name of his files. without it a person is the host */
  who?: string
  /** which time the same words got painted, for a giant thing out of somebody's words */
  round?: number
  /** what one thing does. the first picture is the one it starts from, and feet is where it stands on it */
  move?: Pick<Move, 'key' | 'how' | 'jump'> & { feet: [number, number] }
}

export type How = 'closer' | 'part' | 'back'
/** one request of a painting, the way it stands in the table. since is when it went out, or when it can be tried again */
interface Bit { how?: How; squares?: Box[]; root?: string; /** when it was tried for the first time */ tried?: number; part: string; price: number; state: 'held' | 'sending' | 'painting' | 'done' | 'refused' | 'lost'; job?: string; person?: string; since?: number; say?: string; box?: Box; of?: string; only?: string[]; move?: Pick<Move, 'how' | 'jump'> & { feet: [number, number] }; /** which round of the same words it is */ round?: number; whole?: true; /** it comes back half as big */ to?: [number, number]; who?: string }
/** [sha256, bytes, width, height, which one it is, if it fills everything]. a file it was painted from has no size and a > in front of its name */
type File = [string, number, number, number, string, 1?]

const MINUTE = 60_000
/** how long one question about a painting waits for the answer. a host stops everything that takes much longer */
const WAITS = 25_000
/** PixelLab takes eight at once, and other people paint too */
const AT_ONCE = 4
/** after this long nobody waits for the answer to a request any more, and after this long nothing comes back that was on its way */
const SENDING = 6 * MINUTE, PAINTING = 30 * MINUTE
/** a painter that's busy gets asked again after this */
const LATER = 8_000
/** one thing on a painting can be changed this often before somebody has to say yes again, and things can learn this many moves. each time costs 1 or 2 */
export const SMALL = 10
/** on an island it's more, because somebody goes over all of its parts one after the other. going over all of it once counts as one */
export const CLOSE = 20
/** the same words can be tried this often */
const MOST_ROUNDS = 50
const WHOLE = "not (parts->0 ? 'box')"
/** the words a kind is painted from */
export const USES: Record<Kind, Part[]> = { island: ['ISLAND'], giant: [], game: ['GAME'], things: ['THINGS'], moves: ['MOVES'], host: ['HOST'], breathing: ['HOST'], busy: ['HOST'], face: ['HOST'], cover: ['COVER'], trophy: ['TROPHY'] }
/** and the drawing that gets the yes together with them */
const DRAWN: Partial<Record<Kind, string>> = { island: 'plan.json', game: 'drafts/stage-guide.png' }

const GRAY = png({ w: 64, h: 64, rgba: new Uint8Array(64 * 64 * 4).fill(150) })
/** the pictures of the game a kind needs, out of the storage. on a laptop where nothing gets painted for real a gray one does it */
async function ours(site: Site, kind: keyof typeof OURS): Promise<Ask['ours']> {
  const got = new Map(await Promise.all(OURS[kind].map(async (n) => [n, await site.files.get(`style/${n}.png`) ?? (site.painter.real ? null : GRAY)] as const)))
  const gone = [...got].filter(([, b]) => !b).map(([n]) => `${n}.png`)
  if (gone.length) throw new No(503, 'style', "The pictures that show the painter how the game looks aren't on the server yet.", { gone })
  return (name) => got.get(name)!
}

const open = (p: Bit) => p.state === 'held' || p.state === 'sending' || p.state === 'painting'
/** the picture the group's people look like gets made once, for a quarter of one, and nobody has to pay that. so the box and the account say the same */
const paid = (parts: Bit[]) => parts.reduce((n, p) => n + (p.state === 'refused' || p.part === 'style' ? 0 : p.price), 0)
const done = (parts: Bit[]) => parts.filter((b) => b.state === 'done' && b.part !== 'style').length

function shown(site: Site, p: Row): Job {
  const parts = p.parts as Bit[], files = p.files as File[], now = parts.find((b) => b.state !== 'done' && b.state !== 'refused' && b.state !== 'lost') ?? parts[0], url = (name: string, sha: string) => address(site, `maps/${p.map_id}`, name, sha), { name, year } = whose(p.what)
  return {
    id: p.id, map: p.map_id, what: name as Kind, ...(year && { year }), wish: p.wish, by: p.by ?? null, review: p.review_id, cost: Number(p.cost), state: p.state, say: p.says, at: new Date(p.at).toISOString(),
    there: [done(parts), parts.filter((b) => b.part !== 'style').length],
    pictures: files.flatMap(([sha, , w, h, part, whole], n) => (w ? [{ n, part, url: url('painting.png', sha), w, h, ...(whole && { whole: true as const }) }] : [])),
    from: Object.fromEntries(files.filter((f) => !f[2]).map(([sha, , , , part]) => [part.slice(1), { sha, url: url(part.slice(1), sha) }])),
    ...(parts[0].only && { only: parts[0].only }), ...(parts[0].who && { who: parts[0].who }), ...(parts[0].box && { piece: { of: parts[0].of!, box: now.box ?? parts[0].box, ...(parts[0].how && { how: parts[0].how }) } }), ...(parts[0].squares && { squares: parts[0].squares, root: parts[0].root ?? p.id }), ...(parts[0].move && { move: { key: parts[0].part, ...parts[0].move } }), ...(parts[0].round && { round: parts[0].round }),
  }
}

/** the paintings of a map, the newest one last, so somebody who comes back finds one that's on its way. one that brought nothing is only there as long as nobody tried
    it again, because whoever wasn't looking when the painter said no still has to read why */
export const jobsOf = async (site: Site, t: Db, map: string): Promise<Job[]> =>
  (await t.many("select p.*, u.nick by from paintings p left join users u on u.id = p.user_id where p.map_id = $1 and (p.state <> 'refused' or not exists (select 1 from paintings q where q.map_id = p.map_id and q.what = p.what and q.parts->0->>'part' = p.parts->0->>'part' and q.parts->0->>'who' is not distinct from p.parts->0->>'who' and q.at > p.at)) order by p.at desc limit 80", [map])).reverse().map((p) => shown(site, p))

/** what the page Painting of a group shows next to what's left: what waits for a yes, and what got painted last */
export interface Painting {
  /** the painter only pretends, so nothing costs anything */
  pretend: boolean
  waits: { id: string; map: { slug: string; title: string }; by: string | null; says: string; at: string; /** what the painting of the whole map costs */ price: number; /** he may say yes to it */ may: boolean }[]
  lately: { id: string; /** null when the map is gone */ map: { slug: string; title: string } | null; what: Kind; year?: number; by: string | null; cost: number; state: Job['state']; at: string }[]
}

export async function painting(site: Site, me: Me, which: string): Promise<Painting> {
  const g = await groupFor(site.db, me.id, which, 'see', false)
  const waits = await site.db.many(`select r.id, r.says, r.thing, r.at, u.nick by, m.slug, m.title, (${MINE}) may from reviews r join maps m on m.id = r.map_id join groups g on g.id = m.group_id left join users u on u.id = r.by_id where g.id = $2 and r.what = 'paint' and r.answer is null and m.gone_at is null order by r.at limit 100`, [me.id, g.id])
  // what never got painted cost nothing, so it isn't in here
  const lately = await site.db.many("select p.id, p.what, p.cost, p.state, p.at, u.nick by, m.slug, m.title from paintings p left join users u on u.id = p.user_id left join maps m on m.id = p.map_id and m.gone_at is null where p.group_id = $1 and p.state <> 'refused' and p.cost > 0 order by p.at desc limit 40", [g.id])
  return {
    pretend: !site.painter.real,
    waits: waits.map((r) => ({ id: r.id, map: { slug: r.slug, title: r.title }, by: r.by, says: r.says, at: new Date(r.at).toISOString(), price: ROUND[r.thing ? 'giant' : 'island'], may: !!r.may })),
    lately: lately.map((p) => ({ id: p.id, map: p.slug ? { slug: p.slug, title: p.title } : null, what: whose(p.what).name as Kind, year: whose(p.what).year, by: p.by, cost: Number(p.cost), state: p.state, at: new Date(p.at).toISOString() })),
  }
}

/** what's in some files of a map, by their names */
async function bytes(site: Site, map: string, files: Record<string, string>): Promise<Record<string, Buffer>> {
  return Object.fromEntries(await Promise.all(Object.entries(files).map(async ([name, sha]) => {
    const b = await site.files.get(`maps/${map}/${sha}`)
    if (!b) throw new Error('a file is missing in the storage')
    return [name, b]
  })))
}

/** what the painter reads. for somebody next to the host his words stand where the ones of the host are */
const wordsOf = (files: Record<string, Buffer | undefined>, who?: string): string => { const said = files['paint.txt']?.toString('utf8') ?? ''; return who ? asHost(said, files[PEOPLE]?.toString('utf8'), who) : said }

/** the requests for one kind, out of nothing but the files of the map. what is one of them, or the one of a later year like game-2 */
async function made(site: Site, what: string, files: Record<string, Buffer>, wish: string, round: number, person: string, only?: string[], who?: string): Promise<Order[]> {
  const { name, year } = whose(what), kind = name as Kind, words = read(wordsOf(files, who), [], [], year), plan = files['plan.json'] && Object(JSON.parse(files['plan.json'].toString('utf8')))
  return orders(kind, { words, plan, wish, only, round, file: (n) => files[inYear(n, year)] ?? files[n] ?? null, ours: await ours(site, kind === 'island' && plan && (plan as { exact?: boolean }).exact ? 'exact' : kind), person, onto, rough: roughly })
}

/** the requests for the giant thing somebody typed. the only thing it needs from the map is what light it's in */
function giant(files: Record<string, Buffer>, typed: string, round: number): Order[] {
  const plan = files['plan.json'] && Object(JSON.parse(files['plan.json'].toString('utf8')))
  return orders('giant', { words: read(''), plan, giant: typed, round, file: () => null, ours: () => new Uint8Array(), onto, rough: roughly })
}

/** the picture of whoever does a move. there's no - in the name of a move, so everything in front of the last one is the name of the thing */
const pictureOf = (key: string) => `art/${key.slice(0, key.lastIndexOf('-'))}.png`

/** the request for one move of a thing: its line in MOVES, and its picture with room around it */
async function moving(files: Record<string, Buffer>, key: string, wish: string, round: number): Promise<{ order: Order; more: Bit['move'] }> {
  const at = pictureOf(key), words = read(files['paint.txt'].toString('utf8'), [], [at.slice(4, -4)]), m = words.moves.find((x) => x.key === key)
  if (!m) throw new Cant('Nobody wrote down yet what it does.')
  if (!files[at]) throw new Cant(`Paint the ${m.who.replaceAll('_', ' ')} first.`)
  const p = pixels(files[at]), start = still({ width: p.w, height: p.h, data: new Uint8ClampedArray(p.rgba) }, m)
  const png_ = png({ w: start.pix.width, h: start.pix.height, rgba: new Uint8Array(start.pix.data) })
  return { order: orders('moves', { words, move: m, still: png_, wish, round, file: () => null, ours: () => png_, onto, rough: roughly })[0], more: { how: m.how, jump: m.jump, feet: start.feet } }
}

/** the request for one thing on a painting: a square with that thing, and what should be different about it */
function small(painting: Buffer, box: Box, wish: string): Order {
  const all = pixels(painting), at = around(box, all.w, all.h)
  if (!at) throw new No(422, 'big', "That's too big for a small change.")
  return editOrder(png(cutOf(all, at)), wish, false)
}

/** where the thing is, or a sentence for whoever sent something else */
function boxOf(v: unknown): Box {
  if (!Array.isArray(v) || v.length !== 4 || !v.every((n) => Number.isInteger(n) && n >= 0 && n <= 4096) || !v[2] || !v[3]) throw broken('box has to be left, top, width and height.')
  return v as Box
}

/** a small change stands on the yes of the painting it changes, and a move on the last one this map got, whatever that was for */
async function yesOf(t: Db, m: Row, what: string, first: Row | null, going?: string): Promise<string> {
  const most = first && what === 'island' ? CLOSE : SMALL
  // a yes for one giant thing is only good for more of them
  const review = first ? first.review_id : (await t.one("select id from reviews where map_id = $1 and what = 'paint' and answer = 'yes' and (thing is null or $2) order by at desc limit 1", [m.id, what === 'giant']))?.id
  if (!review) throw new No(403, 'yes', 'Somebody has to say yes first.')
  const n = (await t.one(`select count(*)::int n from paintings where review_id = $1 and what = $2 and id is distinct from $3 and cost > 0 and ${PAID} and ${first ? `not ${WHOLE}` : 'true'}`, [review, what, going ?? null]))!.n
  if (n >= most) throw new No(403, 'yes', first ? `That yes was good for ${most} small changes. Ask again for a new painting.` : `That yes was good for ${SMALL} ${what === 'giant' ? 'things from words' : 'moves'}. Ask again for more.`)
  return review
}

/** the yes this painting stands on. it's good for its tries of each kind in each year, as long as the words and the drawing of that kind are the ones that got it */
async function yes(site: Site, t: Db, m: Row, kind: Kind, words: string, year?: number, going?: string, who = ''): Promise<string> {
  const r = await t.one(`select r.id, r.answer, r.tries, v.files from reviews r join versions v on v.id = r.version_id where r.map_id = $1 and r.what = 'paint' and r.thing is null order by r.at desc limit 1`, [m.id])
  if (r?.answer !== 'yes') throw new No(403, 'yes', r && !r.answer ? "There's no answer yet." : 'Somebody has to say yes first.')
  const then = r.files as Sheet, now = m.files as Sheet, drawn = DRAWN[kind] && inYear(DRAWN[kind]!, year), old = await bytes(site, m.id, Object.fromEntries(['paint.txt', ...(who ? [PEOPLE] : [])].filter((n) => then[n]).map((n) => [n, then[n][0]])))
  const said = (text: string, part: Part) => body(text, part, year).replace(/\s+/g, ' ').trim()
  let same = USES[kind].every((part) => said(wordsOf(old, who), part) === said(words, part))
  if (drawn && then[drawn]?.[0] !== now[drawn]?.[0]) {
    // the same picture out of another browser is another file, and Finish writes things into the file of the drawing that no painter sees
    const two = then[drawn] && now[drawn] ? await bytes(site, m.id, { a: then[drawn][0], b: now[drawn][0] }) : null
    same &&= !!two && (drawn.endsWith('.png') ? alike(pixels(two.a), pixels(two.b)) : drawing(two.a.toString('utf8')) === drawing(two.b.toString('utf8')))
  }
  if (!same) throw new No(409, 'changed', 'This changed after the yes, so ask again.')
  const n = (await t.one(`select count(*)::int n from paintings where review_id = $1 and what = $2 and id is distinct from $3 and coalesce(parts->0->>'who', '') = $4 and ${PAID} and ${WHOLE}`, [r.id, inYear(kind, year), going ?? null, who]))!.n
  if (n >= r.tries) throw new No(403, 'yes', `That yes was good for ${r.tries === 1 ? 'one painting' : `${r.tries} paintings`}. Ask again for another one.`)
  return r.id
}

/** starts a painting. everything it's painted from comes out of the map, so nobody can send something else than what got the yes.
    with of and box it's one thing on a painting that's there already, and the words of the island don't matter for that. for moves it's one of them, by its key.
    a giant thing is the one that isn't in the map yet, so its words come along */
export async function paint(site: Site, me: Me, which: string, b: Row): Promise<Job> {
  const kind = b.what as Kind
  if (!KINDS.includes(kind)) throw broken(`what has to be one of ${KINDS.join(', ')}.`)
  if (b.how !== undefined) return closer(site, me, which, b)
  const year = later(b.year), what = inYear(kind, year)
  if (b.year !== undefined && b.year !== 1 && (!year || (kind !== 'game' && kind !== 'things'))) throw broken('year has to be 1 to 4, and only the place and the things of a game have one.')
  const wish = line(b.wish, 300, 'What should be different'), box = b.of === undefined ? null : boxOf(b.box)
  if (box && kind !== 'island' && kind !== 'game') throw broken('Only an island and the place of the game have things on them.')
  if (box && !wish) throw new No(422, 'words', 'Say what should be different.')
  const key = kind === 'moves' ? line(b.move, 120, 'The move') : ''
  if (kind === 'moves' && !key) throw broken('move has to say which one, like soup_pot-boil.')
  const who = b.who === undefined ? '' : line(b.who, 60, 'The person')
  if (who && !PERSON.includes(kind)) throw broken('Only a person can be somebody else.')
  if (kind === 'giant' && !wish) throw new No(422, 'words', 'Say what it is first.')
  const round = kind === 'giant' && Number.isInteger(b.round) && b.round > 0 && b.round <= MOST_ROUNDS ? b.round as number : 1
  if (b.only !== undefined && !(Array.isArray(b.only) && b.only.every((n) => typeof n === 'string'))) throw broken('only has to be a list of names.')
  // the money is put aside before anything gets sent, and two at once can't both get the last of it
  const started = await site.db.tx(async (t) => {
    const m = await find(t, me.id, which, { lock: true })
    needMap(seat(m, me.id), 'paint')
    if (kind === 'island' && !box && m.files['plan.json']) await guided(site, t, m)
    const now = m.files as Sheet
    if (await t.one("select 1 from paintings where map_id = $1 and what = $2 and state = 'painting' and ($3 = '' or parts->0->>'part' = $3) and coalesce(parts->0->>'who', '') = $4 and ($2 <> 'giant' or wish = $5)", [m.id, what, key, who, wish])) throw new No(409, 'painting', 'This one is getting painted already.')
    const g = m.group_id && await t.one('select id, most, paint_key, paint_style from groups where id = $1 for update', [m.group_id])
    const purse = g || await t.one('select paint_key, paint_style from users where id = $1', [me.id])
    if (site.painter.real && !purse.paint_key) throw new No(422, 'key', g ? 'This group has no key for PixelLab yet. The owner can put one in.' : 'Painting needs your own key from PixelLab. Put it in on your page first.')

    const first = box && await t.one("select id, review_id, files from paintings where id = $1 and map_id = $2 and what = $3 and state = 'done'", [id(b.of, 'That painting'), m.id, what])
    if (box && !first) throw missing('That painting')
    // the painting it's about, and what that one was painted from
    const under = first ? (first.files as File[]).filter((f) => !f[2] && f[4] !== '>of.png') : [], picture = first && (first.files as File[]).find((f) => f[2])!
    // his pictures lie next to the ones of the host, and from here on they have the same names
    const real = (n: string) => (who ? named(n, who) : n)
    const files: Record<string, Buffer> = first ? await bytes(site, m.id, { 'of.png': picture![0] }) : await bytes(site, m.id, Object.fromEntries([...(kind === 'giant' ? ['plan.json'] : ['paint.txt', ...(who ? [PEOPLE] : []), 'island.json']), ...(kind === 'island' ? ['plan.json', 'guide.json'] : []), ...(kind === 'game' ? [inYear('tool/stage.json', year)] : kind === 'things' ? SCENES : []), ...(key ? [pictureOf(key)] : []), ...FROM[kind].map((n) => inYear(n, year))].filter((n) => now[real(n)]).map((n) => [n, now[real(n)][0]])))
    if (who && !peopleIn(files[PEOPLE]?.toString('utf8')).some((x) => x.id === who)) throw missing('That person')
    const words = wordsOf(files, who), known = names(Object(files['island.json'] ? JSON.parse(files['island.json'].toString('utf8')) : {})), { faults, moves, things } = read(words, known, artOf(now), year), only = kind === 'things' && b.only ? things.map((x) => x.name).filter((n) => b.only.includes(n)) : []
    delete files['island.json']
    // a line that isn't right yet only holds up its own move
    const move = moves.find((x) => x.key === key), wrong = first ? null : move ? cant('MOVES', move.does, known) : [...USES[kind], ...(kind === 'busy' ? ['WAITING' as const] : [])].map((p) => faults[p]?.[0]).find((f) => f)
    if (wrong) throw new No(422, 'words', wrong.say || 'Nobody wrote down yet what it should look like.')
    let all: Order[], more_: Partial<Bit> = first ? { box: box!, of: first.id } : only.length && only.length < things.length ? { only } : who ? { who } : {}
    // the seed and the person aren't part of what's the same
    try {
      if (kind === 'giant') { all = giant(files, wish, round); more_ = { round } }
      else if (key) { const it = await moving(files, key, wish, 1); all = [it.order]; more_ = { move: it.more } }
      else all = box ? [small(files['of.png'], box, wish)] : await made(site, what, files, wish, 1, '', more_.only, who)
    } catch (e) { throw e instanceof Cant || e instanceof Stuck ? new No(422, 'words', e.message) : e }
    const same = sha256(JSON.stringify(all))

    // the same request never goes out twice. when only some of it came back, the rest of it goes out now
    const twin = await t.one(`select id, parts, (case when ${MONTH} then cost else 0 end)::float8 counted from paintings where map_id = $1 and what = $2 and same = $3 and coalesce(parts->0->>'who', '') = $4 and ${PAID} order by at desc limit 1`, [m.id, what, same, who])
    const parts: Bit[] = twin?.parts ?? all.map((o) => ({ part: o.part, price: o.price, state: 'held', ...more_, ...(o.whole && { whole: true }), ...(o.to && { to: o.to }) }))
    if (parts.some((p) => p.state === 'lost')) throw new No(409, 'lost', 'PixelLab never answered the last one. Look it up first, that costs nothing.')
    if (parts.every((p) => p.state === 'done')) throw new No(409, 'same', first ? 'That was painted like this already. Say it in other words.' : "That's painted already. Say what should be different.")
    if (kind === 'host' && !twin && !purse.paint_style) {
      await ours(site, 'style')
      parts.unshift({ part: 'style', price: STYLE_PRICE, state: 'held', ...more_ })
    }
    for (const p of parts) if (p.state === 'refused') Object.assign(p, { state: 'held', job: undefined, person: undefined, since: undefined, say: undefined })
    const review = !g ? null : first || key || kind === 'giant' ? await yesOf(t, m, what, first, twin?.id) : await yes(site, t, m, kind, words, year, twin?.id, who), cost = paid(parts), more = cost - (twin?.counted ?? 0), rest = g ? await left(t, g.id, g.most) : more
    if (rest < more) throw new No(402, 'money', `That costs ${more}, and the group doesn't have that much left this month.`, { cost: more, left: rest })

    if (twin) return (await t.one("update paintings set parts = $2::jsonb, cost = $3, state = 'painting', says = '', at = now() where id = $1 returning id", [twin.id, JSON.stringify(parts), cost]))!.id as string
    const from = first ? [...under, [picture![0], picture![1], 0, 0, '>of.png'] as File] : Object.entries(files).map(([n, x]): File => [now[real(n)][0], x.length, 0, 0, `>${n}`])
    return (await t.one("insert into paintings (group_id, user_id, map_id, review_id, what, cost, state, wish, same, parts, files) values ($1, $2, $3, $4, $5, $6, 'painting', $7, $8, $9::jsonb, $10::jsonb) returning id",
      [m.group_id, me.id, m.id, review, what, cost, wish, same, JSON.stringify(parts), JSON.stringify(from)]))!.id as string
  })
  return shown(site, await forward(site, (await rowOf(site, started))!, 1))
}

/** a painting with the key it's paid with. in a group that's the one of the group, and never the one of a person */
const rowOf = (site: Site, which: string) => site.db.one(`select p.*, u.nick by, case when p.group_id is null then u.paint_key else g.paint_key end sealed, case when p.group_id is null then u.paint_style else g.paint_style end style
  from paintings p left join groups g on g.id = p.group_id left join users u on u.id = p.user_id where p.id = $1`, [which])
const keyOf = (site: Site, p: Row) => (p.sealed ? site.vault.open(p.sealed, p.group_id ? `group ${p.group_id}` : `user ${p.user_id}`) : '')

/** changes some parts of a painting while nobody else can, and adds it all up again */
async function change(site: Site, p: Row, work: (parts: Bit[], files: File[], t: Db, map: string | null) => Promise<void> | void): Promise<Row> {
  return site.db.tx(async (t) => {
    // the map is held on to, or the clean up could take the pictures away before they're written down
    if (p.map_id) await t.run('select 1 from maps where id = $1 for update', [p.map_id])
    const now = await t.one('select * from paintings where id = $1 for update', [p.id])
    if (now?.state !== 'painting') return { ...p, ...now }
    const parts = now.parts as Bit[], files = now.files as File[]
    await work(parts, files, t, now.map_id)
    // without our person nobody can be painted like him
    const style = parts.find((b) => b.part === 'style')
    if (style?.state === 'refused' || style?.state === 'lost') for (const b of parts) if (b.state === 'held') Object.assign(b, { state: 'refused', say: style.say })
    const over = !parts.some(open), wrong = parts.find((b) => b.state === 'lost') ?? parts.find((b) => b.state === 'refused'), round = parts[0].how === 'closer' && done(parts) > 0, out = parts.length - done(parts)
    // an island that got most of its squares is a good painting, and the others stay the way they were
    const state = !over ? 'painting' : round ? 'done' : wrong?.state === 'lost' ? 'lost' : done(parts) ? 'done' : 'refused', say = over ? (round ? (out ? `${out === 1 ? 'One part' : `${out} parts`} didn't come back, so ${out === 1 ? 'it' : 'they'} stayed like before.` : '') : wrong?.say) : parts.find((b) => b.state === 'held' && b.say)?.say
    return { ...p, ...await t.one('update paintings set parts = $2::jsonb, files = $3::jsonb, state = $4, cost = $5, says = $6 where id = $1 returning *', [p.id, JSON.stringify(parts), JSON.stringify(files), state, paid(parts), say ?? '']) }
  })
}

/** what came back for one part goes into the storage and the table. only the first one who sees it does that */
const took = (site: Site, p: Row, part: string, came: Came) => change(site, p, async (parts, files, t, map) => {
  const b = parts.find((x) => x.part === part)
  if (!b || !open(b)) return
  if (came.state === 'painting') return void Object.assign(b, { state: 'painting', job: came.job, person: came.person, say: undefined })
  if (came.state === 'busy') return void Object.assign(b, Date.now() - (b.how ? (b.tried ??= Date.now()) : +new Date(p.at)) < PAINTING ? { state: 'held', since: Date.now() + LATER, say: came.say } : { state: 'refused', say: 'PixelLab was too busy, so this one never went out.' })
  Object.assign(b, { state: came.state, say: came.state === 'done' ? undefined : came.say })
  if (came.state !== 'done') return
  if (part === 'style') return void await t.run(`update ${p.group_id ? 'groups' : 'users'} set paint_style = $2 where id = $1 and paint_key is not distinct from $3`, [p.group_id ?? p.user_id, b.person, p.sealed])
  if (!map) return
  if (b.how) {
    // the square goes into the painting that has all the ones before it already, and that's the only picture there is of it
    const last = files.findLast((f) => f[2]), was = pixels((await bytes(site, map, { x: (last ?? files.find((f) => f[4] === '>of.png')!)[0] })).x), all = parts[0].squares ?? [b.box!]
    const others = all.filter((x) => x.join() !== b.box!.join()), ready_ = (x: Box) => b.how === 'part' || parts.some((o) => o.state === 'done' && o !== b && o.box!.join() === x.join())
    const now = joined(was, sized(pixels(came.pictures[0]), b.box!), b.box!, { done: others.filter(ready_), later: others.filter((x) => !ready_(x)), asked: !!p.wish }), x = png(now), sha = sha256(x)
    await site.files.put(`maps/${map}/${sha}`, x)
    if (last) files.splice(files.indexOf(last), 1)
    return void files.push([sha, x.length, now.w, now.h, '1'])
  }
  if (b.box) {
    // only what's new about the thing comes into the painting, so the rest of it stays the one somebody liked
    const was = pixels((await bytes(site, map, { x: files.find((f) => f[4] === '>of.png')![0] })).x), now = into(was, pixels(came.pictures[0]), around(b.box, was.w, was.h)!, b.box), x = png(now), sha = sha256(x)
    await site.files.put(`maps/${map}/${sha}`, x)
    return void files.push([sha, x.length, now.w, now.h, part])
  }
  // a big thing has a request of its own with its name in front, and the sheet has all the others
  const { name, year } = whose(p.what), kind = name as Kind, alone = kind === 'things' && part.includes('/') ? part.slice(0, part.lastIndexOf('/')) : '', from = kind === 'things' && !alone ? await bytes(site, map, Object.fromEntries(files.filter((f) => !f[2]).map((f) => [f[4].slice(1), f[0]]))) : {}
  const things = kind === 'things' && !alone ? sheet(little(some(read(from['paint.txt'].toString('utf8'), [], [], year).things, b.only), sizesOf((n) => from[n] ?? null))) : []
  const called = (i: number) => (kind === 'host' ? WAYS[i] : kind === 'things' ? alone || things[i] : kind === 'breathing' || kind === 'moves' ? `${part}/${i}` : kind === 'cover' || kind === 'face' || kind === 'giant' ? part : String(i))
  const all = came.pictures.map((x) => (b.to ? png(doubled(pixels(x), b.to)) : x)).map((x) => [sha256(x), x] as const)
  await Promise.all([...new Map(all)].map(([sha, x]) => site.files.put(`maps/${map}/${sha}`, x)))
  files.push(...all.map(([sha, x], i): File => { const { w, h } = pixels(x); return [sha, x.length, w, h, called(i), ...(b.whole ? [1 as const] : [])] as File }))
})

/** the next part that can go out, or nothing when enough are on their way */
function ready(parts: Bit[]): Bit | undefined {
  const style = parts.find((b) => b.part === 'style'), out = parts.filter((b) => b.state === 'painting' || b.state === 'sending').length
  // every square is cut out of the painting with the one before it already in there
  if (parts[0].how) { const next = parts.find((b) => b.state === 'held'); return out || !next || (next.since ?? 0) > Date.now() ? undefined : next }
  return out < AT_ONCE ? parts.find((b) => b.state === 'held' && (b.since ?? 0) <= Date.now() && (b === style || !style || style.state === 'done')) : undefined
}

/** the requests of a painting, out of the files it was started with */
async function again(site: Site, p: Row): Promise<Order[]> {
  const files = await bytes(site, p.map_id, Object.fromEntries((p.files as File[]).filter((f) => !f[2]).map((f) => [f[4].slice(1), f[0]]))), { box, move, only, part, who, round } = (p.parts as Bit[])[0]
  if (p.what === 'giant') return giant(files, p.wish, round ?? 1)
  if (box) return [small(files['of.png'], box, p.wish)]
  const before = (await site.db.one(`select count(*)::int n from paintings where map_id = $1 and what = $2 and at < $3 and ${PAID} and same <> $4 and ${WHOLE} and ($5 = '' or parts->0->>'part' = $5) and coalesce(parts->0->>'who', '') = $6`, [p.map_id, p.what, p.at, p.same, move ? part : '', who ?? '']))!.n
  if (move) return [(await moving(files, part, p.wish, before + 1)).order]
  return made(site, p.what, files, p.wish, before + 1, (p.parts as Bit[]).find((b) => b.part === 'style')?.person ?? p.style ?? '', only, who)
}

/** what stands in every square of an island. the drawing takes half a second, and all of its squares ask for it */
const stood = new Map<string, On[]>()
function inside(plan: Buffer, boxes: Box[], words: string): On[] {
  const key = sha256(`${sha256(plan)} ${boxes.join(' ')} ${words}`), had = stood.get(key)
  if (had) return had
  let on: On[]
  // a drawing from long ago that nobody can draw any more is no reason to stop
  try { on = standing(readPlan(plan.toString('utf8')), boxes, words) } catch { on = boxes.map(() => ({ things: [], ground: [] })) }
  stood.set(key, on)
  if (stood.size > 8) stood.delete(stood.keys().next().value!)
  return on
}
/** the request for one square, out of the painting the way it is right now */
async function closeUp(site: Site, p: Row, b: Bit): Promise<Order> {
  const files = p.files as File[], last = files.findLast((f) => f[2]) ?? files.find((f) => f[4] === '>of.png')!, plan = files.find((f) => f[4] === '>plan.json'), said = files.find((f) => f[4] === '>paint.txt'), it = await bytes(site, p.map_id, { x: last[0], ...(plan && { plan: plan[0] }), ...(said && { said: said[0] }) })
  const all = (p.parts as Bit[])[0].squares ?? [b.box!], n = all.findIndex((x) => x.join() === b.box!.join()), on = it.plan ? inside(it.plan, all, it.said ? read(it.said.toString('utf8')).text.ISLAND : '')[n] : undefined, time = it.plan && (Object(JSON.parse(it.plan.toString('utf8'))) as { time?: 'evening' | 'night' }).time
  return closeOrder(b.part, png(cutOf(pixels(it.x), b.box!)), on ?? { things: [], ground: [] }, { time, wish: p.wish, round: b.round, n })
}
/** the size it was sent in, in case the painter thought of another one */
function sized(p: { w: number; h: number; rgba: Uint8Array }, [, , w, h]: Box) {
  if (p.w === w && p.h === h) return p
  const rgba = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (Math.floor((y * p.h) / h) * p.w + Math.floor((x * p.w) / w)) * 4; rgba.set(p.rgba.subarray(i, i + 4), (y * w + x) * 4) }
  return { w, h, rgba }
}

/** an island once more from close up. closer is all of it, a square after the other for 1 each, part is one of those squares again, and back is one of them the way it was before, for nothing */
async function closer(site: Site, me: Me, which: string, b: Row): Promise<Job> {
  const how = b.how as How
  if (!['closer', 'part', 'back'].includes(how) || b.what !== 'island') throw broken('how has to be closer, part or back, and only an island has that.')
  const wish = how === 'part' ? line(b.wish, 300, 'What should be different') : '', box = how === 'closer' ? null : boxOf(b.box)
  const started = await site.db.tx(async (t) => {
    const m = await find(t, me.id, which, { lock: true })
    needMap(seat(m, me.id), 'paint')
    if (await t.one("select 1 from paintings where map_id = $1 and what = 'island' and state = 'painting'", [m.id])) throw new No(409, 'painting', 'This one is getting painted already.')
    const row = (at: string) => t.one("select id, review_id, parts, files from paintings where id = $1 and map_id = $2 and what = 'island' and state = 'done'", [at, m.id]), first = await row(id(b.of, 'That painting'))
    if (!first) throw missing('That painting')
    const its = (first.parts as Bit[])[0], had = first.files as File[], picture = had.find((f) => f[2])!, was = pixels((await bytes(site, m.id, { x: picture[0] })).x), squares = how === 'closer' ? areas(was) : its.squares, under = had.filter((f) => !f[2] && f[4] !== '>of.png')
    if (!squares?.length) throw new No(422, 'parts', how === 'closer' ? "There's nothing on this painting." : 'This island has no parts yet. Paint it richer first.')
    if (box && !squares.some((x) => x.join() === box.join())) throw missing('That part')
    const g = m.group_id && await t.one('select id, most, paint_key from groups where id = $1 for update', [m.group_id])
    const add = async (parts: Bit[], files: File[], cost: number, review: string | null) => (await t.one("insert into paintings (group_id, user_id, map_id, review_id, what, cost, state, wish, same, parts, files) values ($1, $2, $3, $4, 'island', $5, $6, $7, $8, $9::jsonb, $10::jsonb) returning id",
      [m.group_id, me.id, m.id, review, cost, how === 'back' ? 'done' : 'painting', wish, sha256(`${how} ${first.id} ${box ?? ''} ${randomUUID()}`), JSON.stringify(parts), JSON.stringify([...under, [picture[0], picture[1], 0, 0, '>of.png'], ...files])]))!.id as string
    const keep = { of: first.id as string, how, squares, ...(how !== 'closer' && { root: its.root ?? first.id }) }
    if (how === 'back') {
      // the last time something happened to this part, and what it looked like before
      let at = first, last: Row | null = null
      for (let n = 0; n < 200 && !last; n++) { const its_ = at.parts as Bit[]; if (its_.some((x) => x.how && x.state === 'done' && x.box!.join() === box!.join())) last = at; else { const next = its_[0].of && await row(its_[0].of); if (!next) break; at = next } }
      const from = last && await row((last.parts as Bit[])[0].of!)
      if (!last || !from) throw missing('What this part looked like before')
      const before = (from.files as File[]).find((f) => f[2])!, only = last.id === first.id && (last.parts as Bit[]).length === 1
      // when that was the last thing that happened at all, it's the painting before, dot for dot
      if (only) return add([{ part: '1', price: 0, state: 'done', box: box!, ...keep }], [[before[0], before[1], before[2], before[3], '1']], 0, first.review_id)
      const now = joined(was, cutOf(pixels((await bytes(site, m.id, { x: before[0] })).x), box!), box!, { done: squares.filter((x) => x.join() !== box!.join()), same: true }), x = png(now), sha = sha256(x)
      await site.files.put(`maps/${m.id}/${sha}`, x)
      return add([{ part: '1', price: 0, state: 'done', box: box!, ...keep }], [[sha, x.length, now.w, now.h, '1']], 0, first.review_id)
    }
    const purse = g || await t.one('select paint_key from users where id = $1', [me.id]), boxes = box ? [box] : squares, cost = boxes.length
    if (site.painter.real && !purse.paint_key) throw new No(422, 'key', g ? 'This group has no key for PixelLab yet. The owner can put one in.' : 'Painting needs your own key from PixelLab. Put it in on your page first.')
    // nobody pays another price than the one he saw
    if (b.price !== undefined && b.price !== cost) throw new No(409, 'price', `This one costs ${cost}. Press it again.`, { cost })
    const review = g ? await yesOf(t, m, 'island', first) : null, rest = g ? await left(t, g.id, g.most) : cost
    if (rest < cost) throw new No(402, 'money', `That costs ${cost}, and the group doesn't have that much left this month.`, { cost, left: rest })
    const round = 1 + (await t.one("select count(*)::int n from paintings where map_id = $1 and what = 'island' and parts->0->>'how' = $2", [m.id, how]))!.n
    return add(boxes.map((x, i): Bit => ({ part: String(i + 1), price: 1, state: 'held', box: x, round, ...(i ? { of: keep.of, how } : keep) })), [], cost, review)
  })
  return shown(site, (await rowOf(site, started))!)
}

/** sends the next parts, one after the other. each one is written down before it goes out, so two who look at the same moment don't both send it, and its number is written down before the next one goes */
async function forward(site: Site, p: Row, most: number): Promise<Row> {
  let all: Order[] | undefined
  for (let n = 0; n < most && p.state === 'painting'; n++) {
    const next = ready(p.parts)
    if (!next) break
    // what it needs gets put together first. when that goes wrong nothing was sent
    const key = keyOf(site, p), order = next.how ? await closeUp(site, p, next) : next.part === 'style' ? styleOrder(await ours(site, 'style')) : (all ??= await again(site, p)).find((o) => o.part === next.part)!
    let mine = false
    p = await change(site, p, (parts) => {
      const b = ready(parts)
      mine = b?.part === next.part
      if (mine) Object.assign(b!, { state: 'sending', since: Date.now(), say: undefined })
    })
    if (mine) p = await took(site, p, next.part, await site.painter.send(key, order))
  }
  return p
}

/** how a painting is going. it asks PixelLab again and again and not the database */
export async function job(site: Site, me: Me, which: string, gone: () => boolean = () => false): Promise<Job> {
  let p = await rowOf(site, id(which, 'That painting'))
  if (!p?.map_id) throw missing('That painting')
  // whoever can't see the map doesn't get past this
  await find(site.db, me.id, p.map_id)
  const until = Date.now() + WAITS, before = done(p.parts), { painter } = site
  while (p.state === 'painting') {
    const key = keyOf(site, p), can = !painter.real || !!key
    // the key got taken away, so what's not sent yet ends here and gives its money back
    if (!can && (p.parts as Bit[]).some((b) => b.state === 'held')) p = await change(site, p, (parts) => { for (const b of parts) if (b.state === 'held') Object.assign(b, { state: 'refused', say: 'There was no key for PixelLab any more, so this one never went out.' }) })
    // the yes and the money were for all of it, so whoever looks keeps it going and it ends when the one who started it went home
    if (can) p = await forward(site, p, (p.parts as Bit[])[0].how ? 1 : AT_ONCE)
    const out = (p.parts as Bit[]).filter((b) => b.state === 'painting' || b.state === 'sending')
    const came = await Promise.all(out.map((b) => (can && b.state === 'painting' ? painter.look(key, { job: b.job!, person: b.person }) : null)))
    for (const [i, b] of out.entries()) {
      const c = came[i], long = Date.now() - (b.since ?? 0) > (b.state === 'sending' ? SENDING : PAINTING)
      if (c && c.state !== 'painting') p = await took(site, p, b.part, c)
      else if (long) p = await took(site, p, b.part, { state: 'lost', say: b.state === 'sending' ? 'The server stopped in the middle of it, so nobody knows if it got painted.' : 'PixelLab never said how this one ended.' })
    }
    // a page wants to see every one that comes in and not only the last. it asks again right away, so nothing else gets a quick answer
    if (p.state !== 'painting' || done(p.parts) > before || Date.now() > until || gone()) break
    await pause(painter.real ? 3000 : 200)
  }
  return shown(site, p)
}

/** what a lost one says when PixelLab has nothing to say about it either */
const NOWHERE = "PixelLab doesn't know where this one is."
/** a painting that got lost gets looked up at PixelLab, and that costs nothing. then it's there, or it's still on its way, or whoever wanted it can press the button again */
export async function lookUp(site: Site, me: Me, which: string): Promise<Job> {
  let p = await rowOf(site, id(which, 'That painting'))
  if (!p?.map_id) throw missing('That painting')
  needMap(seat(await find(site.db, me.id, p.map_id), me.id), 'paint')
  const key = keyOf(site, p), lost = (p.parts as Bit[]).filter((b) => b.state === 'lost')
  if (p.state !== 'lost') return shown(site, p)
  const came = await Promise.all(lost.map((b) => (b.job && (key || !site.painter.real) ? site.painter.look(key, { job: b.job, person: b.person }) : null)))
  p = { ...p, ...await site.db.tx(async (t) => {
    const now = (await t.one('select * from paintings where id = $1 for update', [p!.id]))!, parts = now.parts as Bit[]
    if (now.state !== 'lost') return now
    for (const [i, { part }] of lost.entries()) Object.assign(parts.find((b) => b.part === part)!, came[i] ? { state: 'painting', since: Date.now(), say: undefined } : { say: NOWHERE })
    return t.one('update paintings set parts = $2::jsonb, state = $3, says = $4 where id = $1 returning *', [now.id, JSON.stringify(parts), ...(parts.some(open) ? ['painting', ''] : ['lost', NOWHERE])])
  }) }
  for (const [i, { part }] of lost.entries()) { const c = came[i]; if (c && c.state !== 'painting') p = await took(site, p!, part, c.state === 'done' ? c : { state: 'refused', say: c.state === 'refused' ? c.say : `${c.say} Press it again.` }) }
  return shown(site, p!)
}

/** the owner looked at PixelLab, and it was never painted. so the group gets it back */
export async function neverPainted(site: Site, me: Me, which: string): Promise<Job> {
  const p = await rowOf(site, id(which, 'That painting'))
  if (!p?.map_id) throw missing('That painting')
  const s = seat(await find(site.db, me.id, p.map_id), me.id)
  if (!s.mine && s.role !== 'owner') throw new No(403, 'not yours', 'Only the owner of the group can do that.')
  const now = await site.db.tx(async (t) => {
    const { parts, state } = (await t.one('select parts, state from paintings where id = $1 for update', [p.id])) as { parts: Bit[]; state: string }
    if (state !== 'lost') throw new No(409, 'done', state === 'painting' ? 'This one is still on its way.' : 'Everybody knows how this one ended.')
    for (const b of parts) if (b.state === 'lost') Object.assign(b, { state: 'refused', say: undefined })
    return t.one('update paintings set parts = $2::jsonb, cost = $3, state = $4, says = $5 where id = $1 returning *', [p.id, JSON.stringify(parts), paid(parts), done(parts) ? 'done' : 'refused', `${me.nick} looked, and it was never painted. Press it again.`])
  })
  return shown(site, { ...p, ...now })
}
