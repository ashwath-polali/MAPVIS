import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { back, backups } from '../../server/backup.ts'
import { here, there, type Db } from '../../server/db.ts'
import { bucket, patient, type Files } from '../../server/files.ts'
import { down, up } from '../../server/move.ts'
import { look } from '../../server/newer.ts'
import { night, nightly, nights, staying } from '../../server/night.ts'
import { pour, still, sums, take } from '../../server/rows.ts'
import { start } from '../../server/start.ts'
import { sha256, vault } from '../../server/vault.ts'
import { finished, open, PASSWORD, people, SPOTS, storageHere } from './helper.ts'

// the way from this laptop onto the internet and back down again
vi.setConfig({ testTimeout: 240_000, hookTimeout: 120_000 })

const top = mkdtempSync(path.join(tmpdir(), 'mapvis-online-'))
afterAll(() => rmSync(top, { recursive: true, force: true }))
const s3 = storageHere(), DAY = 86_400_000
/** somebody else's things in the same storage. nothing in here may ever touch them */
const THEIRS = ['maps/hub/scene.png', 'publish/hub/v3/scene.png', 'ui/ship.png']
const quiet = () => {}

/** a folder like MAPVIS-data with an island in it that went through everything, and an empty database for the internet */
async function laptop(name: string) {
  const folder = path.join(top, name), secret = randomBytes(32).toString('base64')
  mkdirSync(folder)
  writeFileSync(path.join(folder, 'secret'), secret)
  const site = await start({ MAPVIS_DATA: folder }), w = await open({ db: site.db, files: site.files, vault: site.vault }), p = await people(w, name.slice(0, 6))
  const { id, slug } = (await p.member.ask('POST', '/api/maps', { title: `Island ${name}`, group: p.group })).body.map
  expect((await p.member.ask('POST', `/api/maps/${id}/save`, { base: 1, files: finished(), spots: SPOTS })).status).toBe(200)
  const r = (await p.member.ask('POST', `/api/maps/${id}/ask`, { what: 'game' })).body.review
  expect((await p.owner.ask('POST', `/api/reviews/${r.id}/answer`, { answer: 'yes', words: 'näice 🐼 "ok"\n\ttab \\ back' })).status).toBe(200)
  // two tables that point at each other, a folder in a folder, a painting, a list of ids and a number with a point
  await site.db.run('update users set home_id = $2, paint_key = $3, lighthouse = $4::jsonb where id = $1', [p.owner.id, p.group, site.vault.seal('a painting key', p.owner.id), '{"done":3,"of":12}'])
  const f = (await site.db.one('insert into folders (user_id, name, maps) values ($1, $2, $3::uuid[]) returning id', [p.owner.id, 'one', [id]]))!.id
  await site.db.run('insert into folders (user_id, name, parent) values ($1, $2, $3)', [p.owner.id, 'two', f])
  await site.db.run("insert into paintings (group_id, user_id, map_id, what, cost, state, parts) values ($1, $2, $3, 'cover', 12.34, 'done', '[{\"part\":\"painting\"}]')", [p.group, p.owner.id, id])
  await site.files.put('style/place.png', Buffer.from('style'))
  await site.files.put('show/band.webp', Buffer.from('show'))
  const before = await still(site.db, sums)
  await w.close()
  const online = await here(), files = bucket({ ...s3.at(), prefix: `${name}/` })
  const env = { DATABASE_URL: 'made up', S3_ENDPOINT: s3.at().endpoint, S3_BUCKET: 'mapvis', S3_ACCESS_KEY_ID: 'made-up-id', S3_SECRET_ACCESS_KEY: 'made-up-secret', S3_PREFIX: `${name}/`, MAPVIS_SECRET: secret }
  // the moves close the database when they're done, and this one has to live on
  const opens = async (): Promise<Db> => ({ ...online, close: async () => {} })
  return { folder, secret, before, online, files, env, opens, id, slug, owner: p.owner, maker: p.member }
}

/** the storage and the database the way a server on the internet has them */
const hosted = (l: { online: Db; files: Files; secret: string }) => open({ db: l.online, files: staying(l.files), vault: vault(l.secret), hosted: true, night: { files: l.files, word: 'the word', say: quiet } })

