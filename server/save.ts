import { seat, type Person } from './cards.ts'
import type { Ask, Row } from './db.ts'
import { few } from './few.ts'
import { carry, find, free_ } from './maps.ts'
import { needMap } from './may.ts'
import { count } from './meter.ts'
import { bring, fits, GAMES, listed, rightName, withoutGames, type Brought, type FileInfo, type Sheet } from './names.ts'
import { broken, id, missing, No } from './no.ts'
import type { Me, Site } from './site.ts'
import { rightSpots, type Spot } from './spots.ts'

/** how far apart the old versions are while somebody works */
const EVERY = 10 * 60_000
/** how many of them a map has. the ones somebody asked with and the ones in the game stay on top of that */
const VERSIONS = 60

export interface Saved { rev: number; at: string; files: Record<string, FileInfo> }

/** the same files with something put in, or null when nothing is different */
function mixed(sheet: Sheet, put: Record<string, [string, number] | null>): Sheet {
  const out = { ...sheet }
  for (const [name, f] of Object.entries(put)) { if (f) out[name] = f; else delete out[name] }
  return out
}

/** writes down how the map is right now, so somebody can go back to it */
export async function keep(t: Ask, m: Row, why: 'saved' | 'asked' | 'live' | 'thrown'): Promise<string> {
  const v = await t.one(`insert into versions (map_id, rev, files, spots, by_id, at, why) values ($1, $2, $3::jsonb, $4::jsonb, $5, $6, $7)
    on conflict (map_id, rev) where why <> 'aside' do update set why = case when versions.why = 'saved' or excluded.why in ('live', 'thrown') then excluded.why else versions.why end returning id`,
  [m.id, m.rev, JSON.stringify(m.files), JSON.stringify(m.spots), m.changed_id, m.changed_at, why])
  return v!.id
}

/** what the files of a map or of a thing are called, in everything that's left of it: how it is now, the old versions, the ones in the game and its paintings */
export async function used(t: Ask, kind: 'maps' | 'things', id: string): Promise<Set<string>> {
  const all = await t.many<{ sha: string }>(kind === 'things' ? 'select f.value->>0 sha from things, jsonb_each(files) f where id = $1' : `select distinct f.value->>0 sha from (select files from maps where id = $1 union all select files from versions where map_id = $1 union all select files from published where map_id = $1) x, jsonb_each(x.files) f
    union select distinct p->>0 from paintings, jsonb_array_elements(files) p where map_id = $1`, [id])
  return new Set(all.map((u) => u.sha))
}

/** takes the oldest versions away, and every file nobody needs any more. the map is locked while this runs */
async function tidy(site: Site, t: Ask, map: string) {
  await t.run(`delete from versions v where v.map_id = $1 and v.why in ('saved', 'aside', 'thrown') and not exists (select 1 from reviews r where r.version_id = v.id)
    and v.id not in (select id from versions where map_id = $1 and why in ('saved', 'aside', 'thrown') order by at desc limit $2)`, [map, VERSIONS])
  if (site.files.stays) return
  const has = await used(t, 'maps', map)
  await site.files.drop((await site.files.list(`maps/${map}/`)).filter((k) => !has.has(k.slice(-64))))
}

/** a painting that came back for this map, so the page doesn't have to send it up again */
async function painted(t: Ask, map: string, name: string, v: Row): Promise<[string, number]> {
  const p = await t.one('select files from paintings where id = $1 and map_id = $2', [id(v.paint, 'That painting'), map]), f = p?.files[Number(v.n ?? 0)]
  // one without a size is a file it was painted from, and those don't always have the right ending
  if (!f?.[2]) throw missing('That painting')
  if (!name.endsWith('.png')) throw broken('A painting is a png.')
  return [f[0], f[1]]
}

/** puts files into the storage and gives back how the list changes. only what's new gets sent */
export async function store(site: Site, where: string, sheet: Sheet, come: Brought[]) {
  const put: Record<string, [string, number]> = {}
  // two pictures that look the same are one file, and windows doesn't like it when that gets written twice at once
  const fresh = new Map(come.filter((f) => sheet[f.name]?.[0] !== f.sha).map((f) => [f.sha, f.body]))
  await few(fresh, ([sha, body]) => site.files.put(`${where}/${sha}`, body))
  for (const f of come) put[f.name] = [f.sha, f.body.length]
  return put
}

