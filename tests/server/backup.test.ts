import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, truncateSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { back, backup, backups, daily, guarded, MOST, needed, sweep, thin } from '../../server/backup.ts'
import { here } from '../../server/db.ts'
import { disk } from '../../server/files.ts'
import { grown } from '../../server/newer.ts'
import { start } from '../../server/start.ts'
import { sha256 } from '../../server/vault.ts'
import { unpacked } from '../../server/zip.ts'

// what happens to the islands when something breaks
vi.setConfig({ testTimeout: 240_000, hookTimeout: 120_000 })

const top = mkdtempSync(path.join(tmpdir(), 'mapvis-back-'))
afterAll(() => rmSync(top, { recursive: true, force: true }))
const folder = (name: string) => { const f = path.join(top, name); mkdirSync(f, { recursive: true }); return f }
const env = (f: string) => ({ MAPVIS_DATA: f }) as NodeJS.ProcessEnv
const PEOPLE = "insert into users (nick, pass) values ($1, 'x') returning id"

async function full(name: string) {
  const f = folder(name), site = await start(env(f)), user = (await site.db.one<{ id: string }>(PEOPLE, [name]))!.id, group = (await site.db.one<{ id: string }>("insert into groups (name, owner_id, code) values ($1, $2, $1) returning id", [name, user]))!.id
  const put = async (slug: string, words: string) => {
    const id = (await site.db.one<{ id: string }>("insert into maps (slug, title, group_id, made_by) values ($1, $1, $2, $3) returning id", [slug, group, user]))!.id, sha = sha256(Buffer.from(words)), key = `maps/${id}/${sha}`
    await site.files.put(key, Buffer.from(words))
    await site.db.run('update maps set files = $2::jsonb where id = $1', [id, JSON.stringify({ 'paint.txt': [sha, words.length] })])
    return { id, key }
  }
  return { f, site, put }
}

describe('a backup', () => {
  it('brings everything back after the database broke', async () => {
    const { f, site, put } = await full('broken'), a = await put('first', 'the first island'), name = await backup(f, site.db)
    expect(backups(f)).toEqual([name])
    expect([...unpacked(readFileSync(path.join(f, 'backups', name))).keys()].sort()).toEqual(['database.tar', 'files.json', 'secret', 'tables'])
    await put('second', 'this one came after the backup')
    await site.db.close()
    // the laptop went off in the middle, and everything in the database is empty now
    const all = readdirSync(path.join(f, 'database'), { recursive: true, withFileTypes: true }).filter((e) => e.isFile())
    for (const e of all) truncateSync(path.join(e.parentPath, e.name), 0)
    rmSync(path.join(f, 'running'), { force: true })
    const tried = spawnSync('node', ['--input-type=module', '-e', "await (await import('./server/start.ts')).start()"], { env: { ...process.env, MAPVIS_DATA: f }, encoding: 'utf8' })
    expect(tried.status).not.toBe(0)
    expect(tried.stderr).toContain('npm run server back')
    const did = await back(f, name)
    expect(did).toMatchObject({ name, maps: 1, people: 1, lost: [] })
    // the broken one is still there, if somebody wants to look at it
    expect(existsSync(did.before!)).toBe(true)
    const again = await start(env(f))
    expect((await again.db.many('select slug from maps')).map((m) => m.slug)).toEqual(['first'])
    expect((await again.files.get(a.key))!.toString()).toBe('the first island')
    await again.db.close()
  })

  it('says it when a picture is gone', async () => {
    const { f, site, put } = await full('lost'), a = await put('one', 'some words'), b = await put('two', 'other words'), name = await backup(f, site.db)
    await site.db.close()
    rmSync(path.join(f, 'files', ...a.key.split('/')))
    writeFileSync(path.join(f, 'files', ...b.key.split('/')), 'not what it was')
    expect((await back(f, name)).lost.sort()).toEqual([a.key, b.key].sort())
  })

  it('holds on to its files, and lets go of them when it is gone itself', async () => {
    const { f, site, put } = await full('held'), files = guarded(disk(path.join(f, 'files')), f), a = await put('old', 'old words')
    await backup(f, site.db)
    await site.db.run("delete from maps where slug = 'old'")
    await files.drop([a.key])
    expect(await sweep(f, site.db)).toBe(0)
    expect((await files.get(a.key))!.toString()).toBe('old words')
    expect((await needed(site.db)).has(a.key)).toBe(false)
    // two days later there's a new one, and only one of them may stay
    await backup(f, site.db, new Date(Date.now() + 2 * 86_400_000))
    expect(thin(f, 1).length).toBe(1)
    expect(await sweep(f, site.db)).toBe(1)
    expect(await files.get(a.key)).toBe(null)
    await site.db.close()
  })

  it('comes once a day, and a day with a lot of them loses those first', async () => {
    const f = folder('days'), at = path.join(f, 'backups')
    mkdirSync(at)
    const names = [...Array.from({ length: 12 }, (_, d) => `2026-12-${String(d + 1).padStart(2, '0')}-080000.zip`), ...['090000', '100000', '110000', '120000', '130000'].map((t) => `2026-12-13-${t}.zip`)]
    for (const n of names) writeFileSync(path.join(at, n), '')
    expect(thin(f).sort()).toEqual(['2026-12-13-090000.zip', '2026-12-13-100000.zip', '2026-12-13-110000.zip'])
    expect(backups(f).length).toBe(MOST)
    const { f: g, site } = await full('daily')
    expect(await daily(g, site.db)).toMatch(/\.zip$/)
    expect(await daily(g, site.db)).toBe(null)
    await site.db.close()
  })
})

describe('a database from an older MAPVIS', () => {
  it('gets what is new and keeps what it has', async () => {
    const tables = readFileSync(new URL('../../server/tables.sql', import.meta.url), 'utf8').replace(/\r/g, ''), db = await here()
    await db.run(PEOPLE, ['ash'])
    // the way it was before
    await db.run('alter table groups drop column game_key')
    await db.run('drop table notes')
    const did = await grown(db, tables)
    expect(did).toEqual(expect.arrayContaining(['notes', 'groups.game_key']))
    expect(await grown(db, tables)).toEqual([])
    expect((await db.many('select nick from users')).map((u) => u.nick)).toEqual(['ash'])
    await db.close()
  })
})