describe('onto the internet', () => {
  it('goes everything, down to the last letter, and the second time there is nothing left to do', async () => {
    for (const k of THEIRS) s3.kept.set(k, Buffer.from('theirs'))
    const l = await laptop('moves'), said: string[] = []
    expect(await up(l.env, l.folder, false, (s) => said.push(s), l.opens)).toBe(true)
    expect(await still(l.online, sums)).toEqual(l.before)
    expect(said.join('\n')).toContain('Both sides are the same')
    // and it's built like a new one
    const a = await look(l.online), b = await here(), c = await look(b)
    for (const k of ['columns', 'rules', 'lists'] as const) expect([...a[k]].sort()).toEqual([...c[k]].sort())
    await b.close()
    const puts = s3.seen.filter((x) => x.startsWith('PUT')).length
    expect(await up(l.env, l.folder, false, quiet, l.opens)).toBe(true)
    // only the pictures that aren't called after what's in them go again
    expect(s3.seen.filter((x) => x.startsWith('PUT')).length).toBe(puts + 2)
    for (const k of THEIRS) expect(s3.kept.get(k)!.toString()).toBe('theirs')
    // his password, his painting key and his pictures work up there
    const w = await hosted(l)
    try {
      const me = w.nobody()
      expect((await me.ask('POST', '/api/signin', { nick: l.owner.nick, password: PASSWORD })).status).toBe(200)
      const map = (await me.ask('GET', `/api/maps/${l.slug}`)).body.map
      expect((await me.ask('GET', map.files['map/scene.png'].url)).bytes.equals(Buffer.from(finished()['map/scene.png'].b64, 'base64'))).toBe(true)
      const row = await l.online.one('select paint_key from users where id = $1', [l.owner.id])
      expect(w.site.vault.open(row!.paint_key, l.owner.id)).toBe('a painting key')
    } finally { await w.close() }
  })

  it('goes on after it broke off, and a hiccup of the storage is nothing', async () => {
    const l = await laptop('breaks')
    // it stops in the middle of the files, because the storage says no for good
    const stops = async () => { const db = await l.opens(); return { ...db, tx: async (work: Parameters<Db['tx']>[0]) => { const got = await db.tx(work); s3.hiccup(1000, 403); return got } } as Db }
    await expect(up(l.env, l.folder, false, quiet, stops)).rejects.toThrow()
    s3.hiccup(0)
    // not one row is there as long as the files aren't
    expect((await still(l.online, sums)).get('users')?.n).toBe(0)
    s3.hiccup(3)
    expect(await up(l.env, l.folder, false, quiet, l.opens)).toBe(true)
    expect(await still(l.online, sums)).toEqual(l.before)
    await l.online.close()
  })

  it('never goes over people who are there already, unless somebody says so', async () => {
    const l = await laptop('people')
    await up(l.env, l.folder, false, quiet, l.opens)
    await l.online.run("insert into users (nick, pass) values ('new-one', 'x')")
    const was = await still(l.online, sums)
    await expect(up(l.env, l.folder, false, quiet, l.opens)).rejects.toThrow(/8 people .* replace/)
    expect(await still(l.online, sums)).toEqual(was)
    expect(await up(l.env, l.folder, true, quiet, l.opens)).toBe(true)
    expect(await still(l.online, sums)).toEqual(l.before)
    // what was there before is in a backup
    const [name] = await nights(l.files), to = path.join(top, 'people-down')
    await down(l.env, to, name, quiet, l.opens)
    const again = path.join(top, 'people-again')
    await back(again, path.join(to, 'backups', backups(to)[0]))
    const site = await start({ MAPVIS_DATA: again })
    expect(await still(site.db, sums)).toEqual(was)
    await site.db.close()
    // and that folder goes up again, so a night from last week can take the place of what's online
    expect(await up(l.env, again, true, quiet, l.opens)).toBe(true)
    expect(await still(l.online, sums)).toEqual(was)
    // a database that belongs to something else stays alone, and so does a folder with another secret
    await l.online.run('create table cookies (a int)')
    await expect(up(l.env, l.folder, true, quiet, l.opens)).rejects.toThrow(/cookies/)
    await expect(up({ ...l.env, MAPVIS_SECRET: 'x' }, l.folder, true, quiet, l.opens)).rejects.toThrow(/MAPVIS_SECRET/)
    await expect(up({ S3_BUCKET: 'x' }, l.folder, true, quiet, l.opens)).rejects.toThrow(/DATABASE_URL, S3_ENDPOINT, S3_ACCESS_KEY_ID/)
    await l.online.close()
  })
})

