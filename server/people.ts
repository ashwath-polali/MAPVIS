import { randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Ask, Row } from './db.ts'
import { clear } from './files.ts'
import { cookie } from './http.ts'
import { broken, No } from './no.ts'
import type { Me, Site } from './site.ts'
import { sha256, token } from './vault.ts'

const DAYS = 60
const EASY = new Set('password password1 passwort 12345678 123456789 1234567890 11111111 00000000 88888888 87654321 abcd1234 abc12345 qwertyui qwerty123 qwertyuiop iloveyou sunshine princess football baseball basketball superman pokemon1 minecraft roblox123 panthers panther1 bonneylake letmein1 welcome1 trustno1 starwars whatever computer asdfghjk asdfasdf zxcvbnm1 1q2w3e4r mapvis123'.split(' '))

// ---- passwords ----

const crunch = (password: string, salt: Buffer, n: number, long = 32) => new Promise<Buffer>((done, fail) =>
  scrypt(password.normalize('NFKC'), salt, long, { N: n, r: 8, p: 1, maxmem: 256 * n * 8 }, (e, k) => (e ? fail(e) : done(k))))

export async function hash(password: string, n: number) {
  const salt = randomBytes(16)
  return `scrypt$${n}$${salt.toString('base64')}$${(await crunch(password, salt, n)).toString('base64')}`
}

async function fits(password: string, stored: string) {
  const [, n, salt, key] = stored.split('$'), want = Buffer.from(key, 'base64')
  return timingSafeEqual(await crunch(password, Buffer.from(salt, 'base64'), Number(n), want.length), want)
}

function good(password: unknown, nick: string): string {
  if (typeof password !== 'string' || password.length < 8) throw new No(422, 'password', 'A password needs 8 letters or more.')
  if (password.length > 200) throw new No(422, 'password', 'A password can have 200 letters at most.')
  const low = password.toLowerCase()
  if (EASY.has(low) || low === nick.toLowerCase() || /^(.)\1+$/.test(password)) throw new No(422, 'password', 'Everybody guesses that password first. Take another one.')
  return password
}

// four words and a number, easy to read out loud. it only works until he picks his own
const WORDS = 'acorn amber anchor apple arrow autumn badger bakery bamboo banjo barrel basket beacon beaver berry birch biscuit blanket blossom boat bonfire bridge brook bucket butter button cabin candle canoe canyon carrot castle cedar cherry chess cider clover coast comet copper coral cotton crane cricket crystal daisy desert dolphin dragon drum eagle ember falcon feather fern ferry fiddle forest fossil fox garden ginger glacier granite guitar hammer harbor hazel heron honey igloo island ivory jacket jungle kettle kite ladder lagoon lantern lemon lighthouse lily lizard magnet mango maple marble meadow melon mitten moss mountain nectar nutmeg oak ocean olive orchard otter owl paddle panda paper parrot peach pebble penguin pepper piano pillow pine planet plum pocket pond pumpkin puzzle quilt rabbit raven ribbon river robin rocket saddle sailor salmon sandal seal shell silver spruce squirrel starfish stone summer sunset swan tiger timber tulip tunnel turtle valley velvet violet violin walnut water whale willow window winter wizard wolf yarn zebra'.split(' ')
export const made = () => [...Array.from({ length: 4 }, () => WORDS[randomInt(WORDS.length)]), randomInt(10, 100)].join('-')

// ---- signing in ----

const NICK = /^[A-Za-z0-9][A-Za-z0-9_-]{1,19}$/

const WAIT = `make_interval(secs => case when tries < 3 then 0 else least(300, 4 * power(2, least(tries, 12) - 3)) end)`

