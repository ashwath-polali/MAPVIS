import type { IncomingMessage } from 'node:http'
import { isDeepStrictEqual } from 'node:util'
import type { Ask, Row } from './db.ts'
import { apart } from './bring.ts'
import { few } from './few.ts'
import { oceanOf } from './maps.ts'
import { bring, fits, GAMES, HIS, OURS, rightName, withoutGames, type Sheet } from './names.ts'
import { broken, line, No } from './no.ts'
import { placed, publish } from './publish.ts'
import { keep, same, store } from './save.ts'
import { simple, type Simple } from './simple.ts'
import type { Site } from './site.ts'
import { sha256 } from './vault.ts'

// the repo of the game on the same laptop. npm run maps over there takes the maps out of here, and it brings what only the repo knows: an island that got finished over there, and the games with their code

/** own is for somebody's own maps, so id is him and there's no group */
interface Game { id: string; name: string; owner_id: string; own: boolean }
const whose = (g: Game) => (g.own ? 'user_id' : 'group_id')

/** the group whose maps the program gets, or the person whose own ones it gets. only the program has the key, and whoever owns them made it */
export async function whoseGame(site: Site, req: IncomingMessage): Promise<Game> {
  const got = /^Bearer ([\w-]{43})$/.exec(req.headers.authorization ?? '')
  const g = got && await site.db.one<Game>('select id, name, owner_id, false own from groups where game_key = $1 union all select id, nick, id, true from users where game_key = $1', [sha256(got[1])])
  if (!g) throw new No(401, 'key', "That isn't the key of the game. MAPVIS writes the right one into its folder when it starts.")
  return g
}

const only = (sheet: Sheet, which: RegExp) => Object.fromEntries(Object.entries(sheet).filter(([n]) => which.test(n))) as Sheet

/** every map of the group or of the person, and which of them are live with which version. newer says somebody changed it after that. a live one has the addresses of its picture and its floor, and what stands on it. here is the address this server was asked at */
export async function islands(site: Site, g: Game, here: string) {
  const all = await site.db.many(`select m.slug, m.title, m.spot, m.live, m.files, m.rev, p.spots, p.size, (select max(v.rev) from versions v where v.map_id = m.id and v.why = 'live') out from maps m left join published p on p.map_id = m.id and p.version = m.live where m.${whose(g)} = $1 and m.gone_at is null order by m.slug`, [g.id])
  // whoever owns them sees that his game was here
  await site.db.run(`update ${g.own ? 'users' : 'groups'} set game_at = now() where id = $1`, [g.id])
  const at = (m: Row, n: string) => `${here}/api/v1/maps/${m.slug}/file/${m.live}/${n}`
  return {
    group: g.name,
    // one that's empty and not in the game is only the beginning of bringing it in, so the repo starts over with it
    maps: all.filter((m) => m.live !== null || Object.keys(withoutGames(m.files)).length).map((m) => ({ slug: m.slug, title: m.title, spot: m.spot, live: m.live, newer: m.live !== null && m.rev > m.out, ...(m.live !== null && { width: m.size.w, height: m.size.h, picture: at(m, 'scene.png'), floor: at(m, 'levels.png'), json: at(m, 'map.json'), things: m.spots.map(placed) }), games: Object.fromEntries(Object.entries(only(m.files, GAMES)).map(([n, [sha]]) => [n, sha])) })),
  }
}