describe('back down', () => {
  it('comes a whole backup, and it opens in an empty folder', async () => {
    const l = await laptop('down')
    await up(l.env, l.folder, false, quiet, l.opens)
    // somebody worked on it online
    const w = await hosted(l), me = w.nobody()
    await me.ask('POST', '/api/signin', { nick: l.maker.nick, password: PASSWORD })
    const map = (await me.ask('GET', `/api/maps/${l.slug}`)).body.map
    expect((await me.ask('POST', `/api/maps/${l.id}/save`, { base: map.rev, files: { 'paint.txt': 'only online' } })).status).toBe(200)
    const to = path.join(top, 'down-to'), got = await down(l.env, to, null, quiet, l.opens), was = await still(l.online, sums)
    expect(got.lost).toEqual([])
    const again = path.join(top, 'down-again'), did = await back(again, path.join(to, 'backups', got.name))
    expect(did).toMatchObject({ maps: 1, people: 7, lost: [], before: null })
    expect(readFileSync(path.join(again, 'secret'), 'utf8')).toBe(l.secret)
    for (const f of ['style/place.png', 'show/band.webp']) expect(existsSync(path.join(again, 'files', f))).toBe(true)
    const site = await start({ MAPVIS_DATA: again }), files = (await site.db.one('select files from maps where id = $1', [l.id]))!.files
    expect(await still(site.db, sums)).toEqual(was)
    expect((await site.files.get(`maps/${l.id}/${files['paint.txt'][0]}`))!.toString()).toBe('only online')
    await site.db.close()
    // the second one only brings what's new
    const gets = s3.seen.filter((x) => x.startsWith('GET /mapvis/down/maps')).length
    await down(l.env, to, null, quiet, l.opens)
    expect(s3.seen.filter((x) => x.startsWith('GET /mapvis/down/maps')).length).toBe(gets)
    await w.close()
  })
})

