import { randomInt } from 'node:crypto'
import { cards, type Card, type Person } from './cards.ts'
import type { Ask, Row } from './db.ts'
import { clear } from './files.ts'
import { foldersOf, ownOf, type Folder, type Game, type Kit, type Own } from './home.ts'
import { lighthouse, type Lighthouse } from './lighthouse.ts'
import { groupFor, oceanOf } from './maps.ts'
import { mayGroup, type Role } from './may.ts'
import { MONTH, PAID } from './money.ts'
import { list, listed, type FileInfo } from './names.ts'
import { broken, id, line, missing, No } from './no.ts'
import { hash, made, pixelLabKey, sure } from './people.ts'
import type { Me, Site } from './site.ts'
import { sha256, token } from './vault.ts'

const MOST_PEOPLE = 300
const MOST_GROUPS = 30

export interface Member extends Person { role: Role; since: string; /** what he's working on right now, so not what lies finished in the game */ maps: { id: string; slug: string; title: string }[] }
/** until is null when it works until the owner turns it off. role is what somebody may do who comes in with it */
export interface Link { on: boolean; code: string; until: string | null; role: 'member' | 'viewer' }
export interface Group {
  id: string; name: string; about: string; role: Role; may: string[]; owner: Person
  people: Member[]
  /** who wants to join, only for the owner */
  asking: (Person & { at: string })[]
  link: Link | null
  /** a program has a key to get the maps with */
  program: boolean
  /** when it last got them with that key */
  fetched: string | null
  painting: { most: number; used: number; left: number; hasKey: boolean; maps: { id: string | null; title: string; used: number }[] }
  maps: Card[]
  /** places on its ocean that nobody builds yet */
  free: number
  folders: Folder[]
  kit: Kit
  /** what its maps are for. the code is what somebody needs to get into it */
  game: Game | null
}

/** a link that's over is off */
const linkOf = (g: Row): Link => ({ on: !!g.link_on && (!g.link_until || +new Date(g.link_until) > Date.now()), code: g.code, until: g.link_until && new Date(g.link_until).toISOString(), role: g.link_role })
/** how many days a link can work. 0 is until he turns it off */
const DAYS = [0, 1, 7, 30]

