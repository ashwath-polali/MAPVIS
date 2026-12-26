import type { IncomingMessage, ServerResponse } from 'node:http'
import { brakes } from './brake.ts'
import { json, ours, read, Roads, type Answer, type Call } from './http.ts'
import * as game from './game.ts'
import { bin, bringFolder, changeFolder, dropFolder, home, makeFolder, sortFolders } from './home.ts'
import * as groups from './groups.ts'
import { dropKey, keys, playKey, whoseKey } from './keys.ts'
import { built, mine } from './lighthouse.ts'
import * as maps from './maps.ts'
import { addressed } from './names.ts'
import { broken, missing, No } from './no.ts'
import { job, lookUp, neverPainted, paint, painting } from './paint.ts'
import { nightly } from './night.ts'
import * as people from './people.ts'
import { FOREVER, MINUTE, published, publishedFile, publishedList, publishedSpots, publishedVersions, takeDown, working } from './publish.ts'
import * as reviews from './reviews.ts'
import { getMaps } from './simple.ts'
import { goBack, oldOne, save, throwAway, versions } from './save.ts'
import type { Me, Site } from './site.ts'
import * as things from './things.ts'
import { zip } from './take.ts'
import { sameWord } from './vault.ts'

/** the address somebody asked at. it goes into a program, so nothing gets in there that isn't an address */
const hereOf = (site: Site, req: IncomingMessage) => `${site.hosted ? 'https' : 'http'}://${/^[\w.-]+(:\d{1,5})?$|^\[[\da-f:]+\](:\d{1,5})?$/i.test(req.headers.host ?? '') ? req.headers.host : 'localhost'}`

