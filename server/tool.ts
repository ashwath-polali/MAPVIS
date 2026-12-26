import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'
import { back, backup, backups, shown, thin } from './backup.ts'
import { bringIn } from './bring.ts'
import { there } from './db.ts'
import * as groups from './groups.ts'
import { down, up } from './move.ts'
import { bring } from './names.ts'
import { infoOf, night, nights, timeOf } from './night.ts'
import { again, hash, made, signUp } from './people.ts'
import { sizeOf, wideOf } from './png.ts'
import { store } from './save.ts'
import { folderOf, start, storage, whoRuns } from './start.ts'
import { sha256, token } from './vault.ts'

// what only the one who runs MAPVIS does. without an address in DATABASE_URL it's all about the folder on this laptop, and that's the one npm start opens when there is one
const real = path.join(homedir(), 'MAPVIS-data')
if (!process.env.MAPVIS_DATA && existsSync(real)) process.env.MAPVIS_DATA = real

const HELP = `npm run server tables                           makes all the tables in an empty database
npm run server first <nickname> <group> <folder>    the first account, his group, and the places on its ocean out of the islands repo. it takes the password out of MAPVIS_PASSWORD, or it makes one
npm run server up <folder> [replace]            everything in a folder like MAPVIS-data goes onto the internet: into the database in DATABASE_URL and into the storage. only into an empty one, or with replace into any.
                                                when it breaks off you type it again
npm run server down [folder] [night]            a whole backup of the one on the internet goes into a folder, the way it is now or the way it was in one of its nights. without a folder it lists the nights
npm run server backup                           writes a backup now. it happens by itself before every start and once a day, and on the internet every night
npm run server back [name]                      lists the backups in the folder, and with a name it brings that one back. "last" is the newest one, and a zip out of another folder works too
npm run server password <nickname>              a new password for somebody no owner can help, like an owner
npm run server bring <folder> <nickname> [group id]     an island that's a folder already goes into MAPVIS and into the game
npm run server beside <folder>                  what only MAPVIS has of an island that's in the game goes in: <island>/idea.json, and the scenes that scripts/scenes.py makes in <island>/tool
npm run server style <folder>                   the pictures of the game that show the painter how everything has to look go into the storage
npm run server show <folder>                    the paintings of finished islands that the pages show go into the storage, as webp and at most 640 wide
npm run server awake                            asks the database and the storage something, because free ones that nobody uses can be gone one day`

const [what, first, second, third] = process.argv.slice(2), online = !!process.env.DATABASE_URL
const say = (line: string) => console.log(line)
// Ctrl C still leaves everything clean behind
process.once('SIGINT', () => process.exit(130))
/** what went wrong in one sentence and not in twenty lines of code */
const plainly = (work: Promise<unknown>) => work.catch((e: Error & { code?: string; $metadata?: { httpStatusCode?: number } }) => {
  const said = e.$metadata?.httpStatusCode
  console.error(said ? `The storage said ${e.name} (${said}).${said < 500 ? ' Something is wrong with S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID or S3_SECRET_ACCESS_KEY.' : ''}` : e.message || e.code || e.name)
  process.exitCode = 1
})

