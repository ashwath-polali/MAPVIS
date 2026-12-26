import type { Ask, Row } from './db.ts'
import { card, CARD, CARD_FROM, hand, QUIET, seat, type Card, type Hand, type Person } from './cards.ts'
import { few } from './few.ts'
import { lands } from './home.ts'
import { needGroup, needMap, type Role } from './may.ts'
import { countSheet } from './meter.ts'
import { clear } from './files.ts'
import { free, listed, rightSlug, slugOf, withoutGames, type FileInfo, type Sheet } from './names.ts'
import { id, isId, line, missing, No } from './no.ts'
import { reviewsOf, type Review } from './reviews.ts'
import type { Me, Site } from './site.ts'
import type { Spot } from './spots.ts'
import { left } from './money.ts'
import { jobsOf, type Job } from './paint.ts'

const MOST_ALONE = 200
const MOST_GROUP = 1000

export interface Full extends Card {
  rev: number
  files: Record<string, FileInfo>
  spots: Spot[]
  /** how many school years people come back to its place, and null when nobody knows */
  years: number | null
  reviews: Review[]
  /** how much painting there is for it this month, or null with a key of his own */
  painting: { left: number; most: number } | null
  /** everything that got painted for it, the newest last */
  paintings: Job[]
  /** nothing gets painted for real on a laptop, and the page has to say so */
  pretend?: true
}

/** one map, and how the person who asks stands to it. locked means nobody else can change it until this is over */
export async function find(t: Ask, me: string, which: string, how: { lock?: boolean; bin?: boolean } = {}): Promise<Row> {
  const is = isId(which) ? 'id' : 'slug', what = String(which).slice(0, 80).toLowerCase()
  // locked first and read after that, or he'd see who was allowed before he had to wait
  if (how.lock) await t.run(`select 1 from maps where ${is} = $1 for update`, [what])
  const m = await t.one(`select ${CARD}, m.files, m.spots, m.kept_at, m.hand_id, m.changed_by changed_id, g.most, (select (p->>'years')::int from jsonb_array_elements(g.places->'places') p where p->>'id' = m.spot) years from ${CARD_FROM} where m.${is} = $2`, [me, what])
  if (!m || (m.gone_at && !how.bin)) throw missing('That island')
  needMap(seat(m, me), 'look')
  return m
}

export async function full(site: Site, me: string, which: string): Promise<Full> {
  const m = await find(site.db, me, which)
  return {
    ...card(site, m, me), rev: m.rev, files: listed(site, `maps/${m.id}`, m.files), spots: m.spots, years: m.years,
    reviews: m.group_id ? await reviewsOf(site.db, m, me) : [],
    painting: m.group_id ? { left: await left(site.db, m.group_id, m.most), most: m.most } : null,
    paintings: await jobsOf(site, site.db, m.id),
    ...(!site.painter.real && { pretend: true as const }),
  }
}

/** puts a map down under a name that's still free */
export async function put(t: Ask, wanted: string, m: Row): Promise<string> {
  for (let n = 0; ; n++) {
    const slug = n ? `${wanted.slice(0, 42)}-${n < 30 ? n + 1 : Math.floor(Math.random() * 1e5)}` : wanted
    if (!free(slug)) continue
    const got = await t.one('insert into maps (slug, title, user_id, group_id, made_by, spot, files, spots, changed_by) values ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $5) on conflict (slug) do nothing returning id',
      [slug, m.title, m.group ? null : m.by, m.group ?? null, m.by, m.spot ?? null, JSON.stringify(m.files ?? {}), JSON.stringify(m.spots ?? [])])
    if (!got) continue
    if (m.group) await t.run('insert into builders (map_id, user_id) values ($1, $2)', [got.id, m.by])
    return got.id
  }
}

/** the group with this person in it, and nobody can change it until this is over. its ocean is long, so that's only read where somebody needs it */
export async function groupFor(t: Ask, me: string, which: unknown, word: string, lock = true): Promise<Row & { role: Role }> {
  const what = id(which, 'That group')
  if (lock) await t.run('select 1 from groups where id = $1 for update', [what])
  const g = await t.one(`select g.id, g.name, g.about, g.owner_id, g.code, g.link_on, g.link_until, g.link_role, g.most, g.paint_key, g.game_key, g.game_at, g.kit, g.game, case when g.owner_id = $2 then 'owner' else (select role from members where group_id = g.id and user_id = $2 and role <> 'asked') end as role from groups g where g.id = $1`, [what, me])
  if (!g) throw missing('That group')
  needGroup(g.role, word)
  return g as Row & { role: Role }
}

/** first is there when everybody builds the lighthouse before his first own island */
export const oceanOf = async (t: Ask, group: string): Promise<{ first?: 'lighthouse'; waters: Row[]; places: Row[] }> => ({ waters: [], places: [], ...(await t.one('select places from groups where id = $1', [group]))?.places })