/** every address there is. what each one takes and gives back is in client.ts */
export function addresses(site: Site): Roads {
  const r = new Roads()
  /** a call can want several things, and who's asking is the same for all of them */
  const asks = new WeakMap<IncomingMessage, Promise<Me | null>>()
  const who = (req: IncomingMessage) => { if (!asks.has(req)) asks.set(req, people.who(site, req)); return asks.get(req)! }
  /** only for somebody who's signed in, and who has picked his own password */
  const on = (way: string, path: string, run: (me: Me, c: Call) => Promise<object | void>, fresh = false) => r.on(way, path, async (c) => {
    const me = await who(c.req)
    if (!me) throw new No(401, 'signed out', 'Sign in first.')
    if (me.newPassword && !fresh) throw new No(403, 'password', 'Somebody gave you a new password. Pick your own one first.')
    return (await run(me, c)) ?? { ok: true }
  })
  const map = async (me: Me, which: string) => ({ map: await maps.full(site, me.id, which) })
  const group = async (me: Me, which: string) => ({ group: await groups.group(site, me, which) })

  // ---- you ----
  r.on('POST', '/api/signup', async ({ res, body: b }) => {
    const id = await people.signUp(site, b.nick, b.password)
    await people.letIn(site, res, id)
    return { me: await people.again(site.db, id) }
  })
  r.on('POST', '/api/signin', async ({ res, body: b }) => {
    const id = await people.signIn(site, b.nick, b.password)
    await people.letIn(site, res, id)
    return { me: await people.again(site.db, id) }
  })
  r.on('POST', '/api/signout', async ({ req, res, body }) => {
    const me = body.everywhere ? await people.who(site, req) : null
    if (me) await people.letOutEverywhere(site, me, res)
    else await people.letOut(site, req, res)
    return { ok: true }
  })
  r.on('GET', '/api/home', async ({ req }) => home(site, await who(req)))
  r.on('GET', '/api/me', async ({ req }) => ({ me: await who(req) }))
  on('POST', '/api/me/password', async (me, c) => ({ me: await people.newPassword(site, c.req, me, c.body.now, c.body.next) }), true)
  on('PATCH', '/api/me', async (me, c) => ({ me: await people.newNick(site, me, c.body.nick) }))
  on('PUT', '/api/me/key', async (me, c) => ({ me: await people.ownKey(site, me, c.body.key) }))
  on('PATCH', '/api/own', async (me, c) => ({ own: await groups.changeOwn(site, me, c.body) }))
  on('POST', '/api/own/program', async (me) => ({ key: await groups.ownProgramKey(site, me) }))
  on('DELETE', '/api/me', async (me, c) => { await people.deleteMe(site, me, c.body.password); people.forget(site, c.res) }, true)

  // ---- your maps ----
  on('POST', '/api/folders', async (me, c) => ({ folder: await makeFolder(site, me, c.body) }))
  on('PUT', '/api/folders', (me, c) => sortFolders(site, me, c.body.order))
  on('PATCH', '/api/folders/:id', async (me, c) => ({ folder: await changeFolder(site, me, c.at.id, c.body) }))
  on('DELETE', '/api/folders/:id', async (me, c) => ({ was: await dropFolder(site, me, c.at.id) }))
  on('POST', '/api/folders/back', async (me, c) => ({ folder: await bringFolder(site, me, c.body) }))
  on('GET', '/api/bin', async (me) => ({ maps: await bin(site, me) }))

  // ---- a map ----
  on('POST', '/api/maps', async (me, c) => map(me, await maps.make(site, me, c.body)))
  on('GET', '/api/maps/:map', (me, c) => map(me, c.at.map))
  on('PATCH', '/api/maps/:map', async (me, c) => map(me, await maps.change(site, me, c.at.map, c.body)))
  on('DELETE', '/api/maps/:map', (me, c) => maps.toss(site, me, c.at.map))
  on('POST', '/api/maps/:map/save', (me, c) => save(site, me, c.at.map, c.body))
  on('POST', '/api/maps/:map/hand', async (me, c) => ({ hand: await maps.pencil(site, me, c.at.map, c.body) }))
  on('PUT', '/api/maps/:map/people/:person', async (me, c) => ({ people: await maps.builder(site, me, c.at.map, c.at.person, true) }))
  on('DELETE', '/api/maps/:map/people/:person', async (me, c) => ({ people: await maps.builder(site, me, c.at.map, c.at.person, false) }))
  on('GET', '/api/maps/:map/versions', async (me, c) => ({ versions: await versions(site, me, c.at.map) }))
  on('GET', '/api/maps/:map/versions/:id', (me, c) => oldOne(site, me, c.at.map, c.at.id))
  on('POST', '/api/maps/:map/versions/:id', (me, c) => goBack(site, me, c.at.map, c.at.id, c.body.base))
  on('DELETE', '/api/maps/:map/draft', (me, c) => throwAway(site, me, c.at.map, c.body.base))
  on('POST', '/api/maps/:map/copy', async (me, c) => map(me, await maps.copy(site, me, c.at.map, c.body)))
  on('POST', '/api/maps/:map/move', async (me, c) => map(me, await maps.move(site, me, c.at.map, c.body)))
  on('POST', '/api/maps/:map/back', async (me, c) => map(me, await maps.untoss(site, me, c.at.map)))
  on('POST', '/api/maps/:map/things', (me, c) => things.use(site, me, c.at.map, c.body))
  on('GET', '/api/maps/:map/zip', (me, c) => zip(site, me, c.at.map, c.res))

  // ---- the yes ----
  on('POST', '/api/maps/:map/ask', async (me, c) => ({ review: await reviews.ask(site, me, c.at.map, c.body) }))
  on('POST', '/api/maps/:map/live', async (me, c) => { await reviews.goLive(site, me, c.at.map); return map(me, c.at.map) })
  on('DELETE', '/api/maps/:map/live', async (me, c) => { await takeDown(site, me, c.at.map); return map(me, c.at.map) })
  on('GET', '/api/reviews/:id', (me, c) => reviews.look(site, me, c.at.id))
  on('DELETE', '/api/reviews/:id', (me, c) => reviews.takeBack(site, me, c.at.id))
  on('POST', '/api/reviews/:id/answer', async (me, c) => ({ review: await reviews.answer(site, me, c.at.id, c.body) }))
  on('DELETE', '/api/reviews/:id/answer', async (me, c) => ({ review: await reviews.unsay(site, me, c.at.id) }))
  on('POST', '/api/reviews/:id/notes', async (me, c) => ({ note: await reviews.note(site, me, c.at.id, c.body) }))
  on('PATCH', '/api/notes/:id', (me, c) => reviews.changeNote(site, me, c.at.id, c.body))
  on('DELETE', '/api/notes/:id', (me, c) => reviews.changeNote(site, me, c.at.id, null))
  on('GET', '/api/waiting', async (me) => ({ list: await reviews.waiting(site, me) }))

  // ---- groups ----
  on('POST', '/api/groups', async (me, c) => group(me, await groups.start(site, me, c.body)))
  on('GET', '/api/groups/:id', (me, c) => group(me, c.at.id))
  on('PATCH', '/api/groups/:id', async (me, c) => { await groups.change(site, me, c.at.id, c.body); return group(me, c.at.id) })
  on('DELETE', '/api/groups/:id', (me, c) => groups.close(site, me, c.at.id, c.body.password))
  on('PUT', '/api/groups/:id/key', async (me, c) => { await groups.groupKey(site, me, c.at.id, c.body.key); return group(me, c.at.id) })
  on('GET', '/api/groups/:id/painting', async (me, c) => ({ painting: await painting(site, me, c.at.id) }))
  on('POST', '/api/groups/:id/program', async (me, c) => ({ key: await groups.programKey(site, me, c.at.id) }))
  on('PUT', '/api/groups/:id/link', async (me, c) => ({ link: await groups.link(site, me, c.at.id, c.body) }))
  on('PUT', '/api/groups/:id/people/:person', async (me, c) => { await groups.role(site, me, c.at.id, c.at.person, c.body); return group(me, c.at.id) })
  on('DELETE', '/api/groups/:id/people/:person', async (me, c) => (await groups.out(site, me, c.at.id, c.at.person) ? { group: null } : group(me, c.at.id)))
  on('POST', '/api/groups/:id/people/:person/password', async (me, c) => ({ password: await groups.passwordFor(site, me, c.at.id, c.at.person, c.body.password) }))
  on('POST', '/api/groups/:id/owner', async (me, c) => { await groups.handOver(site, me, c.at.id, c.body); return group(me, c.at.id) })
  on('GET', '/api/groups/:id/places', (me, c) => groups.ocean(site, me, c.at.id))
  on('PUT', '/api/groups/:id/places', async (me, c) => ({ places: await groups.setOcean(site, me, c.at.id, c.body) }))
  r.on('GET', '/api/join/:code', async ({ req, at }) => groups.invited(site, await people.who(site, req), at.code))
  on('POST', '/api/join/:code', (me, c) => groups.join(site, me, c.at.code))

  // ---- things ----
  on('GET', '/api/things', async (me) => ({ things: await things.things(site, me) }))
  on('POST', '/api/things', async (me, c) => ({ thing: await things.thing(site, me, await things.make(site, me, c.body)) }))
  on('PATCH', '/api/things/:id', async (me, c) => { await things.change(site, me, c.at.id, c.body); return { thing: await things.thing(site, me, c.at.id) } })
  on('POST', '/api/things/:id/copy', async (me, c) => ({ thing: await things.thing(site, me, await things.copy(site, me, c.at.id, c.body)) }))
  on('DELETE', '/api/things/:id', (me, c) => things.toss(site, me, c.at.id))

  // ---- painting ----
  on('POST', '/api/maps/:map/paint', async (me, c) => ({ job: await paint(site, me, c.at.map, c.body) }))
  on('GET', '/api/paint/:job', async (me, c) => ({ job: await job(site, me, c.at.job, () => c.res.destroyed) }))
  on('POST', '/api/paint/:job/look', async (me, c) => ({ job: await lookUp(site, me, c.at.job) }))
  on('DELETE', '/api/paint/:job', async (me, c) => ({ job: await neverPainted(site, me, c.at.job) }))

  // ---- files, with an address that says itself that it's allowed ----
  r.on('GET', '/api/file/*', async ({ req, res, at, url }) => {
    const f = addressed(site, at.rest, url)
    if (!f) throw missing('That file')
    // the name is what's in it, so what the browser has is still right
    if (req.headers['if-none-match'] === `"${f.key}"`) { res.writeHead(304).end(); return }
    const body = await site.files.get(f.key)
    if (!body) throw missing('That file')
    // whoever has the address may see it, and what's in it never changes. so the browser and the network keep it as long as the address works, and a whole class opens a list that got read once
    bytes(res, body, f.kind, `public, max-age=${f.left}, s-maxage=${f.left}, immutable`, { ETag: `"${f.key}"` })
  })

  // the pictures of finished islands on the first page and on the page idea. a server that doesn't have them says so, and the page shows an empty frame
  r.on('GET', '/api/show/:name', async ({ res, at }) => {
    const body = /^[a-z0-9][a-z0-9-]{0,60}$/.test(at.name) ? await site.files.get(`show/${at.name}.webp`) : null
    if (!body) throw missing('That picture')
    bytes(res, body, 'image/webp', 'public, max-age=86400, s-maxage=86400')
  })

  // the host asks this once a day, with a word that only it knows. for everybody else there's nothing here
  r.on('GET', '/api/backup', async ({ req }) => {
    if (!site.night || !sameWord(String(req.headers.authorization ?? ''), `Bearer ${site.night.word}`)) throw new No(404, 'missing', "There's nothing at this address.")
    return nightly(site)
  })

  // ---- what the game and play.py read ----
  on('GET', '/api/keys', async (me) => ({ keys: await keys(site, me) }))
  on('POST', '/api/keys', async (me, c) => ({ go: await playKey(site, me, c.body) }))
  on('DELETE', '/api/keys/:id', (me, c) => dropKey(site, me, c.at.id))
  r.on('GET', '/api/v1/mine', async ({ req }) => mine(site, await whoseKey(site, req)))
  r.on('POST', '/api/v1/lighthouse', async ({ req, body }) => built(site, await whoseKey(site, req), body))
  // the repo of the game, with the key only it has
  r.on('GET', '/api/v1/game', async ({ req }) => game.islands(site, await game.whoseGame(site, req), hereOf(site, req)))
  r.on('GET', '/api/v1/game/:slug', async ({ req, at }) => game.one(site, await game.whoseGame(site, req), at.slug, hereOf(site, req)))
  // the program for a game that isn't ours. it knows the address it came from
  r.on('GET', '/api/v1/get-maps.mjs', async ({ req, res }) => bytes(res, Buffer.from(getMaps(hereOf(site, req))), 'text/javascript; charset=utf-8', 'no-store'))
  r.on('POST', '/api/v1/game/:slug', async ({ req, at, body }) => game.island(site, await game.whoseGame(site, req), at.slug, body))
  r.on('POST', '/api/v1/game/:slug/games', async ({ req, at, body }) => game.games(site, await game.whoseGame(site, req), at.slug, body))
  r.on('POST', '/api/v1/game/:slug/out', async ({ req, at, body }) => game.out(site, await game.whoseGame(site, req), at.slug, body))
  r.on('POST', '/api/v1/game/:slug/bytes', async ({ req, at, body }) => game.bytes(site, await game.whoseGame(site, req), at.slug, body))
  r.on('GET', '/api/v1/maps', async ({ res, url }) => {
    res.setHeader('Cache-Control', MINUTE)
    return publishedList(site, url.searchParams.get('with') === 'anchors')
  })
  r.on('GET', '/api/v1/maps/:slug', async ({ req, res, at, url }) => {
    if (url.searchParams.has('now')) return working(site, await whoseKey(site, req), at.slug)
    const v = url.searchParams.get('v'), said = await published(site, at.slug, v)
    res.setHeader('Cache-Control', v === null ? MINUTE : FOREVER)
    return said
  })
  r.on('GET', '/api/v1/maps/:slug/file/:version/*', async ({ res, at }) => {
    const f = await publishedFile(site, at.slug, at.version, at.rest)
    bytes(res, f.body, f.kind, FOREVER)
  })
  r.on('GET', '/api/v1/maps/:slug/versions', ({ at }) => publishedVersions(site, at.slug))
  r.on('GET', '/api/v1/maps/:slug/anchors', ({ at }) => publishedSpots(site, at.slug))
  return r
}

