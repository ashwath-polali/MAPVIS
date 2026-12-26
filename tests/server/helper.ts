import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, vi } from 'vitest'
import { serve } from '../../server/app.ts'
import type { brakes } from '../../server/brake.ts'
import { here, there, type Db, type Row } from '../../server/db.ts'
import { disk } from '../../server/files.ts'
import { pretend } from '../../server/painter.ts'
import { png } from '../../server/png.ts'
import { signUp } from '../../server/people.ts'
import type { Site } from '../../server/site.ts'
import { sha256, token, vault } from '../../server/vault.ts'

// other programs run on the same laptop, so a test only counts as stuck after a while
vi.setConfig({ testTimeout: 240_000, hookTimeout: 120_000 })

/** a server on a port of its own, with a database in the memory and its files in a folder that's gone afterwards */
export interface World { site: Site; url: string; folder: string; log: string[]; person(nick: string): Promise<Somebody>; nobody(): Somebody }

export interface Got { status: number; body: Row; headers: Headers; bytes: Buffer }
/** one browser with its cookie */
export interface Somebody {
  id: string
  nick: string
  cookie: string
  ask(method: string, way: string, body?: unknown, headers?: Record<string, string>): Promise<Got>
}

export const PASSWORD = 'correct-horse-7'

/** in the memory, or with TEST_DATABASE=postgres://... in a real postgres on this laptop, where two people really are at once */
async function database(): Promise<Db> {
  const address = process.env.TEST_DATABASE
  if (!address) return here()
  if (!['localhost', '127.0.0.1'].includes(new URL(address).hostname)) throw new Error('The tests only ever use a database on this laptop.')
  const name = `test_${randomBytes(6).toString('hex')}`, door = await there(address)
  await door.run(`create database ${name}`)
  await door.close()
  const db = await there(Object.assign(new URL(address), { pathname: name }).href)
  await db.tables()
  return db
}

/** a free port. fetch doesn't go to some of the low ones, because other things usually live there */
export async function listening(server: Server): Promise<number> {
  for (;;) {
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
    const { port } = server.address() as AddressInfo
    if (port > 10_080) return port
    await new Promise((done) => server.close(done))
  }
}

/** all tests come from one address, so nothing slows them down but in the test about exactly that */
const fast = () => {}

export async function open(more: Partial<Site> = {}, brake: ReturnType<typeof brakes> = fast): Promise<World & { close(): Promise<void> }> {
  const folder = mkdtempSync(path.join(tmpdir(), 'mapvis-')), log: string[] = []
  const site: Site = { db: await database(), files: disk(path.join(folder, 'files')), vault: vault(randomBytes(32).toString('base64')), painter: pretend(100), hosted: false, also: [], work: 1 << 4, ...more }
  const server = createServer(serve(site, (l) => log.push(l), brake))
  const url = `http://127.0.0.1:${await listening(server)}`
  const nobody = (): Somebody => ({
    id: '', nick: '', cookie: '',
    async ask(method, way, body, headers = {}) {
      const r = await fetch(url + way, {
        method, redirect: 'manual', body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
        headers: { ...(method === 'GET' ? {} : { origin: url }), ...(this.cookie ? { cookie: this.cookie } : {}), ...headers },
      })
      const set = r.headers.get('set-cookie')
      if (set) this.cookie = set.split(';')[0]
      const bytes = Buffer.from(await r.arrayBuffer()), json = r.headers.get('content-type')?.startsWith('application/json')
      return { status: r.status, body: json ? JSON.parse(bytes.toString('utf8')) : {}, headers: r.headers, bytes }
    },
  })
  return {
    site, url, folder, log, nobody,
    async person(nick) {
      // straight into the tables, because this happens a few hundred times. people.test.ts goes through the front door
      const p = nobody(), t = token()
      p.id = await signUp(site, nick, PASSWORD)
      await site.db.run("insert into sessions (token, user_id, ends_at) values ($1, $2, now() + interval '60 days')", [sha256(t), p.id])
      p.cookie = `mapvis=${t}`
      p.nick = nick
      return p
    },
    async close() {
      server.closeAllConnections()
      await new Promise((done) => server.close(done))
      await site.db.close()
      rmSync(folder, { recursive: true, force: true })
    },
  }
}

/** the same world for all the tests in a file */
export function world(more: Partial<Site> = {}): World {
  const w = {} as World & { close(): Promise<void> }
  beforeAll(async () => { Object.assign(w, await open(more)) })
  afterAll(() => w.close?.())
  return w
}

// ---- a storage like the one on the internet ----