/** a place on the group's ocean that's still empty. two people who want the same one come here one after the other */
async function spotFor(t: Ask, g: Row, spot: unknown, not?: string): Promise<string | null> {
  if (spot === null || spot === undefined || spot === '') return null
  const p = (await oceanOf(t, g.id)).places.find((q) => q.id === spot)
  if (!p) throw new No(422, 'spot', "That place isn't on the ocean of this group.")
  const by = await t.one(`select m.title, (select u.nick from builders b join users u on u.id = b.user_id where b.map_id = m.id limit 1) nick from maps m where m.group_id = $1 and m.spot = $2 and m.gone_at is null and m.id is distinct from $3`, [g.id, p.id, not ?? null])
  if (by) throw new No(409, 'spot', `${by.nick ?? 'Somebody'} builds ${p.name} already. Take another place.`, { by: by.nick })
  if (p.who !== 'free' && g.role !== 'owner') throw new No(409, 'spot', `${p.name} isn't free. Take another place.`)
  return p.id
}

async function room(t: Ask, where: 'user_id' | 'group_id', whose: string, most: number) {
  const n = (await t.one(`select count(*)::int n from maps where ${where} = $1`, [whose]))!.n
  if (n >= most) throw new No(409, 'full', `That's ${n} islands already, and ${most} is the most. Delete one that nobody needs.`)
}

export async function make(site: Site, me: Me, b: Row): Promise<string> {
  const title = line(b.title, 60, 'The name', true)
  return site.db.tx(async (t) => {
    if (!b.group) {
      await room(t, 'user_id', me.id, MOST_ALONE)
      const made = await put(t, slugOf(title), { title, by: me.id })
      await lands(t, me, made, null, b.folder)
      return made
    }
    const g = await groupFor(t, me.id, b.group, 'start')
    await room(t, 'group_id', g.id, MOST_GROUP)
    const made = await put(t, slugOf(title), { title, by: me.id, group: g.id, spot: await spotFor(t, g, b.spot) })
    await lands(t, me, made, g.id, b.folder)
    return made
  })
}

export async function change(site: Site, me: Me, which: string, b: Row) {
  return site.db.tx(async (t) => {
    const m = await find(t, me.id, which, { lock: true })
    needMap(seat(m, me.id), 'build')
    const title = b.title === undefined ? m.title : line(b.title, 60, 'The name', true)
    let slug = m.slug
    if (b.slug !== undefined && b.slug !== m.slug) {
      if (m.live !== null || await t.one('select 1 from published where map_id = $1 limit 1', [m.id])) throw new No(409, 'live', `The game knows this island as ${m.slug}, so that name has to stay.`)
      slug = rightSlug(b.slug)
      if (await t.one('select 1 from maps where slug = $1', [slug])) throw new No(409, 'slug', `Another island is called ${slug} already.`)
    }
    const spot = b.spot === undefined || !m.group_id ? m.spot : await spotFor(t, await groupFor(t, me.id, m.group_id, 'see'), b.spot, m.id)
    await t.run('update maps set title = $2, slug = $3, spot = $4 where id = $1', [m.id, title, slug, spot])
    return m.id as string
  })
}

/** who builds it. only people of the group, and never nobody */
export async function builder(site: Site, me: Me, which: string, person: string, add: boolean): Promise<Person[]> {
  return site.db.tx(async (t) => {
    const m = await find(t, me.id, which, { lock: true }), who = id(person, 'That person')
    // everybody can take himself off a map
    if (add || who !== me.id) needMap(seat(m, me.id), 'people')
    if (add) {
      const there = await t.one(`select 1 from groups g where g.id = $1 and (g.owner_id = $2 or exists(select 1 from members where group_id = g.id and user_id = $2 and role <> 'asked'))`, [m.group_id, who])
      if (!there) throw new No(422, 'person', 'Only somebody in the group can build it with you.')
      await t.run('insert into builders (map_id, user_id) values ($1, $2) on conflict do nothing', [m.id, who])
    } else {
      await t.run('delete from builders where map_id = $1 and user_id = $2', [m.id, who])
      await t.run('update maps set hand_id = null where id = $1 and hand_id = $2', [m.id, who])
    }
    return (await find(t, me.id, m.id)).people
  })
}

/** the pencil. only one person at a time has it */
export async function pencil(site: Site, me: Me, which: string, b: Row): Promise<Hand | null> {
  return site.db.tx(async (t) => {
    const m = await find(t, me.id, which, { lock: true })
    needMap(seat(m, me.id), 'build')
    if (b.drop) {
      await t.run('update maps set hand_id = null where id = $1 and hand_id = $2', [m.id, me.id])
      return m.hand_mine ? null : hand(m)
    }
    if (!b.take) free_(m, me.id)
    await t.run('update maps set hand_id = $2, hand_at = now() where id = $1', [m.id, me.id])
    return { nick: me.nick, mine: true, quiet: 0 }
  })
}