describe('every night', () => {
  it('all rows go into the storage, and only the last fourteen stay', async () => {
    const l = await laptop('night')
    await up(l.env, l.folder, false, quiet, l.opens)
    const w = await hosted(l)
    try {
      const ask = (word?: string) => w.nobody().ask('GET', '/api/backup', undefined, word ? { authorization: word } : {})
      for (const no of [undefined, 'Bearer', 'Bearer wrong', 'the word', 'Bearer the word again']) expect([no, (await ask(no)).status]).toEqual([no, 404])
      expect(await nights(l.files)).toEqual([])
      expect((await ask('Bearer the word')).status).toBe(200)
      expect((await nights(l.files)).length).toBe(1)
      // the host can ask twice
      await ask('Bearer the word')
      expect((await nights(l.files)).length).toBe(1)
      for (let d = 1; d <= 16; d++) await nightly(w.site, new Date(Date.now() + d * DAY))
      expect((await nights(l.files)).length).toBe(14)
      expect([...s3.kept.keys()].filter((k) => k.startsWith('night/backups/')).length).toBe(28)
      for (const k of THEIRS) expect(s3.kept.get(k)!.toString()).toBe('theirs')
    } finally { await w.close() }
  })

  it('a file stays as long as one of the backups needs it, and goes after that', async () => {
    const l = await laptop('keeps')
    await up(l.env, l.folder, false, quiet, l.opens)
    const w = await hosted(l), day = (d: number) => nightly(w.site, new Date(Date.now() + d * DAY)), files = async () => (await l.files.list(`maps/${l.id}/`)).length
    try {
      s3.old(3)
      await day(0)
      const had = await files()
      // one that nobody needs and nobody ever needed, and one from just now
      const lost = `maps/${l.id}/${sha256('lost')}`, fresh = `maps/${l.id}/${sha256('fresh')}`
      await l.files.put(lost, Buffer.from('lost'))
      s3.old(3)
      await l.files.put(fresh, Buffer.from('fresh'))
      const did = await day(0.9)
      expect(did.gone).toBe(1)
      expect(await l.files.get(lost)).toBeNull()
      expect(await l.files.get(fresh)).not.toBeNull()
      // the whole island goes away. every picture stays until the last night that had it is gone
      const me = w.nobody()
      await me.ask('POST', '/api/signin', { nick: l.owner.nick, password: PASSWORD })
      await l.online.run('delete from maps where id = $1', [l.id])
      s3.old(3)
      for (let d = 2; d <= 14; d++) await day(d)
      expect(await files()).toBe(had)
      await day(15)
      expect(await files()).toBe(0)
      // and what the painter and the pages show never goes
      expect(await l.files.get('style/place.png')).not.toBeNull()
    } finally { await w.close() }
  })

  it('a database that gets big keeps fewer old saves, but never loses one that somebody needs', async () => {
    const l = await laptop('big')
    await up(l.env, l.folder, false, quiet, l.opens)
    const w = await hosted(l), save = (rev: number, why: string, hours: number) => l.online.one<{ id: string }>("insert into versions (map_id, rev, files, spots, at, why) values ($1, $2, '{}', '[]', now() - make_interval(hours => $3), $4) returning id", [l.id, rev, hours, why])
    try {
      const kept = async () => (await l.online.many<{ rev: number }>("select rev from versions where map_id = $1 and rev >= 100 order by rev", [l.id])).map((v) => v.rev)
      for (let n = 1; n <= 50; n++) await save(100 + n, n % 5 ? 'saved' : 'aside', n)
      // two old ones that have to stay: somebody asked with one of them, and the other one was in the game
      const asked = await save(200, 'saved', 500), game = await save(201, 'thrown', 600)
      await l.online.run("insert into reviews (map_id, what, version_id, answer) values ($1, 'idea', $2, 'yes')", [l.id, asked!.id])
      await l.online.run('update versions set number = 1 where id = $1', [game!.id])
      await l.online.run("insert into sessions (token, user_id, ends_at) values ('ended', $1, now() - interval '1 day'), ('runs', $1, now() + interval '1 day')", [l.owner.id])
      const calm = await nightly(w.site)
      expect(calm).toMatchObject({ saves: 0, database: expect.stringMatching(/^\d+ MB$/), storage: expect.stringMatching(/^\d+ MB$/) })
      expect((await kept()).length).toBe(52)
      expect((await l.online.many("select token from sessions where token in ('ended', 'runs')")).map((s) => s.token)).toEqual(['runs'])
      expect((await nightly(w.site, new Date(Date.now() + DAY), 1)).saves).toBe(30)
      expect(await kept()).toEqual([...Array.from({ length: 20 }, (_, i) => 101 + i), 200, 201])
      expect((await l.online.one("select count(*)::int n from versions where map_id = $1 and why in ('live', 'asked')", [l.id]))!.n).toBeGreaterThan(0)
    } finally { await w.close() }
  })

  it('a night only asks the database for what is new', async () => {
    const l = await laptop('thrifty')
    await up(l.env, l.folder, false, quiet, l.opens)
    const all = await still(l.online, (t) => take(t)), first = await night(l.online, l.files)
    let letters = 0
    const counting = { ...l.online, tx: (work: Parameters<Db['tx']>[0]) => l.online.tx((t) => work({ ...t, many: async (sql: string, v?: unknown[]) => { const r = await t.many(sql, v); if (/case when h/.test(sql)) letters += r.reduce((n, x) => n + ((x as { j: string | null }).j?.length ?? 0), 0); return r as never } })) } as Db
    await l.online.run("insert into users (nick, pass) values ('new-one', 'x')")
    await night(counting, l.files, new Date(Date.now() + DAY))
    expect(first.rows).toBe([...all.rows.values()].flat().length)
    expect(letters).toBeGreaterThan(50)
    expect(letters).toBeLessThan(600)
    await l.online.close()
  })
})

