import type { Ask, Row } from './db.ts'
import { find } from './maps.ts'
import { needMap } from './may.ts'
import { seat } from './cards.ts'
import { listed, OURS, KINDS, ending, type Sheet } from './names.ts'
import { missing, No } from './no.ts'
import type { Me, Site } from './site.ts'
import { forTheGame, type Spot } from './spots.ts'
import { sha256 } from './vault.ts'
import { base, read as scene } from '../src/finish/game/kept.ts'

// what's in the game. the game and play.py read it without an account, at the address the old mapvis had

/** the map.json the way the game reads it. who made it stays here */
export function shipped(page: Row, m: Row, spots: Spot[], version: number | string, at: string): Row {
  const { anchors: _, provenance: __, ...rest } = page
  return { ...rest, id: m.slug, title: m.title, anchors: forTheGame(spots), events: rest.events ?? [], contract: 2, slug: m.slug, version, provenance: { publishedAt: at, version } }
}

/** the game reads how a cover moves next to its pictures, and in here that lies one folder up, like in the island factory */
const asInTheGame = ({ 'cover.json': moves, ...rest }: Sheet): Sheet => (moves ? { ...rest, 'pictures/cover.json': moves } : rest)

/** what goes into the game or into a zip: the island's folder, with the map.json the game reads */
export async function folderOf(site: Site, m: Row, files: Sheet, spots: Spot[], version: number | string, at: string): Promise<{ sheet: Sheet; map: Row; body: Buffer }> {
  const raw = files['map/map.json'] && await site.files.get(`maps/${m.id}/${files['map/map.json'][0]}`)
  if (!raw) throw new Error('a file is missing in the storage')
  const map = shipped(JSON.parse(raw.toString('utf8')), m, spots, version, at), body = Buffer.from(JSON.stringify(map))
  const sheet = asInTheGame(Object.fromEntries(Object.entries(files).filter(([n]) => !OURS.test(n))) as Sheet)
  sheet['map/map.json'] = [sha256(body), body.length]
  return { sheet, map, body }
}

/** puts exactly the version that got the yes into the game */
export async function publish(site: Site, t: Ask, m: Row, r: Row, number?: number) {
  const version = number ?? (await t.one('select coalesce(max(version), 0) + 1 v from published where map_id = $1', [m.id]))!.v as number, at = new Date().toISOString()
  const { sheet, map, body } = await folderOf(site, m, r.files, r.spots, version, at)
  await site.files.put(`maps/${m.id}/${sheet['map/map.json'][0]}`, body)
  await t.run('insert into published (map_id, version, title, files, spots, size, at) values ($1, $2, $3, $4::jsonb, $5::jsonb, $6::jsonb, $7)',
    [m.id, version, m.title, JSON.stringify(sheet), JSON.stringify(map.anchors), JSON.stringify({ w: Number(map.w) || 0, h: Number(map.h) || 0, base: map.base ? { w: Number(map.base.w) || 0, h: Number(map.base.h) || 0 } : null }), at])
  await t.run("update versions set why = 'live', number = $2 where id = $1", [r.version_id, version])
  await t.run('update maps set live = $2 where id = $1', [m.id, version])
}

export async function takeDown(site: Site, me: Me, which: string) {
  await site.db.tx(async (t) => {
    const m = await find(t, me.id, which, { lock: true })
    if (m.live === null) throw new No(409, 'not live', "It isn't in the game.")
    needMap(seat(m, me.id), 'take down')
    await t.run('update maps set live = null where id = $1', [m.id])
  })
  known.clear()
}

// ---- the old address ----

/** a browser may keep it for a year, because a version never changes. what's in between a day, so one that gets taken out of the game is gone */
export const FOREVER = 'public, max-age=31536000, s-maxage=86400, immutable'
export const MINUTE = 'public, max-age=60, s-maxage=60'
const PINNED = /^[1-9]\d{0,6}$/

interface Out { id: string; slug: string; version: number; at: string; files: Sheet }
/** a game that opens an island asks for a hundred files at once, and only the first one has to ask the database */
const known = new Map<string, { until: number; is: Out }>()

async function out(site: Site, slug: string, version: string | null): Promise<Out> {
  if (version !== null && !PINNED.test(version)) throw missing('That version')
  const key = `${slug} ${version}`, had = known.get(key)
  if (version !== null && had && had.until > Date.now()) return had.is
  const p = await site.db.one(`select m.id, m.slug, p.version, p.at, p.files from maps m join published p on p.map_id = m.id where m.slug = $1 and m.live is not null and m.gone_at is null and p.version = coalesce($2::int, m.live)`, [slug.slice(0, 80).toLowerCase(), version])
  if (!p) throw missing('An island with that name')
  const is = { ...p, files: asInTheGame(p.files), at: new Date(p.at).toISOString() } as Out
  if (known.size > 200) known.clear()
  known.set(`${slug} ${is.version}`, { until: Date.now() + 60_000, is })
  return is
}

/** the files in map/ go by their old names, and the rest of the island's folder is in folder */
function sorted(files: Sheet, url: (name: string) => string) {
  const map: Row = {}, folder: Row = {}
  for (const [name, [sha, bytes]] of Object.entries(files)) {
    const short = name.startsWith('map/') ? name.slice(4) : null
    ;(short ? map : folder)[short ?? name] = { bytes, sha256: sha, url: url(short ?? name) }
  }
  return { files: map, folder }
}