/** stops when somebody else is building on it right now */
export function free_(m: Row, me: string) {
  if (!m.hand_id || m.hand_id === me || m.quiet >= QUIET) return
  throw new No(409, 'hand', `${m.hand_nick} is building on it right now.`, { nick: m.hand_nick, quiet: Math.max(0, m.quiet) })
}

/** all files of one map or thing into another */
export async function carry(site: Site, from: string, to: string, sheet: Sheet) {
  await few(new Set(Object.values(sheet).map(([s]) => s)), async (sha) => {
    const b = await site.files.get(`${from}/${sha}`)
    if (!b) throw new Error('a file is missing in the storage')
    await site.files.put(`${to}/${sha}`, b)
  })
}

export async function copy(site: Site, me: Me, which: string, b: Row): Promise<string> {
  const from = await find(site.db, me.id, which)
  needMap(seat(from, me.id), 'copy')
  await countSheet(site.db, me.id, from.files)
  return site.db.tx(async (t) => {
    // nobody changes it or cleans it up while it's copied
    const m = await find(t, me.id, which, { lock: true })
    needMap(seat(m, me.id), 'copy')
    const group = b.group ? (await groupFor(t, me.id, b.group, 'start')).id : null
    await room(t, group ? 'group_id' : 'user_id', group ?? me.id, group ? MOST_GROUP : MOST_ALONE)
    // the code belongs to the island in the repo, and a copy has none there yet
    const files = withoutGames(m.files), title = b.title === undefined ? m.title : line(b.title, 60, 'The name', true), made = await put(t, slugOf(title), { title, by: me.id, group, files, spots: m.spots })
    await carry(site, `maps/${m.id}`, `maps/${made}`, files)
    // it lies next to the first one
    if (group === m.group_id) await lands(t, me, made, group, (await t.one('select id from folders where $1 = any(maps) and group_id is not distinct from $2 and (group_id is not null or user_id = $3) limit 1', [m.id, group, me.id]))?.id)
    return made
  })
}

export async function move(site: Site, me: Me, which: string, b: Row): Promise<string> {
  return site.db.tx(async (t) => {
    const m = await find(t, me.id, which, { lock: true })
    needMap(seat(m, me.id), 'move')
    const g = await groupFor(t, me.id, b.group, 'start')
    await room(t, 'group_id', g.id, MOST_GROUP)
    await t.run('update maps set user_id = null, group_id = $2, spot = $3 where id = $1', [m.id, g.id, await spotFor(t, g, b.spot)])
    await t.run('insert into builders (map_id, user_id) values ($1, $2) on conflict do nothing', [m.id, me.id])
    // his own folders stay his own, so it leaves the one it was in
    await t.run('update folders set maps = array_remove(maps, $1::uuid) where $1::uuid = any(maps)', [m.id])
    await lands(t, me, m.id, g.id, b.folder)
    return m.id as string
  })
}

// ---- the bin ----

export async function toss(site: Site, me: Me, which: string) {
  const old = await site.db.tx(async (t) => {
    const m = await find(t, me.id, which, { lock: true })
    needMap(seat(m, me.id), 'delete')
    if (m.live !== null) throw new No(409, 'live', m.kit === 'ocean' ? "It's in the game. Take it out of the game first." : "It's live. Take it down first.")
    await t.run('update maps set gone_at = now(), hand_id = null where id = $1', [m.id])
    await t.run('delete from reviews where map_id = $1 and answer is null', [m.id])
    // the bin gets emptied when something goes in, so nothing has to look after it on a timer
    return t.many(`select id from maps where gone_at < now() - interval '30 days' and ${m.group_id ? 'group_id' : 'user_id'} = $1`, [m.group_id ?? me.id])
  })
  for (const { id } of old) {
    await clear(site.files, [`maps/${id}/`])
    await site.db.run('delete from maps where id = $1', [id])
  }
}

export async function untoss(site: Site, me: Me, which: string) {
  return site.db.tx(async (t) => {
    const m = await find(t, me.id, which, { lock: true, bin: true })
    needMap(seat(m, me.id), 'delete')
    // somebody else may have started on its place in the meantime
    const taken = m.spot && await t.one('select 1 from maps where group_id = $1 and spot = $2 and gone_at is null and id <> $3', [m.group_id, m.spot, m.id])
    await t.run('update maps set gone_at = null, spot = $2 where id = $1', [m.id, taken ? null : m.spot])
    return m.id as string
  })
}