const code = () => Array.from({ length: 12 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[randomInt(31)]).join('')

export async function group(site: Site, me: Me, which: string): Promise<Group> {
  const g = await groupFor(site.db, me.id, which, 'see', false), boss = g.role === 'owner'
  const maps = await cards(site, site.db, me.id, 'm.group_id = $2 and m.gone_at is null', [g.id])
  const all = await site.db.many(`select u.id, u.nick, x.role, x.at from (select owner_id user_id, 'owner' role, made_at at from groups where id = $1 union all select user_id, role, at from members where group_id = $1) x join users u on u.id = x.user_id order by array_position(array['owner', 'helper', 'member', 'viewer'], x.role), lower(u.nick)`, [g.id])
  const spent = await site.db.many(`select p.map_id id, coalesce(m.title, 'An island that is gone') title, sum(p.cost)::float8 used from paintings p left join maps m on m.id = p.map_id where p.group_id = $1 and p.${PAID} and p.${MONTH} group by 1, 2 order by 3 desc`, [g.id])
  const used = spent.reduce((n, s) => n + s.used, 0), taken = new Set(maps.map((m) => m.spot))
  return {
    id: g.id, name: g.name, about: g.about, role: g.role, may: mayGroup(g.role), owner: all.filter((p) => p.role === 'owner').map(({ id, nick }) => ({ id, nick }))[0],
    people: all.filter((p) => p.role !== 'asked').map((p) => ({
      id: p.id, nick: p.nick, role: p.role, since: new Date(p.at).toISOString(), maps: maps.filter((m) => m.works && m.people.some((b) => b.id === p.id)).map(({ id, slug, title }) => ({ id, slug, title })),
    })),
    asking: boss ? all.filter((p) => p.role === 'asked').map((p) => ({ id: p.id, nick: p.nick, at: new Date(p.at).toISOString() })) : [],
    link: boss ? linkOf(g) : null, program: !!g.game_key, fetched: g.game_at && new Date(g.game_at).toISOString(),
    painting: { most: g.most, used, left: Math.max(0, g.most - used), hasKey: !!g.paint_key, maps: spent as Group['painting']['maps'] },
    maps, free: (await oceanOf(site.db, g.id)).places.filter((p) => p.who === 'free' && !taken.has(p.id)).length,
    folders: await foldersOf(site.db, me.id, g.id), kit: g.kit, game: g.game ?? null,
  }
}

export async function start(site: Site, me: Me, b: Row): Promise<string> {
  const name = line(b.name, 60, 'The name', true), about = line(b.about, 400, 'What it is'), { kit, game } = setUp(b, { kit: 'plain', game: null })
  return site.db.tx(async (t) => {
    // two at once wait for each other here
    await t.run('select 1 from users where id = $1 for update', [me.id])
    const n = (await t.one('select count(*)::int n from groups where owner_id = $1', [me.id]))!.n
    if (n >= MOST_GROUPS) throw new No(409, 'full', `You own ${n} groups already, and that is the most.`)
    return (await t.one('insert into groups (name, about, owner_id, code, kit, game) values ($1, $2, $3, $4, $5, $6::jsonb) returning id', [name, about, me.id, code(), kit, game && JSON.stringify(game)]))!.id as string
  })
}

export async function change(site: Site, me: Me, which: string, b: Row) {
  await site.db.tx(async (t) => {
    const g = await groupFor(t, me.id, which, 'name')
    const most = b.most === undefined ? g.most : b.most, { kit, game } = setUp(b, { kit: g.kit, game: g.game ?? null })
    if (!Number.isInteger(most) || most < 0 || most > 100_000) throw new No(422, 'most', 'How much painting a group has is a number from 0 to 100000.')
    await t.run('update groups set name = $2, about = $3, most = $4, kit = $5, game = $6::jsonb where id = $1', [g.id, b.name === undefined ? g.name : line(b.name, 60, 'The name', true), b.about === undefined ? g.about : line(b.about, 400, 'What it is'), most, kit, game && JSON.stringify(game)])
  })
}

/** what somebody said about what the maps are for, and what it was where he said nothing */
function setUp(b: Row, was: { kit: Kit; game: Game | null }): { kit: Kit; game: Game | null } {
  const kit = b.kit === undefined ? was.kit : b.kit
  if (kit !== 'plain' && kit !== 'ocean') throw broken("kit has to be 'plain' or 'ocean'.")
  return { kit, game: b.game === undefined ? was.game : connected(b.game) }
}

/** what the maps are connected to. an address without https in front of it is one too, but nothing that runs when somebody presses Open */
function connected(v: unknown): Game | null {
  if (v === null) return null
  const b = Object(v) as Row, at = (v: unknown, what: string) => {
    const s = line(v, 300, what)
    if (!s) return ''
    const full = /^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : `${/^(localhost|127\.0\.0\.1)([:/]|$)/i.test(s) ? 'http' : 'https'}://${s}`
    let url: URL | null = null
    try { url = new URL(full) } catch { /* it isn't one */ }
    if (!url || !/^https?:$/.test(url.protocol) || /\s/.test(s) || !(url.hostname.includes('.') || url.hostname === 'localhost')) throw new No(422, 'address', `${what} doesn't look like an address on the internet.`)
    return full
  }
  return { name: line(b.name, 60, 'The name', true), url: at(b.url, 'The address'), code: at(b.code, 'Where the code is') }
}

/** the same for his own maps, because nobody needs a group to make them for a game */
export async function changeOwn(site: Site, me: Me, b: Row): Promise<Own> {
  return site.db.tx(async (t) => {
    await t.run('select 1 from users where id = $1 for update', [me.id])
    const was = await ownOf(t, me.id), { kit, game } = setUp(b, was)
    await t.run('update users set kit = $2, game = $3::jsonb where id = $1', [me.id, kit, game && JSON.stringify(game)])
    return { ...was, kit, game }
  })
}

/** a key for his own maps. the one for a group is another one, so a program never gets more than it should */
export async function ownProgramKey(site: Site, me: Me): Promise<string> {
  const key = token()
  await site.db.run('update users set game_key = $2, game_at = null where id = $1', [me.id, sha256(key)])
  return key
}

/** a new key for the program that takes the maps out of here. it's shown once, and the one from before stops working */
export async function programKey(site: Site, me: Me, which: string): Promise<string> {
  const key = token(), was = await site.db.tx(async (t) => {
    const g = await groupFor(t, me.id, which, 'name')
    await t.run('update groups set game_key = $2, game_at = null where id = $1', [g.id, sha256(key)])
    return g.game_key as string | null
  })
  site.newKey?.(was, key)
  return key
}

export async function groupKey(site: Site, me: Me, which: string, key: unknown) {
  const k = pixelLabKey(key)
  await site.db.tx(async (t) => {
    const g = await groupFor(t, me.id, which, 'money')
    await t.run('update groups set paint_key = $2, paint_style = null where id = $1', [g.id, k && site.vault.seal(k, `group ${g.id}`)])
  })
}

// ---- coming in ----

/** turns it on or off, says how long it works from now on and what people may do who come in with it, or makes a fresh one. one that got turned on again starts over with a week */
export async function link(site: Site, me: Me, which: string, b: Row): Promise<Link> {
  if (b.days !== undefined && !DAYS.includes(b.days)) throw broken('days has to be 0, 1, 7 or 30.')
  if (b.role !== undefined && b.role !== 'member' && b.role !== 'viewer') throw broken("role has to be 'member' or 'viewer'.")
  return site.db.tx(async (t) => {
    const g = await groupFor(t, me.id, which, 'link'), was = linkOf(g), on = b.on === undefined ? was.on : !!b.on
    const days = b.days ?? (on && !was.on ? 7 : undefined), until = days === undefined ? g.link_until : days ? new Date(Date.now() + days * 86_400_000).toISOString() : null
    return linkOf((await t.one('update groups set link_on = $2, code = $3, link_until = $4, link_role = $5 where id = $1 returning link_on, code, link_until, link_role', [g.id, on, b.fresh ? code() : g.code, until, b.role ?? g.link_role]))!)
  })
}

const BY_LINK = `select g.id, g.name, g.about, g.owner_id, g.link_role, u.nick owner, (select role from members where group_id = g.id and user_id = $2) as role from groups g join users u on u.id = g.owner_id where g.code = $1 and g.link_on and (g.link_until is null or g.link_until > now())`

/** what somebody sees who opened the link. a link that's off looks like one that was never there */
export async function invited(site: Site, me: Me | null, link: string) {
  const g = await site.db.one(BY_LINK, [String(link).slice(0, 40), me?.id ?? null])
  if (!g) throw missing('That group')
  return { group: { id: g.id, name: g.name, about: g.about, owner: g.owner }, role: me && g.owner_id === me.id ? 'owner' : g.role, as: g.link_role as Link['role'] }
}

/** whoever has the link is in, and may do what the owner picked for it. somebody who's in already stays what he is */
export async function join(site: Site, me: Me, link: string) {
  return site.db.tx(async (t) => {
    const first = await t.one('select id from groups where code = $1 and link_on for update', [String(link).slice(0, 40)]), g = first && await t.one(BY_LINK, [String(link).slice(0, 40), me.id])
    if (!g) throw missing('That group')
    if (g.owner_id === me.id) return { role: 'owner' }
    if (g.role && g.role !== 'asked') return { role: g.role as string }
    if ((await t.one('select count(*)::int n from members where user_id = $1', [me.id]))!.n >= MOST_GROUPS) throw new No(409, 'full', `You're in ${MOST_GROUPS} groups already, and that is the most.`)
    if ((await t.one('select count(*)::int n from members where group_id = $1', [g.id]))!.n >= MOST_PEOPLE) throw new No(409, 'full', 'This group is full.')
    await t.run('insert into members (group_id, user_id, role) values ($1, $2, $3) on conflict (group_id, user_id) do update set role = excluded.role, at = now()', [g.id, me.id, g.link_role])
    await t.run('update users set home_id = $2 where id = $1 and home_id is null', [me.id, g.id])
    return { role: g.link_role as string }
  })
}

// ---- the people in it ----

async function inIt(t: Ask, g: Row, who: string): Promise<{ id: string; nick: string; role: string; home_id: string | null }> {
  const p = await t.one('select u.id, u.nick, x.role, u.home_id from members x join users u on u.id = x.user_id where x.group_id = $1 and x.user_id = $2', [g.id, id(who, 'That person')])
  if (!p) throw missing('That person')
  return p as { id: string; nick: string; role: string; home_id: string | null }
}

/** what somebody may do from now on. it's also the yes to somebody who asked before links let people right in */
export async function role(site: Site, me: Me, which: string, who: string, b: Row) {
  if (!['viewer', 'member', 'helper'].includes(b.role)) throw broken("role has to be 'viewer', 'member' or 'helper'.")
  await site.db.tx(async (t) => {
    const g = await groupFor(t, me.id, which, 'people'), p = await inIt(t, g, who)
    await t.run(`update members set role = $3, at = case when role = 'asked' then now() else at end where group_id = $1 and user_id = $2`, [g.id, p.id, b.role])
    // whoever can only look from now on doesn't keep the others from building
    if (b.role === 'viewer') await t.run('update maps set hand_id = null where group_id = $1 and hand_id = $2', [g.id, p.id])
    // the first group that lets him in is where he gets a new password when he forgets his
    if (p.role === 'asked') await t.run('update users set home_id = $2 where id = $1 and home_id is null', [p.id, g.id])
  })
}

/** a no to somebody who asked, taking somebody out, and leaving. what he built stays with the group */
export async function out(site: Site, me: Me, which: string, who: string): Promise<boolean> {
  return site.db.tx(async (t) => {
    const mine = id(who, 'That person') === me.id
    if (mine) {
      // somebody who only asked can take that back too
      const asked = await t.run("delete from members where group_id = $1 and user_id = $2 and role = 'asked'", [id(which, 'That group'), me.id])
      if (asked) return true
    }
    const g = await groupFor(t, me.id, which, mine ? 'leave' : 'people'), p = await inIt(t, g, who)
    await t.run('delete from members where group_id = $1 and user_id = $2', [g.id, p.id])
    await t.run('delete from builders b using maps m where m.id = b.map_id and m.group_id = $1 and b.user_id = $2', [g.id, p.id])
    await t.run('update maps set hand_id = null where group_id = $1 and hand_id = $2', [g.id, p.id])
    await t.run('update users set home_id = null where id = $1 and home_id = $2', [p.id, g.id])
    // or he'd be back a second later, because he still has the link
    if (!mine && p.role !== 'asked') await t.run('update groups set code = $2 where id = $1', [g.id, code()])
    return mine
  })
}

/** a new password for a member who forgot his. it's shown once, and he has to pick his own with it */
export async function passwordFor(site: Site, me: Me, which: string, who: string, own: unknown): Promise<string> {
  await groupFor(site.db, me.id, which, 'people', false)
  await sure(site, me, own)
  const fresh = made(), pass = await hash(fresh, site.work)
  await site.db.tx(async (t) => {
    const g = await groupFor(t, me.id, which, 'people'), p = await inIt(t, g, who)
    // or somebody could open a link, get let in, and lose his account to a group he hardly knows
    if (p.role === 'asked' || p.home_id !== g.id) throw new No(403, 'not yours', `${p.nick} was in another group first, so only the owner of that one can do it.`)
    if (await t.one("select 1 from groups where owner_id = $1 union all select 1 from members where user_id = $1 and role = 'helper' and group_id <> $2", [p.id, g.id])) throw new No(403, 'not yours', `${p.nick} runs another group too, so nobody else can change that password.`)
    await t.run('update users set pass = $2, new_pass = true, tries = 0, tried_at = null where id = $1', [p.id, pass])
    await t.run('delete from sessions where user_id = $1', [p.id])
    await t.run('delete from keys where user_id = $1', [p.id])
  })
  return fresh
}

export async function handOver(site: Site, me: Me, which: string, b: Row) {
  await groupFor(site.db, me.id, which, 'hand over', false)
  await sure(site, me, b.password)
  await site.db.tx(async (t) => {
    const g = await groupFor(t, me.id, which, 'hand over'), p = await inIt(t, g, String(b.person))
    if (p.role === 'asked') throw new No(422, 'person', `Let ${p.nick} in first.`)
    await t.run('delete from members where group_id = $1 and user_id = $2', [g.id, p.id])
    await t.run('update groups set owner_id = $2 where id = $1', [g.id, p.id])
    await t.run("insert into members (group_id, user_id, role) values ($1, $2, 'helper')", [g.id, me.id])
    await t.run('update users set home_id = null where id = $1 and home_id = $2', [p.id, g.id])
  })
}

export async function close(site: Site, me: Me, which: string, password: unknown) {
  await groupFor(site.db, me.id, which, 'delete', false)
  await sure(site, me, password)
  await site.db.tx(async (t) => {
    const g = await groupFor(t, me.id, which, 'delete')
    if (await t.one("select 1 from members where group_id = $1 and role <> 'asked'", [g.id])) throw new No(409, 'people', 'There are other people in it. Hand it to one of them, or take them out first.')
    const maps = await t.many('select id from maps where group_id = $1', [g.id]), things = await t.many('select id from things where group_id = $1', [g.id])
    await t.run('delete from groups where id = $1', [g.id])
    await clear(site.files, [...maps.map((m) => `maps/${m.id}/`), ...things.map((m) => `things/${m.id}/`)])
  })
}

// ---- its ocean ----

export interface Place { id: string; name: string; kind: string; water: string; x: number; y: number; about: string; who: string; /** how many school years people come back there. a class comes up as often as somebody can take it */ years?: number; free: boolean; map: { id: string; slug: string; title: string; live: number | null; people: Person[]; /** its painting, or what the page can draw one from */ files: Record<string, FileInfo> } | null }

/** first is there when everybody of this group builds the lighthouse before his first own island, and lighthouse says how far the one who asks is */
export async function ocean(site: Site, me: Me, which: string): Promise<{ first?: 'lighthouse'; lighthouse?: Lighthouse | null; waters: Row[]; places: Place[] }> {
  const g = await groupFor(site.db, me.id, which, 'see', false), maps = await cards(site, site.db, me.id, 'm.group_id = $2 and m.spot is not null and m.gone_at is null', [g.id])
  const by = new Map(maps.map((m) => [m.spot, m])), { first, waters, places } = await oceanOf(site.db, g.id)
  // the painting of every island, or what the page can draw one from. so nobody has to ask for all the maps one after the other
  const seen = new Map((await site.db.many(`select id, files->'map/scene.png' scene, files->'small.webp' small, files->'plan.json' plan from maps where group_id = $1 and spot is not null and gone_at is null`, [g.id]))
    .map((m) => [m.id, listed(site, `maps/${m.id}`, m.scene ? { 'map/scene.png': m.scene } : { ...(m.small && { 'small.webp': m.small }), ...(m.plan && { 'plan.json': m.plan }) })]))
  return {
    ...(first && { first, lighthouse: lighthouse((await site.db.one('select lighthouse from users where id = $1', [me.id]))!.lighthouse) }),
    waters, places: places.map((p) => {
      const m = by.get(p.id)
      return { ...p, free: p.who === 'free' && !m, map: m ? { id: m.id, slug: m.slug, title: m.title, live: m.live, people: m.people, files: seen.get(m.id) ?? {} } : null } as Place
    }),
  }
}

/** the places.json of the islands repo, looked at line by line */
export async function setOcean(site: Site, me: Me, which: string, b: Row): Promise<number> {
  const num = (n: unknown) => { if (typeof n !== 'number' || !Number.isFinite(n)) throw broken('Every place needs an x and a y.'); return n }
  const years = (n: unknown) => { if (![1, 2, 3, 4].includes(n as number)) throw broken('The years of a place are a number from 1 to 4.'); return n }
  const seen = new Set<string>(), key = (v: unknown) => {
    const k = line(v, 60, 'The id of a place', true)
    if (!/^[a-z0-9][a-z0-9-]*$/.test(k) || seen.has(k)) throw new No(422, 'places', `${k} is in there twice, or it can't be the id of a place.`)
    seen.add(k)
    return k
  }
  const all = list(b.places, 500, 'The places').map((p) => ({
    id: key(p?.id), name: line(p.name, 80, 'The name of a place', true), kind: line(p.kind, 40, 'The kind'), water: line(p.water, 60, 'The water'), x: num(p.x), y: num(p.y), about: line(p.about, 600, 'About'), who: line(p.who, 40, 'Who builds it') || 'free',
    ...(p.years !== undefined && { years: years(p.years) }),
  }))
  const waters = list(b.waters ?? [], 100, 'The waters').map((w) => ({ id: line(w?.id, 60, 'The id of a water', true), name: line(w.name, 80, 'The name of a water', true), x: num(w.x), y: num(w.y) }))
  await site.db.tx(async (t) => {
    const g = await groupFor(t, me.id, which, 'places')
    await t.run('update groups set places = $2::jsonb where id = $1', [g.id, JSON.stringify({ ...(b.first === 'lighthouse' && { first: b.first }), waters, places: all })])
  })
  return all.length
}