/** a try at a password counts before it's looked at, so a hundred at once don't get past the wait */
async function attempt(site: Site, where: string, who: string, password: unknown): Promise<string | null> {
  const said = typeof password === 'string' ? password.slice(0, 200) : ''
  const u = await site.db.one(`update users set tries = tries + 1, tried_at = now() where ${where} and (tries < 3 or tried_at + ${WAIT} <= now()) returning id, pass`, [who])
  if (!u) {
    const w = await site.db.one(`select ceil(extract(epoch from tried_at + ${WAIT} - now()))::int wait from users where ${where}`, [who])
    if (w) {
      const wait = Math.max(1, w.wait)
      throw new No(429, 'wait', `That was wrong too often. Try again in ${wait < 60 ? `${wait} second${wait === 1 ? '' : 's'}` : `${Math.ceil(wait / 60)} minute${wait > 60 ? 's' : ''}`}.`, { wait })
    }
    // takes as long as with a name that's there
    await crunch(said, Buffer.alloc(16), site.work)
    return null
  }
  if (!(await fits(said, u.pass))) return null
  await site.db.run('update users set tries = 0, tried_at = null where id = $1', [u.id])
  return u.id
}

/** for things that can't be taken back somebody types his password again */
export async function sure(site: Site, me: Me, password: unknown) {
  if (typeof password !== 'string' || !password) throw new No(403, 'password', 'Type your password to do that.')
  if (!(await attempt(site, 'id = $1', me.id, password))) throw new No(403, 'password', "That's not your password.")
}

function rightNick(nick: unknown): string {
  if (typeof nick !== 'string') throw broken('The nickname has to be text.')
  const name = nick.trim()
  if (!NICK.test(name)) throw new No(422, 'nick', 'A nickname has 2 to 20 letters, and only letters, numbers, _ and - work.')
  return name
}

export async function signUp(site: Site, nick: unknown, password: unknown) {
  const name = rightNick(nick), pass = await hash(good(password, name), site.work)
  const u = await site.db.one('insert into users (nick, pass) values ($1, $2) on conflict (lower(nick)) do nothing returning id', [name, pass])
  if (!u) throw new No(409, 'nick', 'Somebody has that nickname already.')
  return u.id as string
}

export async function signIn(site: Site, nick: unknown, password: unknown) {
  const said = typeof nick === 'string' ? nick.trim() : '', id = await attempt(site, 'lower(nick) = lower($1)', NICK.test(said) ? said : '', password)
  // the same words for a name that isn't there and a password that's wrong
  if (!id) throw new No(401, 'wrong', "That nickname and password don't go together.")
  return id
}

// ---- the cookie ----

const name = (site: Site) => (site.hosted ? '__Host-mapvis' : 'mapvis')
const bake = (site: Site, value: string, seconds: number) => `${name(site)}=${value}; Path=/; Max-Age=${seconds}; HttpOnly; SameSite=Lax${site.hosted ? '; Secure' : ''}`

export async function letIn(site: Site, res: ServerResponse, user: string) {
  const t = token()
  // the ones that are over go at the same time, so nothing has to clean up on a timer
  await site.db.run('with old as (delete from sessions where user_id = $2 and ends_at < now()) insert into sessions (token, user_id, ends_at) values ($1, $2, now() + make_interval(days => $3))', [sha256(t), user, DAYS])
  res.setHeader('Set-Cookie', bake(site, t, DAYS * 86400))
}

export async function letOut(site: Site, req: IncomingMessage, res: ServerResponse) {
  const t = cookie(req, name(site))
  if (t) await site.db.run('delete from sessions where token = $1', [sha256(t)])
  forget(site, res)
}
export const forget = (site: Site, res: ServerResponse) => { res.setHeader('Set-Cookie', bake(site, '', 0)) }

const ME = `u.id, u.nick, u.new_pass, u.paint_key is not null has_key, u.made_at, g.id home_id, g.name home_name, (select nick from users where id = g.owner_id) home_owner`
const me = (u: Row): Me => ({ id: u.id, nick: u.nick, newPassword: u.new_pass, hasKey: u.has_key, home: u.home_id ? { id: u.home_id, name: u.home_name, owner: u.home_owner } : null, at: new Date(u.made_at).toISOString() })

export async function who(site: Site, req: IncomingMessage): Promise<Me | null> {
  const t = cookie(req, name(site))
  if (!/^[\w-]{43}$/.test(t)) return null
  const u = await site.db.one(`select ${ME}, s.ends_at < now() + interval '30 days' half from sessions s join users u on u.id = s.user_id left join groups g on g.id = u.home_id where s.token = $1 and s.ends_at > now()`, [sha256(t)])
  if (!u) return null
  if (u.half) await site.db.run('update sessions set ends_at = now() + make_interval(days => $2) where token = $1', [sha256(t), DAYS])
  return me(u)
}