export async function save(site: Site, me: Me, which: string, b: Row): Promise<Saved> {
  const files = b.files ?? {}, come: Brought[] = [], other: [string, Row | null][] = []
  if (typeof files !== 'object' || Array.isArray(files)) throw broken('files has to be { name: what is in it }.')
  for (const [name, v] of Object.entries<Row | string | null>(files)) {
    if (v === null || (typeof v === 'object' && v.paint)) other.push([rightName(name), v as Row | null])
    else come.push(bring(name, v))
  }
  const spots: Spot[] | undefined = b.spots === undefined ? undefined : rightSpots(b.spots)
  if (!b.aside && !Number.isInteger(b.base)) throw broken('Say which rev you started from, as base.')
  await count(site.db, me.id, come.length, come.reduce((n, f) => n + f.body.length, 0))
  return site.db.tx(async (t) => {
    const m = await find(t, me.id, which, { lock: true })
    needMap(seat(m, me.id), 'build')
    if (!b.aside) {
      free_(m, me.id)
      if (b.base !== m.rev) throw newer(m, me)
    }
    const put: Record<string, [string, number] | null> = {}
    for (const [name, v] of other) put[name] = v && await painted(t, m.id, name, v)
    // the list is checked before anything goes into the storage
    const next = mixed(m.files, { ...put, ...Object.fromEntries(come.map((f) => [f.name, [f.sha, f.body.length] as [string, number]])) })
    fits(next)
    await store(site, `maps/${m.id}`, m.files, come)
    return write(site, t, me, m, next, spots ?? m.spots, !!b.aside, !!b.over)
  })
}

const newer = (m: Row, me: Me) => new No(409, 'newer', m.changed_id === me.id ? 'You saved something newer somewhere else.' : `${m.changed_by ?? 'Somebody'} saved something newer in the meantime.`, { rev: m.rev, by: m.changed_by, at: new Date(m.changed_at).toISOString() })

/** the end of every change. what was there before goes to the old versions when it's time, when somebody else made it, or when this one goes over it on purpose */
async function write(site: Site, t: Ask, me: Me, m: Row, files: Sheet, spots: Spot[], aside = false, over = false): Promise<Saved> {
  const said = (rev: number, at: string) => ({ rev, at: new Date(at).toISOString(), files: listed(site, `maps/${m.id}`, files) })
  if (aside) {
    const v = await t.one(`insert into versions (map_id, rev, files, spots, by_id, why) values ($1, $2, $3::jsonb, $4::jsonb, $5, 'aside') returning at`, [m.id, m.rev, JSON.stringify(files), JSON.stringify(spots), me.id])
    await tidy(site, t, m.id)
    return said(m.rev, v!.at)
  }
  if (same(m.files, files) && JSON.stringify(m.spots) === JSON.stringify(spots)) {
    await t.run('update maps set hand_id = $2, hand_at = now() where id = $1', [m.id, me.id])
    return said(m.rev, m.changed_at)
  }
  const something = Object.keys(m.files).length > 0 || m.spots.length > 0, time = m.kept_at && Date.now() - +new Date(m.kept_at) > EVERY
  const old = something && (time || over || (m.changed_id && m.changed_id !== me.id))
  if (old) await keep(t, m, 'saved')
  const done = await t.one(`update maps set rev = rev + 1, files = $2::jsonb, spots = $3::jsonb, changed_by = $4, changed_at = now(), hand_id = $4, hand_at = now(), kept_at = ${old || !m.kept_at ? 'now()' : 'kept_at'} where id = $1 returning rev, changed_at`,
    [m.id, JSON.stringify(files), JSON.stringify(spots), me.id])
  if (old) await tidy(site, t, m.id)
  // whoever changes an island of his group builds it too from then on, so everybody sees who's on it. the owner looks after all of them and doesn't count
  if (m.group_id && m.role !== 'owner' && !m.people.some((p: Person) => p.id === me.id)) await t.run('insert into builders (map_id, user_id) values ($1, $2) on conflict do nothing', [m.id, me.id])
  return said(done!.rev, done!.changed_at)
}

export const same = (a: Sheet, b: Sheet) => {
  const names = Object.keys(a)
  return names.length === Object.keys(b).length && names.every((n) => a[n][0] === b[n]?.[0])
}