if (what === 'tables') {
  const address = process.env.DATABASE_URL
  if (!address) throw new Error('There is no address in DATABASE_URL, and the folder on this laptop makes its own tables.')
  const db = await there(address), had = await db.one("select 1 from information_schema.tables where table_schema = current_schema() and table_name = 'users'")
  if (!had) await db.tables()
  await db.close()
  // tables from an older MAPVIS get what's new, the same way the server does it when it starts
  const now = await there(address, true)
  await now.one('select 1 yes')
  await now.close()
  console.log(had ? 'It has tables already, and everything that is new is in there now.' : 'The tables are there.')
} else if (what === 'up' && first) {
  await plainly(up(process.env, first, second === 'replace', say).then((fine) => { if (!fine) process.exitCode = 1 }))
} else if (what === 'down') {
  const files = storage()
  if (!first) {
    if (!online || !process.env.S3_BUCKET) throw new Error("There is no address in DATABASE_URL or no name in S3_BUCKET, so there's nobody to ask.")
    const all = await nights(files)
    console.log(all.length ? `These are the nights. npm run server down <folder> <night> brings one down.\n` : 'There are no backups in the storage yet.')
    for (const n of all) { const i = await infoOf(files, n); console.log(`${n}   ${timeOf(n).toLocaleString('en-US')}, ${i.maps} maps, ${i.live} in the game, ${i.people} ${i.people === 1 ? 'person' : 'people'}, ${i.files.length} files`) }
  } else {
    const all = second ? await nights(files) : [], name = second && (second === 'last' ? all[0] : all.find((n) => n.startsWith(second)))
    if (second && !name) throw new Error(`There's no night called ${second}. npm run server down lists them.`)
    const got = await down(process.env, first, name ?? null, say), at = path.resolve(first)
    console.log(`That's ${path.join(at, 'backups', got.name)}, and its pictures are in ${path.join(at, 'files')}.\nTo open it here, set MAPVIS_DATA to a new folder, type  npm run server back ${path.join(at, 'backups', got.name)}  and then  npm start`)
    if (got.lost.length) { console.log(`${got.lost.length} files of it are gone or broken: ${got.lost.slice(0, 5).join(', ')}`); process.exitCode = 1 }
  }
} else if (what === 'first' && first && second && third) {
  const site = await start(), said = process.env.MAPVIS_PASSWORD, pass = said || made()
  const had = await site.db.one('select id from users where lower(nick) = lower($1)', [first]), id = had?.id ?? await signUp(site, first, pass), me = await again(site.db, id)
  if (!had) console.log(`${first} has an account now.${said ? '' : ` The password is ${pass}`}`)
  const group = (await site.db.one('select id from groups where owner_id = $1 and name = $2', [id, second]))?.id ?? await groups.start(site, me, { name: second, about: 'We build the islands of the BLHS Island Explorer.' })
  await site.db.run('update users set home_id = $2 where id = $1', [id, group])
  await groups.setOcean(site, me, group, JSON.parse(readFileSync(path.join(third, 'places.json'), 'utf8')))
  // the repo of the game shows this key, and then it may put its islands in here
  const at = path.join(folderOf(), 'game-key'), key = token()
  if (!existsSync(at)) { await site.db.run('update groups set game_key = $2, most = 400 where id = $1', [group, sha256(key)]); writeFileSync(at, key) }
  console.log(`${second} is his, with ${(await site.db.one('select jsonb_array_length(places->$2) n from groups where id = $1', [group, 'places']))!.n} places on its ocean.`)
  await site.db.close()
} else if (what === 'backup' && online) {
  const db = await there(process.env.DATABASE_URL!), did = await night(db, storage())
  await db.close()
  console.log(`That's ${did.name} in the storage, with ${did.info.maps} maps, ${did.info.people} people and ${did.rows} rows.`)
} else if (what === 'back' && online && !first?.endsWith('.zip')) {
  console.log('This one is only for a folder on this laptop. For the one on the internet there are three steps:\nnpm run server down <folder> <night>\nnpm run server back <the zip it made>, with MAPVIS_DATA set to a new folder\nnpm run server up <that new folder> replace')
} else if (what === 'backup') {
  const site = await start(), name = await backup(folderOf(), site.db)
  thin(folderOf())
  await site.db.close()
  console.log(`That's ${name}, in ${path.join(folderOf(), 'backups')}`)
} else if (what === 'back') {
  const all = backups(folderOf()), name = first === 'last' ? all[0] : first?.endsWith('.zip') && existsSync(first) ? path.resolve(first) : all.find((n) => n.startsWith(first ?? '-'))
  if (!first || !name) console.log(all.length ? `${first ? `There's no backup called ${first}. ` : ''}Type  npm run server back  and one of these names after it:\n\n${shown(folderOf()).join('\n')}` : `There are no backups in ${folderOf()} yet.`)
  else if (whoRuns(folderOf())) console.log('MAPVIS still runs. Close it first, and then type this again.')
  else {
    const b = await back(folderOf(), name)
    console.log(`It's the way it was in ${b.name.slice(0, -4)}: ${b.maps} islands and ${b.people} ${b.people === 1 ? 'person' : 'people'}.${b.lost.length ? ` ${b.lost.length} pictures of it are gone or broken: ${b.lost.slice(0, 5).join(', ')}` : ' All of its pictures are there.'}`)
    if (b.before) console.log(`What was there before is in ${b.before}.`)
  }
} else if (what === 'password' && first) {
  const site = await start(), fresh = made()
  const u = await site.db.one('update users set pass = $2, new_pass = true, tries = 0, tried_at = null where lower(nick) = lower($1) returning id', [first, await hash(fresh, site.work)])
  if (u) await site.db.run('delete from sessions where user_id = $1', [u.id])
  if (u) await site.db.run('delete from keys where user_id = $1', [u.id])
  console.log(u ? `The new password is ${fresh}. Whoever signs in with it has to pick an own one first.` : `Nobody is called ${first}.`)
  await site.db.close()
} else if (what === 'bring' && first && second) {
  const site = await start(), u = await site.db.one('select id from users where lower(nick) = lower($1)', [second])
  if (!u) console.log(`Nobody is called ${second}.`)
  else {
    const got = await bringIn(site, first, { by: u.id, group: third, live: true })
    console.log(`It's in MAPVIS as ${got.slug}, version ${got.version}.`)
  }
  await site.db.close()
} else if (what === 'beside' && first) {
  const site = await start(), did: string[] = []
  for (const slug of readdirSync(first)) {
    const come = ['idea.json', 'tool/stage.json', 'tool/stage-2.json', 'tool/stage-3.json', 'tool/stage-4.json'].filter((f) => existsSync(path.join(first, slug, f))).map((f) => bring(f, readFileSync(path.join(first, slug, f), 'utf8'))), m = come.length && await site.db.one('select id from maps where slug = $1 and live is not null and gone_at is null', [slug])
    if (!m) continue
    await store(site, `maps/${m.id}`, {}, come)
    // nobody drew these, so it isn't a new version
    await site.db.run('update maps set files = files || $2::jsonb where id = $1', [m.id, JSON.stringify(Object.fromEntries(come.map((c) => [c.name, [c.sha, c.body.length]])))])
    did.push(slug)
  }
  await site.db.close()
  console.log(`${did.length} islands have it now: ${did.join(', ')}`)
} else if (what === 'style' && first) {
  const files = storage(), names = readdirSync(first).filter((f) => /^[a-z0-9][a-z0-9-]*\.png$/.test(f))
  for (const f of names) {
    const b = readFileSync(path.join(first, f))
    if (!sizeOf(b)) throw new Error(`${f} isn't a png.`)
    await files.put(`style/${f}`, b)
  }
  console.log(`${names.length} pictures are in the storage: ${names.join(', ')}`)
} else if (what === 'show' && first) {
  const files = storage(), names = readdirSync(first).filter((f) => /^[a-z0-9][a-z0-9-]*\.webp$/.test(f))
  for (const f of names) {
    const b = readFileSync(path.join(first, f)), wide = wideOf(b)
    if (!wide || wide > 640) throw new Error(wide ? `${f} is ${wide} pixels wide, and 640 is the most.` : `${f} isn't a webp.`)
    await files.put(`show/${f}`, b)
  }
  console.log(`${names.length} pictures are in the storage: ${names.join(', ')}`)
} else if (what === 'awake') {
  const address = process.env.DATABASE_URL
  if (!address || !process.env.S3_BUCKET) throw new Error("There is no address in DATABASE_URL or no name in S3_BUCKET, so there's nobody to ask.")
  const db = await there(address)
  await db.one('select 1 yes')
  await db.close()
  if (!(await storage().get('style/island.png'))) throw new Error('The storage answers, but the pictures for the painter are gone. npm run server style puts them back.')
  console.log('The database and the storage are there.')
} else console.log(HELP)
