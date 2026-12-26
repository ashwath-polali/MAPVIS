import { execFile } from 'node:child_process'
import { createReadStream, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { homedir } from 'node:os'
import path from 'node:path'
import { serve } from './app.ts'
import { backup, daily, sweep, thin } from './backup.ts'
import type { Db } from './db.ts'
import { folderOf, start } from './start.ts'
import { sha256, token } from './vault.ts'

// npm start: the built pages, the server and everybody's islands on one port of this laptop. the islands lie in a folder outside of the program, so a new MAPVIS can come and nothing of them moves

process.env.MAPVIS_DATA ||= path.join(homedir(), 'MAPVIS-data')
const folder = folderOf(), port = Number(process.env.PORT || 5460), root = path.resolve(import.meta.dirname, '..'), pages = path.join(root, 'dist')
/** a yes gets said after playing, so the built game runs in here too, and so does the code somebody handed in */
const first = (all: (string | undefined)[], has = '') => { const d = all.find((d) => d && existsSync(path.join(d, has))); return d && path.resolve(d) }
const game = first([process.env.GAME_DIR, path.join(folder, 'game'), path.join(homedir(), 'AdventureGame', 'dist')], 'index.html')
const islands = first([process.env.BLHS_ISLANDS, path.join(homedir(), 'blhs-islands')])
const KIND: Record<string, string> = {
  html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', webp: 'image/webp', svg: 'image/svg+xml', ttf: 'font/ttf', woff2: 'font/woff2',
  wasm: 'application/wasm', py: 'text/plain; charset=utf-8', txt: 'text/plain; charset=utf-8', ogg: 'audio/ogg', mp3: 'audio/mpeg', zip: 'application/zip',
}
const say = (l: string) => console.log(`${new Date().toTimeString().slice(0, 8)}  ${l}`)

/** the repo of the game shows this key when it takes the maps. it's written down again when it got lost */
async function keyOfTheGame(db: Db) {
  const at = path.join(folder, 'game-key'), has = existsSync(at) ? readFileSync(at, 'utf8').trim() : ''
  if (has && await db.one('select 1 from groups where game_key = $1', [sha256(has)])) return
  const all = await db.many("select id from groups where game_key is not null and kit = 'ocean'"), key = token()
  if (all.length !== 1) return
  await db.run('update groups set game_key = $2 where id = $1', [all[0].id, sha256(key)])
  writeFileSync(at, key)
}

if (!existsSync(path.join(pages, 'index.html'))) say('The pages aren\'t built yet, so only the game can talk to it. npm run build makes them.')
const site = await start().catch((e) => { console.error(e.message); process.exit(1) })
await keyOfTheGame(site.db)
// the repo next door reads its key out of the folder, so a new one from the settings has to be in there too, and the next start doesn't make another one
site.newKey = (was, key) => {
  const at = path.join(folder, 'game-key')
  if (!existsSync(at) || sha256(readFileSync(at, 'utf8').trim()) === was) writeFileSync(at, key)
}
// a start is when something can go wrong, so there's always a backup from right before it
say(`backup ${await backup(folder, site.db)}`)
if (thin(folder).length) await sweep(folder, site.db)
setInterval(() => void daily(folder, site.db).then((n) => n && say(`backup ${n}`)).catch((e) => say(`there's no backup from today. ${e.message}`)), 10 * 60_000).unref()

const answer = serve(site, (l) => { if (/ broke/.test(l) || / 5\d\d /.test(l)) say(l) })
/** gives somebody a file out of a folder. a way without an ending is a page, and that's always index.html */
function give(req: IncomingMessage, res: ServerResponse, from: string | undefined, way: string, gone = 404) {
  let file = path.join(from ?? '', way)
  if (!from || !file.startsWith(from + path.sep) || !existsSync(file) || statSync(file).isDirectory()) {
    if (!from || gone !== 404 || /\.\w{2,5}$/.test(way)) return void res.writeHead(gone).end()
    file = path.join(from, 'index.html')
  }
  const { size, mtimeMs } = statSync(file), tag = `"${size}-${Math.round(mtimeMs)}"`
  if (req.headers['if-none-match'] === tag) return void res.writeHead(304).end()
  res.writeHead(200, { 'Content-Type': KIND[path.extname(file).slice(1)] ?? 'application/octet-stream', 'Content-Length': size, 'Cache-Control': way.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache', ETag: tag, 'X-Content-Type-Options': 'nosniff' })
  if (req.method === 'HEAD') res.end()
  else createReadStream(file).on('error', () => res.destroy()).pipe(res)
}
const wayOf = (req: IncomingMessage) => { try { return decodeURIComponent(new URL(req.url ?? '/', 'http://here').pathname) } catch { return '/' } }
const web = createServer((req, res) => {
  const way = wayOf(req), code = /^\/code\/([a-z0-9-]+)\/((?:art\/|pictures\/)?[\w-]+\.(?:py|json|txt|png|webp))$/.exec(way)
  if (/^\/api(\/|$)/.test(way)) return void answer(req, res)
  // nobody handed in this one yet, and that's nothing to complain about in the console
  if (way.startsWith('/code/')) return code ? give(req, res, islands && path.join(islands, 'practice'), `/${code[1]}/${code[2]}`, code[2] === 'island.json' ? 204 : 404) : void res.writeHead(404).end()
  if (way.startsWith('/game/')) return give(req, res, game, way.slice(5))
  // where the islands folder is on this computer and what's in it, so nobody has to type that in for Open in VS Code
  if (way === '/computer.json') {
    const all = (f: string) => { try { return readdirSync(path.join(islands!, f)).map((n) => `${f}/${n}`) } catch { return [] } }
    return void res.writeHead(200, { 'Content-Type': KIND.json, 'Cache-Control': 'no-store' }).end(JSON.stringify(islands ? { islands: islands.replace(/\\/g, '/'), has: [...all('islands'), ...all('practice'), ...all('games')] } : {}))
  }
  give(req, res, pages, way)
})
// Play it opens the game at the next number, because all of its files ask for each other from the top of an address
const play = createServer((req, res) => {
  if (game) return give(req, res, game, wayOf(req))
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end(`The game isn't on this computer yet. A built one goes into ${path.join(folder, 'game')}.`)
})
play.on('error', (e: NodeJS.ErrnoException) => say(`Play it doesn't work, because ${e.code === 'EADDRINUSE' ? `something else uses http://localhost:${port + 1}` : e.message}`))
play.listen(port + 1, 'localhost')
web.on('error', async (e: NodeJS.ErrnoException) => {
  console.error(e.code === 'EADDRINUSE' ? `Something else runs at http://localhost:${port} already. Maybe it's MAPVIS, so open that first.` : e.message)
  await site.db.close()
  process.exit(1)
})
// only this laptop can open it. localhost is ::1 for some programs and 127.0.0.1 for others
web.listen(port, 'localhost', () => {
  // the repo of the game finds MAPVIS with this
  writeFileSync(path.join(folder, 'at'), `http://localhost:${port}`)
  say(`MAPVIS runs at http://localhost:${port} with ${folder}`)
  // start.cmd wants the page to come up by itself
  if (process.argv.includes('--open')) execFile(process.platform === 'win32' ? 'explorer' : process.platform === 'darwin' ? 'open' : 'xdg-open', [`http://localhost:${port}`], () => {})
})
const stop = async () => { web.close(); play.close(); await site.db.close().catch(() => {}); process.exit(0) }
for (const s of ['SIGTERM', 'SIGINT', 'SIGHUP', 'SIGBREAK'] as const) process.on(s, stop)