export async function published(site: Site, slug: string, version: string | null) {
  const p = await out(site, slug, version), raw = await site.files.get(`maps/${p.id}/${p.files['map/map.json'][0]}`)
  if (!raw) throw new Error('a file is missing in the storage')
  return { slug: p.slug, version: p.version, publishedAt: p.at, map: JSON.parse(raw.toString('utf8')), ...sorted(p.files, (n) => `/api/v1/maps/${p.slug}/file/${p.version}/${n}`) }
}

export async function publishedFile(site: Site, slug: string, version: string, name: string): Promise<{ body: Buffer; kind: string }> {
  const p = await out(site, slug, version), full = Object.hasOwn(p.files, `map/${name}`) ? `map/${name}` : name
  if (!Object.hasOwn(p.files, full)) throw missing('That file')
  const body = await site.files.get(`maps/${p.id}/${p.files[full][0]}`)
  if (!body) throw new Error('a file is missing in the storage')
  return { body, kind: KINDS[ending(full)] }
}

/** the boxes on its Scenes that nobody has painted yet, as { its name in the code: [wide, high, color] }, so the game on somebody's computer shows them the way they were drawn */
async function boxesOf(site: Site, m: Row): Promise<Record<string, [number, number, string]>> {
  const scenes = ['tool/stage.json', 'tool/stage-2.json', 'tool/stage-3.json', 'tool/stage-4.json'].flatMap((n) => (m.files[n] ? [`maps/${m.id}/${m.files[n][0]}`] : []))
  const kept = await Promise.all(scenes.map(async (key) => scene((await site.files.get(key))?.toString('utf8') ?? null)))
  return Object.fromEntries(kept.flatMap((k) => k?.things ?? []).filter((t) => t.kind === 'box' && !t.look).reverse().map((t) => [base(t.name), [Math.round(t.w), Math.round(t.h), t.color ?? '#9aa0aa']]))
}

/** what was saved last, for play.py on the computer of somebody who may see it */
export async function working(site: Site, me: string, slug: string) {
  const m = await find(site.db, me, slug), at = new Date(m.changed_at).toISOString(), version = `now-${m.rev}`, boxes = await boxesOf(site, m)
  if (!m.files['map/map.json'] || !m.files['map/levels.png'] || !m.files['map/scene.png']) throw new No(404, 'not ready', "There's no painting yet, or nothing says where Thor can walk.", { boxes, version })
  const raw = await site.files.get(`maps/${m.id}/${m.files['map/map.json'][0]}`)
  if (!raw) throw new Error('a file is missing in the storage')
  const kept = asInTheGame(Object.fromEntries(Object.entries(m.files as Sheet).filter(([n]) => !OURS.test(n)))), info = listed(site, `maps/${m.id}`, kept)
  return { slug: m.slug, version, publishedAt: at, boxes, map: shipped(JSON.parse(raw.toString('utf8')), m, m.spots, version, at), ...sorted(kept, (n) => (info[`map/${n}`] ?? info[n]).url) }
}

const brief = (a: Spot) => ({ name: a.name, kind: a.kind, ...(a.to ? { to: a.to } : {}), ...(a.toAnchor ? { toAnchor: a.toAnchor } : {}), ...(a.label ? { label: a.label } : {}), ...(a.meta?.derived ? { derived: true } : {}) })
export const placed = ({ name, kind, x, y, r, to, toAnchor, label, meta, rect, poly }: Spot) => ({
  name, kind, x, y, ...(r ? { r } : {}), ...(to ? { to } : {}), ...(toAnchor ? { toAnchor } : {}), ...(label ? { label } : {}), ...(['circle', 'rect', 'poly'].includes(meta?.shape) ? { shape: meta!.shape } : {}), ...(rect ? { rect } : {}), ...(poly ? { poly } : {}),
})
const inOrder = (a: Spot, b: Spot) => (a.kind + a.name < b.kind + b.name ? -1 : 1)

export async function publishedList(site: Site, withSpots: boolean) {
  const all = await site.db.many(`select m.slug, p.title, p.size, p.at, p.version, p.spots from maps m join published p on p.map_id = m.id and p.version = m.live where m.gone_at is null order by p.at desc limit 1000`)
  return { maps: all.map((p) => ({ slug: p.slug, title: p.title, w: p.size.w, h: p.size.h, base_w: p.size.base?.w ?? null, base_h: p.size.base?.h ?? null, updated_at: new Date(p.at).toISOString(), version: p.version, anchors: withSpots ? [...p.spots].sort(inOrder).map(placed) : p.spots.length })) }
}

export async function publishedVersions(site: Site, slug: string) {
  const all = await site.db.many(`select p.version, (select sum((f.value->>1)::bigint) from jsonb_each(p.files) f)::float8 bytes, p.at from maps m join published p on p.map_id = m.id where m.slug = $1 and m.live is not null and m.gone_at is null order by p.version desc`, [slug.toLowerCase()])
  if (!all.length) throw missing('An island with that name')
  return { slug, versions: all.map((p) => ({ version: p.version, bytes: p.bytes, published_at: new Date(p.at).toISOString() })) }
}

export async function publishedSpots(site: Site, slug: string) {
  const p = await site.db.one(`select p.spots from maps m join published p on p.map_id = m.id and p.version = m.live where m.slug = $1 and m.gone_at is null`, [slug.toLowerCase()])
  if (!p) throw missing('An island with that name')
  return { slug, anchors: [...(p.spots as Spot[])].sort(inOrder).map(brief) }
}