describe('the tables', () => {
  it('have nothing in them that a move does not know', async () => {
    const db = await here()
    // a table, what belongs to it and an index are all there is. somebody who adds a counter, a view or a trigger has to teach it to rows.ts
    expect((await db.many("select distinct relkind::text k from pg_class where relnamespace = 'public'::regnamespace order by 1")).map((r) => r.k)).toEqual(['i', 'r'])
    expect(await db.many('select tgname from pg_trigger where not tgisinternal')).toEqual([])
    expect(await db.many("select proname from pg_proc where pronamespace = 'public'::regnamespace")).toEqual([])
    expect(await db.many("select attname from pg_attribute a join pg_class c on c.oid = a.attrelid where c.relnamespace = 'public'::regnamespace and (attgenerated <> '' or attidentity <> '')")).toEqual([])
    await db.close()
  })

  it('from the first day never change again, because a database on the internet only gets newer.sql', () => {
    expect(sha256(readFileSync(new URL('../../server/tables.sql', import.meta.url), 'utf8').replace(/\r/g, '')), 'put it into newer.sql, where every line has to work twice').toBe('fc2d8e8da1409febaca21ff7c519ba19a02401f4698388473b71d603417f54f6')
  })

  it('of last month come out of a backup of last month', async () => {
    const old = await here(), now = await here()
    await old.run("insert into users (nick, pass) values ('ash', 'x')")
    await old.run('alter table users drop column game')
    await old.run('drop table notes')
    const w = await still(old, (t) => take(t))
    await now.tx((t) => pour(t, w))
    expect(await still(now, sums)).toEqual(await still(old, sums))
    await old.close()
    await now.close()
  })
})

it('a storage that says no is asked again, but not when the key is wrong', async () => {
  const at = bucket({ ...s3.at(), prefix: 'again' }), key = `maps/00000000-0000-4000-8000-000000000003/${sha256('x')}`
  s3.hiccup(2)
  await patient(at, 3).put(key, Buffer.from('x'))
  s3.hiccup(1)
  await expect(patient(at, 1).get(key)).rejects.toThrow()
  const before = s3.seen.length
  await expect(patient(bucket({ ...s3.at(), id: 'wrong' }), 5).get(key)).rejects.toThrow()
  expect(s3.seen.length).toBe(before + 1)
})

// a database in the memory only ever has one person in it, so this needs a real one: TEST_DATABASE=postgres://... on this laptop
describe.runIf(process.env.TEST_DATABASE)('a new MAPVIS and a database from before', () => {
  const address = process.env.TEST_DATABASE!
  async function fresh() {
    const name = `grows_${randomBytes(5).toString('hex')}`, door = await there(address)
    await door.run(`create database ${name}`)
    await door.close()
    return Object.assign(new URL(address), { pathname: name }).href
  }

  it('that starts eight times at once changes the tables once', async () => {
    const at = await fresh(), first = await there(at)
    // the way it was on the first day, with somebody in it
    await first.run(readFileSync(new URL('../../server/tables.sql', import.meta.url), 'utf8'))
    await first.run("insert into users (nick, pass) values ('ash', 'x')")
    const all = await Promise.all(Array.from({ length: 8 }, () => there(at, true)))
    const got = await Promise.all(all.flatMap((db) => [db.one('select nick, kit from users'), db.tx((t) => t.one('select count(*)::int n from folders where group_id is null'))]))
    expect(got).toEqual(Array.from({ length: 8 }, () => [{ nick: 'ash', kit: 'plain' }, { n: 0 }]).flat())
    expect((await first.one('select count(*)::int n from grown'))!.n).toBe(1)
    const a = await look(first), b = await here(), c = await look(b)
    const plain = (m: Map<string, Record<string, unknown>>) => [...m].filter(([, r]) => r.tab !== 'grown').map(([id, r]) => [id, r.type ?? r.def, r.needs, r.value]).sort()
    for (const k of ['columns', 'rules', 'lists'] as const) expect(plain(a[k]).filter(([id]) => id !== 'grown_pkey')).toEqual(plain(c[k]))
    // the next one that starts asks one question more and that's all
    const next = await there(at, true)
    await next.one('select 1 yes')
    expect(next.asked()).toBe(2)
    for (const db of [...all, next, first, b]) await db.close()
  })

  it('that is empty says what to do', async () => {
    const db = await there(await fresh(), true)
    await expect(db.one('select 1')).rejects.toThrow(/npm run server up/)
    await db.close()
  })
})