/** one live map the way any game can use it, see simple.ts */
export async function one(site: Site, g: Game, slug: string, here: string): Promise<Simple> {
  const m = await mine(site.db, g, slug), p = m && m.live !== null && await site.db.one('select version, title, files, spots from published where map_id = $1 and version = $2', [m.id, m.live])
  if (!p) throw new No(404, 'missing', `There's no live map called ${slug.slice(0, 60)}.`)
  const files = p.files as Sheet, read = async (n: string) => (files[n] ? await site.files.get(`maps/${m!.id}/${files[n][0]}`) : null)
  const [map, levels, assets] = await Promise.all([read('map/map.json'), read('map/levels.png'), read('map/assets.json')])
  if (!map || !levels) throw new Error('a file is missing in the storage')
  return simple({ slug: m!.slug, title: p.title, version: p.version }, JSON.parse(map.toString('utf8')), levels, assets && JSON.parse(assets.toString('utf8')), p.spots, (n) => (files[n] ? `${here}/api/v1/maps/${m!.slug}/file/${p.version}/${n.replace(/^map\//, '')}` : undefined))
}

const SLUG = /^[a-z][a-z0-9-]{0,47}$/
const theOne = (t: Ask, slug: string, lock = false) => t.one(`select *, changed_by changed_id from maps where slug = $1${lock ? ' for update' : ''}`, [slug])

/** the map with that name in this group, or the reason why the repo can't have it */
async function mine(t: Ask, g: Game, slug: string, lock = false): Promise<Row | null> {
  if (!SLUG.test(slug)) throw broken(`${slug.slice(0, 60)} can't be the name of an island.`)
  const m = await theOne(t, slug, lock)
  if (m && m[whose(g)] !== g.id) throw new No(409, 'slug', `Somebody else has an island called ${slug}.`)
  if (m?.gone_at) throw new No(409, 'gone', `${m.title} is in the bin in MAPVIS.`)
  return m
}

/** the names somebody wants to bring, with what's in each and how big it is */
function said(v: unknown, fine: (name: string) => boolean): Sheet {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw broken('files has to be { name: [sha256, bytes] }.')
  for (const [name, f] of Object.entries(v)) {
    rightName(name)
    if (!fine(name)) throw broken(`${name} doesn't go in here.`)
    if (!Array.isArray(f) || !/^[0-9a-f]{64}$/.test(String(f[0])) || !Number.isInteger(f[1]) || f[1] < 1) throw broken(`${name} needs its sha256 and how many bytes it has.`)
  }
  fits(v as Sheet)
  return v as Sheet
}

/** the names of the ones whose bytes aren't in here yet */
async function lacks(site: Site, map: string, sheet: Sheet): Promise<string[]> {
  const there = new Set((await site.files.list(`maps/${map}/`)).map((k) => k.slice(-64)))
  return Object.entries(sheet).filter(([, [sha]]) => !there.has(sha)).map(([n]) => n)
}

/** files of a version that's in the game or was, a lot of them at once, because one by one that's thousands of questions */
export async function out(site: Site, g: Game, slug: string, b: Row) {
  const m = await mine(site.db, g, slug), p = m && await site.db.one('select files from published where map_id = $1 and version = $2', [m.id, Number(b.version) || 0])
  if (!p || !Array.isArray(b.names)) throw new No(404, 'missing', `There's no ${slug} with that version.`)
  return { files: Object.fromEntries(await few(b.names.map(String), async (n) => {
    const body = Object.hasOwn(p.files, n) && await site.files.get(`maps/${m!.id}/${p.files[n][0]}`)
    if (!body) throw new No(404, 'missing', `${slug} has no ${n.slice(0, 80)} in that version.`)
    return [n, body.toString('base64')] as const
  })) }
}

/** the bytes the repo was asked for, a few at a time */
export async function bytes(site: Site, g: Game, slug: string, b: Row) {
  const m = await mine(site.db, g, slug)
  if (!m) throw new No(404, 'missing', `There's no island called ${slug} yet.`)
  const come = Object.entries(b.files ?? {}).map(([name, v]) => bring(name, v))
  await store(site, `maps/${m.id}`, {}, come)
  return { got: come.length }
}