/** a few lines that answer like S3, so the real client gets used and nothing goes online. at says how it's reached, old makes files look like they came long ago, and hiccup makes the next ones go wrong */
export function storageHere() {
  const kept = new Map<string, Buffer>(), came = new Map<string, number>(), seen: string[] = []
  let hiccups = 0, how = 500
  const server = createServer(async (req, res) => {
    const url = new URL(req.url!, 'http://x'), parts: Buffer[] = []
    for await (const p of req) parts.push(p)
    const body = Buffer.concat(parts), key = decodeURIComponent(url.pathname.replace(/^\/mapvis\/?/, '')), xml = (status: number, text: string) => res.writeHead(status, { 'content-type': 'application/xml' }).end(`<?xml version="1.0"?>${text}`)
    seen.push(`${req.method} ${url.pathname}`)
    if (hiccups && hiccups--) return void xml(how, '<Error><Code>InternalError</Code><Message>again</Message></Error>')
    if (!/^AWS4-HMAC-SHA256 Credential=made-up-id\//.test(req.headers.authorization ?? '')) return void xml(403, '<Error><Code>AccessDenied</Code></Error>')
    if (req.method === 'PUT') { kept.set(key, body); came.set(key, Date.now()); return void res.writeHead(200, { etag: '"x"' }).end() }
    if (req.method === 'DELETE') { kept.delete(key); return void res.writeHead(204).end() }
    if (url.searchParams.has('list-type')) {
      // two at a time, so somebody has to ask for the rest
      const all = [...kept.keys()].filter((k) => k.startsWith(url.searchParams.get('prefix') ?? '')).sort(), from = Number(url.searchParams.get('continuation-token') ?? 0), some = all.slice(from, from + 2)
      const lines = some.map((k) => `<Contents><Key>${k}</Key><Size>${kept.get(k)!.length}</Size><LastModified>${new Date(came.get(k) ?? 0).toISOString()}</LastModified></Contents>`).join('')
      return void xml(200, `<ListBucketResult><IsTruncated>${from + 2 < all.length}</IsTruncated>${from + 2 < all.length ? `<NextContinuationToken>${from + 2}</NextContinuationToken>` : ''}${lines}</ListBucketResult>`)
    }
    const got = kept.get(key)
    if (got) res.writeHead(200, { 'content-length': got.length }).end(got)
    else xml(404, '<Error><Code>NoSuchKey</Code><Message>no</Message></Error>')
  })
  let port = 0
  beforeAll(async () => { port = await listening(server) })
  afterAll(() => { server.closeAllConnections(); server.close() })
  return {
    kept, seen,
    at: () => ({ endpoint: `http://127.0.0.1:${port}`, bucket: 'mapvis', id: 'made-up-id', secret: 'made-up-secret' }),
    old: (days: number) => { for (const k of kept.keys()) came.set(k, Date.now() - days * 86_400_000) },
    hiccup: (n: number, status = 500) => { hiccups = n; how = status },
  }
}

// ---- a small finished island ----

export const pngOf = (w: number, h: number, rgba: Uint8Array) => png({ w, h, rgba })

/** 64 by 64: floor everywhere but a border of 8 pixels */
export function floorPng(w = 64, h = 64, edge = 8, wall?: (x: number, y: number) => boolean) {
  const c = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const on = x >= edge && y >= edge && x < w - edge && y < h - edge && !wall?.(x, y)
    c.fill(on ? 60 : 0, (y * w + x) * 4, (y * w + x) * 4 + 3)
    c[(y * w + x) * 4 + 3] = 255
  }
  return pngOf(w, h, c)
}
export function plainPng(w = 64, h = 64, gray = 120) {
  const c = new Uint8Array(w * h * 4).fill(gray)
  for (let i = 3; i < c.length; i += 4) c[i] = 255
  return pngOf(w, h, c)
}
export const b64 = (b: Buffer) => ({ b64: b.toString('base64') })
export const mapJson = (more: Row = {}) => JSON.stringify({ w: 64, h: 64, base: { w: 48, h: 48, ox: 8, oy: 8 }, class: 'island', encoding: { blocked: 0, L1: 60, stepTolerance: 10 }, spawn: [20, 20], character: { heightPx: 27, hip: 2, hipDY: 1 }, speed: 66, yScale: 0.72, stairs: [], occluders: [], ...more })
export const SPOTS = [{ name: 'start', kind: 'spawn', x: 20, y: 20 }, { name: 'host', kind: 'post', x: 40, y: 40, r: 6, label: 'the host' }, { name: 'dock', kind: 'door', x: 30, y: 50, r: 6, to: 'hub' }]
/** words a painter can use, for what doesn't need a drawing */
export const WORDS = `A small island.

COVER
Dark green waves seen from straight above, with white foam and a few brown leaves on them.

TROPHY
a golden lighthouse with a red roof
`
export const finished = (more: Row = {}) => ({ 'plan.json': '{"blocks":[{"kind":"land","round":[0,0,8],"h":4}]}', 'paint.txt': WORDS, 'map/map.json': mapJson(), 'map/scene.png': b64(plainPng()), 'map/levels.png': b64(floorPng()), ...more })

/** a group with an owner, a helper and two members, the owner of another group, somebody who isn't in any, and somebody who was taken out again */
export async function people(w: World, tag: string) {
  const [owner, helper, member, other, stranger, gone, foreign] = await Promise.all(['owner', 'helper', 'member', 'other', 'stranger', 'gone', 'foreign'].map((n) => w.person(`${n}-${tag}`)))
  const { id: group, code } = (await w.site.db.one<{ id: string; code: string }>("insert into groups (name, owner_id, code, link_on) values ($1, $2, $3, true) returning id, code", [`Club ${tag}`, owner.id, `code-${tag}`]))!
  await w.site.db.run("insert into members (group_id, user_id, role) values ($1, $2, 'helper'), ($1, $3, 'member'), ($1, $4, 'member')", [group, helper.id, member.id, other.id])
  await w.site.db.run('update users set home_id = $1 where id in ($2, $3, $4)', [group, helper.id, member.id, other.id])
  await w.site.db.run('insert into groups (name, owner_id, code) values ($1, $2, $3)', [`Other club ${tag}`, foreign.id, `other-${tag}`])
  return { owner, helper, member, other, stranger, gone, foreign, group, code }
}