function bytes(res: ServerResponse, body: Buffer, kind: string, keep: string, more: Record<string, string> = {}) {
  res.writeHead(200, { 'Content-Type': kind, 'Content-Length': body.length, 'Cache-Control': keep, 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox", ...more })
  res.end(body)
}

// ---- the server ----

const ACCOUNT = new Set(['/api/signup', '/api/signin'])
/** what a page can ask for together in one call */
const TOGETHER = new Set(['home', 'me', 'bin', 'maps/:map', 'maps/:map/versions', 'reviews/:id', 'waiting', 'groups/:id', 'groups/:id/painting', 'groups/:id/places', 'things', 'keys'].map((n) => `/api/${n}`))
/** a host sends 4.5 MB at most in one answer. what doesn't fit any more gets a zero, and then the page asks for that one alone */
const ROOM = 3_000_000
const again = new No(409, 'changed', 'Something changed in the meantime. Try it again.'), letters = new No(400, 'broken', "There's a letter in there that no program can read.")
/** what a database says when two people were in each other's way, or when somebody sent half a letter */
const THEIRS: Record<string, No> = { 23505: again, 23503: again, '40P01': again, 40001: again, '22P05': letters, 22021: letters }

export type Serve = (req: IncomingMessage, res: ServerResponse) => Promise<void>

/** log gets the address with its holes, the number and how long it took, and never who it was or what was in it */
export function serve(site: Site, log: (line: string) => void = () => {}, brake = brakes()): Serve {
  const roads = addresses(site)
  /** what goes wrong, as a number and a sentence. whatever nobody thought of gets into the log */
  const sorry = (e: unknown, what: string): No => {
    const no = e instanceof No ? e : THEIRS[String((e as { code?: unknown })?.code)] ?? null
    if (!no) log(`${what} broke. ${plain(e)}`)
    return no ?? new No(500, 'server', 'Something broke on the server. Try it again in a minute.')
  }
  /** everything a page wants to know at once. each one gets the answer it would have got alone */
  async function together(c: Call): Promise<Answer> {
    const ways = c.url.searchParams.getAll('of')
    if (!ways.length || ways.length > 8) throw broken('That has to be 1 to 8 addresses.')
    const all = await Promise.all(ways.map(async (way) => {
      const url = new URL(way, 'http://here'), road = roads.find('GET', url.pathname)
      if (!road || road === 'method' || !TOGETHER.has(road.name)) return { status: 404, said: { error: 'missing', say: "There's nothing at this address." } }
      try { return { status: 200, said: await road.run({ ...c, url, at: road.at, body: {} }) } } catch (e) {
        const { status, code, message, more } = sorry(e, `GET ${road.name}`)
        return { status, said: { error: code, say: message, ...more } }
      }
    }))
    let n = 0
    return { all: all.map((a, i) => ((n += JSON.stringify(a.said).length) > ROOM && i ? { status: 0 } : a)) }
  }
  roads.on('GET', '/api/all', together)
  return async (req, res) => {
    const began = Date.now(), way = req.method ?? 'GET', url = new URL(req.url ?? '/', 'http://here')
    let name = 'nothing here'
    try {
      const open = url.pathname.startsWith('/api/v1/')
      if (open) {
        res.setHeader('Access-Control-Allow-Origin', '*')
        res.setHeader('Vary', 'Origin')
        if (way === 'OPTIONS') return void res.writeHead(204, { 'Access-Control-Allow-Methods': 'GET, OPTIONS', 'Access-Control-Allow-Headers': 'Authorization', 'Access-Control-Max-Age': '86400' }).end()
      }
      const from = String((site.hosted && String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim()) || req.socket?.remoteAddress)
      brake('any', from)
      const road = roads.find(way, url.pathname)
      if (!road) throw new No(404, 'missing', "There's nothing at this address.")
      if (road === 'method') throw new No(405, 'method', open && way !== 'GET' ? 'read only' : "That address doesn't take this.")
      name = road.name
      // whatever is open doesn't look at the cookie, and no website has the key of somebody's play.py
      if (way !== 'GET' && !open && !ours(req, site.also)) throw new No(403, 'website', 'Another website asked for that, so nothing happened.')
      if (ACCOUNT.has(name)) brake('account', from)
      const said = await road.run({ req, res, url, at: road.at, body: way === 'GET' ? {} : await read(req) })
      if (!res.headersSent) json(res, 200, said ?? { ok: true }, res.hasHeader('Cache-Control') ? { 'Cache-Control': String(res.getHeader('Cache-Control')) } : {})
    } catch (e) {
      if (res.headersSent) { res.destroy(); return }
      res.removeHeader('Cache-Control')
      const { status, code, message, more } = sorry(e, `${way} ${name}`)
      json(res, status, { error: code, say: message, ...more }, status === 429 ? { 'Retry-After': String((more as { wait?: number }).wait ?? 5) } : {})
    } finally {
      log(`${way} ${name} ${res.statusCode} ${Date.now() - began} ms`)
    }
  }
}

/** an error for the log. a database puts names and values into its sentences, so those get cut out */
function plain(e: unknown) {
  const { name, code, message, stack } = (e ?? {}) as { name?: string; code?: string; message?: string; stack?: string }
  return [name, code, String(message ?? '').replace(/"[^"]*"|'[^']*'|\([^)]*\)/g, '(...)').slice(0, 200), ...(stack ?? '').split('\n').filter((l) => /^\s+at /.test(l)).slice(0, 6).map((l) => l.trim())].filter(Boolean).join(' ')
}