export async function again(t: Ask, id: string): Promise<Me> {
  return me((await t.one(`select ${ME} from users u left join groups g on g.id = u.home_id where u.id = $1`, [id]))!)
}

// ---- the account ----

export async function newPassword(site: Site, req: IncomingMessage, me: Me, now: unknown, next: unknown) {
  await sure(site, me, now)
  const pass = await hash(good(next, me.nick), site.work)
  if (next === now) throw new No(422, 'password', "That's the one you have already.")
  await site.db.tx(async (t) => {
    await t.run('update users set pass = $2, new_pass = false where id = $1', [me.id, pass])
    // whoever knew the old one is out, on every other computer
    await t.run('delete from sessions where user_id = $1 and token <> $2', [me.id, sha256(cookie(req, name(site)))])
    await t.run('delete from keys where user_id = $1', [me.id])
  })
  return again(site.db, me.id)
}

/** he signs in with the new one from now on. the islands and the groups know him by his number, so nothing else changes */
export async function newNick(site: Site, me: Me, nick: unknown) {
  const next = rightNick(nick)
  if (await site.db.one('select 1 from users where lower(nick) = lower($1) and id <> $2', [next, me.id])) throw new No(409, 'nick', 'Somebody has that nickname already.')
  await site.db.run('update users set nick = $2 where id = $1', [me.id, next])
  return again(site.db, me.id)
}

/** out on every computer, and play.py has to ask again too */
export async function letOutEverywhere(site: Site, me: Me, res: ServerResponse) {
  await site.db.tx(async (t) => { for (const from of ['sessions', 'keys']) await t.run(`delete from ${from} where user_id = $1`, [me.id]) })
  forget(site, res)
}

export function pixelLabKey(v: unknown): string | null {
  if (v === null) return null
  if (typeof v !== 'string' || !/^[\w-]{20,200}$/.test(v.trim())) throw new No(422, 'key', "That doesn't look like a key from PixelLab.")
  return v.trim()
}

export async function ownKey(site: Site, me: Me, key: unknown) {
  const k = pixelLabKey(key)
  await site.db.run('update users set paint_key = $2, paint_style = null where id = $1', [me.id, k && site.vault.seal(k, `user ${me.id}`)])
  return again(site.db, me.id)
}

/** the account and everything in it. what he built in a group stays there without his name */
export async function deleteMe(site: Site, me: Me, password: unknown) {
  await sure(site, me, password)
  await site.db.tx(async (t) => {
    // whatever he's starting right now gets finished first and goes along with him, and nothing new of his comes in
    await t.run('select 1 from users where id = $1 for update', [me.id])
    const owned = await t.many("select g.id, g.name, exists(select 1 from members m where m.group_id = g.id and m.role <> 'asked') others from groups g where g.owner_id = $1 for update of g", [me.id])
    const full = owned.find((g) => g.others)
    if (full) throw new No(409, 'owner', `You own ${full.name}, and there are other people in it. Hand it to one of them first.`, { group: { id: full.id, name: full.name } })
    const mine = owned.map((g) => g.id)
    const maps = await t.many('select id from maps where user_id = $1 or group_id = any($2::uuid[])', [me.id, mine])
    const things = await t.many('select id from things where user_id = $1 or group_id = any($2::uuid[])', [me.id, mine])
    if (mine.length) await t.run('delete from groups where id = any($1::uuid[])', [mine])
    await t.run('delete from stored where who = $1', [me.id])
    // a folder he made for a group belongs to the group
    await t.run('update folders f set user_id = g.owner_id from groups g where g.id = f.group_id and f.user_id = $1', [me.id])
    await t.run('delete from users where id = $1', [me.id])
    // before it counts, so when the storage doesn't answer he can try again and nothing stays behind
    await clear(site.files, [...maps.map((m) => `maps/${m.id}/`), ...things.map((m) => `things/${m.id}/`)])
  })
}