// ---- the old versions ----

export async function versions(site: Site, me: Me, which: string) {
  const m = await find(site.db, me.id, which)
  // number is the version it was in the game, and at is the day it got in there. one that came back after a draft got thrown away is only in the list once
  const all = await site.db.many(`select v.id, v.rev, u.nick by, coalesce(p.at, v.at) at, v.why, v.number from versions v left join users u on u.id = v.by_id left join published p on p.map_id = v.map_id and p.version = v.number
    where v.map_id = $1 and not exists (select 1 from versions w where w.map_id = v.map_id and w.number = v.number and w.rev > v.rev) order by at desc, v.rev desc limit 200`, [m.id])
  return all.map((v) => ({ ...v, at: new Date(v.at).toISOString() }))
}

async function version(t: Ask, map: string, which: string) {
  const v = await t.one('select files, spots from versions where id = $1 and map_id = $2', [id(which, 'That version'), map])
  if (!v) throw missing('That version')
  return v
}

export async function oldOne(site: Site, me: Me, which: string, v: string) {
  const m = await find(site.db, me.id, which), old = await version(site.db, m.id, v)
  return { files: listed(site, `maps/${m.id}`, old.files), spots: old.spots as Spot[] }
}

/** goes back to an old version. how it was before stays there too, so he can change his mind */
export async function goBack(site: Site, me: Me, which: string, v: string, base: unknown): Promise<Saved> {
  return site.db.tx(async (t) => {
    const m = await find(t, me.id, which, { lock: true })
    needMap(seat(m, me.id), 'build')
    free_(m, me.id)
    if (base !== m.rev) throw newer(m, me)
    const old = await version(t, m.id, v)
    await keep(t, m, 'saved')
    // the code isn't from here, so an old island still has the games of today
    const games = Object.fromEntries(Object.entries(m.files as Sheet).filter(([n]) => GAMES.test(n)))
    return write(site, t, me, { ...m, kept_at: null }, { ...withoutGames(old.files), ...games }, old.spots)
  })
}

/** the draft goes away and the map is what's live again. the draft stays in the old versions, so he can still change his mind */
export async function throwAway(site: Site, me: Me, which: string, base: unknown): Promise<Saved> {
  return site.db.tx(async (t) => {
    const m = await find(t, me.id, which, { lock: true })
    needMap(seat(m, me.id), 'build')
    free_(m, me.id)
    if (base !== m.rev) throw newer(m, me)
    const live = m.live !== null && m.works && await t.one("select id, files, spots from versions where map_id = $1 and why = 'live' order by rev desc limit 1", [m.id])
    if (!live) throw new No(409, 'no draft', "There's no draft to throw away.")
    await keep(t, m, 'thrown')
    // nobody has to say yes to something that isn't there any more
    await t.run('delete from reviews where map_id = $1 and answer is null', [m.id])
    const games = Object.fromEntries(Object.entries(m.files as Sheet).filter(([n]) => GAMES.test(n))), files = { ...withoutGames(live.files), ...games }
    const done = await write(site, t, me, { ...m, kept_at: null, changed_id: me.id }, files, live.spots)
    // it's the same version as before, only later, so the map counts as live and not as a draft
    await t.run(`insert into versions (map_id, rev, files, spots, by_id, at, why, number) select map_id, $2, $3::jsonb, spots, by_id, at, 'live', coalesce(number, $4) from versions where id = $1
      on conflict (map_id, rev) where why <> 'aside' do update set why = 'live', number = excluded.number`, [live.id, done.rev, JSON.stringify(files), m.live])
    return done
  })
}

/** more files into a map, from somewhere else in the storage */
export async function putInto(site: Site, me: Me, which: string, base: unknown, more: (t: Ask) => Promise<{ files: Sheet; from: string }>): Promise<Saved> {
  return site.db.tx(async (t) => {
    const m = await find(t, me.id, which, { lock: true })
    needMap(seat(m, me.id), 'build')
    free_(m, me.id)
    if (base !== m.rev) throw newer(m, me)
    const { files, from } = await more(t), next = mixed(m.files, files)
    fits(next)
    await carry(site, from, `maps/${m.id}`, files)
    return write(site, t, me, m, next, m.spots)
  })
}