/** an island that got finished in the repo comes in, or one that somebody changed over there. it says which files it still needs, and once it has them all it's in the game */
export async function island(site: Site, g: Game, slug: string, b: Row): Promise<{ need: string[] } | { version: number }> {
  const files = said(b.files, (n) => !OURS.test(n))
  for (const n of ['map/map.json', 'map/scene.png', 'map/levels.png']) if (!files[n]) throw new No(422, 'not ready', `${slug} has no ${n}.`)
  let m = await mine(site.db, g, slug)
  if (!m) m = await site.db.tx(async (t) => {
    const spot = (await oceanOf(t, g.id)).places.some((p) => p.id === b.spot) && !(await t.one('select 1 from maps where group_id = $1 and spot = $2 and gone_at is null', [g.id, b.spot])) ? b.spot : null
    const { id } = (await t.one(`insert into maps (slug, title, ${whose(g)}, made_by, changed_by, spot) values ($1, $2, $3, $4, $4, $5) returning id`, [slug, line(b.title, 60, 'The name', true), g.id, g.owner_id, spot]))!
    if (!g.own) await t.run('insert into builders (map_id, user_id) values ($1, $2)', [id, g.owner_id])
    return (await theOne(t, slug))!
  })
  const need = await lacks(site, m.id, files)
  if (need.length) return { need }
  const raw = (await site.files.get(`maps/${m.id}/${files['map/map.json'][0]}`))!, { spots, rest, version } = apart(JSON.parse(raw.toString('utf8'))), page = bring('map/map.json', JSON.stringify(rest))
  await store(site, `maps/${m.id}`, {}, [page])
  return site.db.tx(async (t) => {
    const now = (await mine(t, g, slug, true))!, had = await t.one("select max(rev) rev from versions where map_id = $1 and why = 'live'", [now.id])
    if (Object.keys(withoutGames(now.files)).length && (now.live === null || now.rev > had!.rev)) throw new No(409, 'newer', `${now.title} has something new in MAPVIS that isn't in the game yet.`)
    // the game doesn't know the drawing somebody made in here, so that one stays, and what he said about the ground stays when the game says nothing about it
    const his = now.files['plan.json'], sheet: Sheet = { ...only(now.files, HIS), ...files, ...(his && { 'plan.json': his }), 'map/map.json': [page.sha, page.body.length] }
    fits(sheet)
    // the repo asks again when it didn't hear the answer, and that isn't another version
    if (now.live !== null && same(sheet, now.files) && isDeepStrictEqual(JSON.parse(JSON.stringify(spots)), now.spots)) return { version: now.live as number }
    const next = (await t.one('update maps set files = $2::jsonb, spots = $3::jsonb, rev = rev + 1, changed_by = $4, changed_at = now(), hand_id = null, hand_at = null where id = $1 returning *, changed_by changed_id', [now.id, JSON.stringify(sheet), JSON.stringify(spots), g.owner_id]))!
    const last = (await t.one('select max(version) n from published where map_id = $1', [now.id]))!.n as number | null
    // python and the game may ask for the number it had, so it goes on from there
    const n = last === null ? (Number.isInteger(b.version) && b.version > 0 ? b.version : Number.isInteger(version) && version > 0 ? version : 1) : last + 1
    await publish(site, t, next, { files: sheet, spots, version_id: await keep(t, next, 'live') }, n)
    return { version: n }
  })
}

/** what the games of an island are, their code and their pictures. nobody draws these, so it isn't a new version of the island */
export async function games(site: Site, g: Game, slug: string, b: Row): Promise<{ need: string[] } | { ok: true }> {
  const files = said(b.files, (n) => GAMES.test(n)), m = await mine(site.db, g, slug)
  if (!m) throw new No(404, 'missing', `There's no island called ${slug} yet.`)
  const need = await lacks(site, m.id, files)
  if (need.length) return { need }
  await site.db.tx(async (t) => {
    const now = (await mine(t, g, slug, true))!, sheet = { ...withoutGames(now.files), ...files }
    fits(sheet)
    await t.run('update maps set files = $2::jsonb where id = $1', [now.id, JSON.stringify(sheet)])
  })
  return { ok: true }
}
