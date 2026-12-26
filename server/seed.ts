import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'
import { bringIn } from './bring.ts'
import type { Row } from './db.ts'
import * as groups from './groups.ts'
import { changeFolder, makeFolder } from './home.ts'
import { built } from './lighthouse.ts'
import { builder, make } from './maps.ts'
import { again, signUp } from './people.ts'
import { ask, answer, note } from './reviews.ts'
import { save } from './save.ts'
import { CAMERA, CRADLE, GUITAR } from './seed-islands.ts'
import type { Me } from './site.ts'
import { start } from './start.ts'
import { make as makeThing } from './things.ts'

// npm run seed: a group with made up people, so there's something to look at. only for a database in a folder

export const PASSWORD = 'island-time'

if (process.env.DATABASE_URL || process.env.DATABASE_POOLED_URL) {
  console.error('This is only for the database on this laptop, because everybody knows the password of these people.')
  process.exit(1)
}

/** the folder of the islands repo, when it's on this laptop */
const near = [process.env.BLHS_ISLANDS, '../blhs-islands', path.join(homedir(), 'blhs-islands')].find((d) => d && existsSync(path.join(d, 'islands')))
const text = (file: string) => (existsSync(file) ? readFileSync(file, 'utf8') : null)

const site = await start()
if (await site.db.one('select 1 from users limit 1')) {
  console.log('There are people in it already. Delete the folder .mapvis to start over.')
  await site.db.close()
  process.exit(0)
}

const someone = async (nick: string) => again(site.db, await signUp(site, nick, PASSWORD))
const [captain, marlin, coral, finn, pearl, skipper, guppy, sandy] = [await someone('captain'), await someone('marlin'), await someone('coral'), await someone('finn'), await someone('pearl'), await someone('skipper'), await someone('guppy'), await someone('sandy')]

const club = await groups.start(site, captain, { name: 'BLHS CS Club', about: 'We build the islands of the BLHS Island Explorer.' })
const { code } = await groups.link(site, captain, club, { on: true })
for (const p of [marlin, coral, finn, pearl, skipper, guppy, sandy]) await groups.join(site, p, code)
for (const p of [coral, finn, pearl, skipper]) await groups.role(site, captain, club, p.id, { role: 'member' })
await groups.role(site, captain, club, marlin.id, { role: 'helper' })
await groups.change(site, captain, club, { most: 400 })
// the rest of them hasn't started a lighthouse yet
await built(site, coral.id, { done: 12, of: 12 })
await built(site, pearl.id, { done: 7, of: 12 })

const places: Row = JSON.parse((near && text(path.join(near, 'places.json'))) || JSON.stringify({
  first: 'lighthouse', waters: [{ id: 'arts', name: 'Arts', x: 0, y: 0 }, { id: 'stem', name: 'Math, Science & Health', x: 2600, y: 0 }],
  places: [['band', 'Band', 'arts', 'ash'], ['drama', 'Drama Club', 'arts', 'ash'], ['choir-club', 'Choir', 'arts', 'free'], ['orchestra', 'Orchestra', 'arts', 'free'], ['yearbook', 'Yearbook', 'arts', 'free'], ['robotics', 'Panther Robotics', 'stem', 'ash'], ['calculus', 'Calculus', 'stem', 'free'], ['physics', 'Physics', 'stem', 'free'], ['statistics', 'Statistics', 'stem', 'free']]
    .map(([id, name, water, who], i) => ({ id, name, kind: 'class', years: { calculus: 2, physics: 1, statistics: 1 }[id] ?? 4, water, x: (i % 3) * 700 + (water === 'stem' ? 2600 : 0), y: Math.floor(i / 3) * 600, about: '', who })),
}))
await groups.setOcean(site, captain, club, places)
const spots = new Set(places.places.map((p: Row) => p.id)), free = places.places.filter((p: Row) => p.who === 'free').map((p: Row) => p.id)

// the finished islands, when the islands repo is next door
let done = 0
for (const name of near ? readdirSync(path.join(near, 'islands')).sort() : []) {
  const folder = path.join(near!, 'islands', name), said: Row = JSON.parse(text(path.join(folder, 'island.json')) ?? '{}')
  if (!existsSync(path.join(folder, 'map', 'scene.png')) || !existsSync(path.join(folder, 'map', 'map.json'))) continue
  const got = await bringIn(site, folder, { group: club, by: captain.id, spot: spots.has(said.spot) ? said.spot : null, title: said.name, live: true }).catch((e): string => { if (e.code === 'locked') return 'Its pictures are locked.'; if (e.status < 500) return e.message; throw e })
  // one island that can't come in doesn't keep all the others out
  if (typeof got === 'string') { console.log(`  ${said.name ?? name} stays out. ${got}`); continue }
  console.log(`  ${said.name ?? name} is in the game as ${got.slug}`)
  done++
}

/** an island somebody is still building */
const LAND = [[-15, 13], [-21, 5], [-19, -8], [-9, -19], [6, -20], [16, -12], [18, -3], [15, 9], [6, 15], [-6, 17]]
const plan = (name: string, ...more: Row[]) => JSON.stringify({ id: name.toLowerCase().replace(/\W+/g, '-'), name, blocks: [{ kind: 'land', name: 'grass', shape: LAND, h: 6 }, { kind: 'beach', wide: 4 }, ...more] })
async function building(who: Me, title: string, spot: string | undefined, files: Row, group: string | null = club) {
  const id = await make(site, who, { title, group: group ?? undefined, spot })
  await save(site, who, id, { base: 1, files })
  return id
}
/** a drawing with the name of the place it's for */
const drawn = (p: Row, id: string) => JSON.stringify({ ...p, id: name(id).toLowerCase().replace(/\W+/g, '-'), name: name(id) })
const name = (id: string) => places.places.find((p: Row) => p.id === id)?.name ?? id
const place = (id: string, i: number) => (free.includes(id) ? id : (free.filter((f: string) => !['yearbook', 'physics', 'orchestra'].includes(f))[i] as string))
const [a, b, c] = [place('yearbook', 0), place('physics', 1), place('orchestra', 2)]
const one = await building(coral, name(a), a, { 'plan.json': drawn(CAMERA, a), 'paint.txt': `ISLAND
An island with short bright green grass and a camera as big as a house on a hill. The camera is teal and cream, with a black lens, blue glass in it and a red button on top. In front of the hill is a square of cream tiles with three photos in white frames, taller than a door. Small photos hang on a string across it. Dark green firs stand behind the hill, and a sandy beach goes all the way around.

HOST
A grown woman with short red hair and round glasses, in a yellow rain jacket and blue pants, with a camera around her neck. While waiting, she wipes the lens of her camera with a small cloth.

TROPHY
a small camera with a gold lens
` })
await builder(site, coral, one, finn.id, true)
await ask(site, coral, one, { what: 'paint', says: 'I think the camera is done. Is the hill too high?' })
const two = await building(finn, name(b), b, { 'plan.json': drawn(CRADLE, b), 'paint.txt': `ISLAND
An island with short dark green grass and a giant Newton's cradle on a round square of light stone. Five steel balls hang from a golden frame, and the first one is pulled far out to the side. A waterfall comes down a high cliff behind it and runs past as a stream. In front is a cream ramp with a red ball on it.
` })
const asked = await ask(site, finn, two, { what: 'paint', says: 'First try.' })
await note(site, marlin, asked.id, { x: 330, y: 330, on: 'blocks', says: 'Nobody can walk under the balls. Leave a way through.' })
await answer(site, marlin, asked.id, { answer: 'not yet', words: 'I love the balls. Make some room to walk under them.' })
const three = await building(pearl, name(c), c, { 'plan.json': drawn(GUITAR, c), 'idea.json': JSON.stringify({
  about: 'You learn your first song on a guitar you can walk on.', big: 'A guitar as big as the island. Its neck is a bridge, and the hole in the middle is a pool.', game: 'Notes roll down the strings, and you jump on the right string before they get to you.',
  true: [{ what: 'You can start without ever having played before.', who: 'somebody who takes the class' }], host: { name: '', looks: 'A tall man with a gray ponytail, a flannel shirt and a pick behind his ear', yes: false },
}) })
await ask(site, pearl, three, { what: 'idea', says: 'Is a pool in a guitar too much?' })

// one that's finished and waits for the second yes
const band = near && path.join(near, 'islands', 'band')
if (band && existsSync(path.join(band, 'map', 'scene.png'))) {
  const got = await bringIn(site, band, { group: club, by: skipper.id, title: 'Jazz Night', slug: 'jazz-night' })
  await ask(site, skipper, got.id, { what: 'game', says: "It's painted and I walked over all of it." })
}

// and what people have on their own
const mine = await building(coral, 'My first island', undefined, { 'plan.json': plan('My first island') }, null)
const folder = await makeFolder(site, coral, { name: 'Tries' })
await changeFolder(site, coral, folder.id, { maps: [mine] })
await building(captain, 'Quiet harbor', undefined, { 'plan.json': plan('Quiet harbor', { kind: 'quay', name: 'quay', box: [14, -4, 21, 6], h: 1.5 }) }, null)
await makeThing(site, coral, { name: 'Tool shed', what: 'A small house for rakes and shovels', kind: 'shapes', files: { 'thing.json': JSON.stringify({ blocks: [{ kind: 'house', at: [0, 0], size: [6, 4], h: 4 }] }) } })
await makeThing(site, captain, { name: 'Market stand', what: 'A counter under striped cloth', kind: 'shapes', group: club, files: { 'thing.json': JSON.stringify({ blocks: [{ kind: 'stall', at: [0, 0], size: [2.8, 4] }] }) } })

console.log(`
The group BLHS CS Club is in it${done ? '' : `, without the finished islands, because ${near ? `there are none with a map in ${near}` : "the islands repo isn't next to this one"}.\n  BLHS_ISLANDS=<its folder> in front of npm run seed says where it is, after you deleted .mapvis`}.
  captain owns it, marlin is a helper, coral, finn, pearl and skipper are members, guppy and sandy want to join.
  All of them have the password ${PASSWORD}
  npm run dev, and sign in with one of them.`)
await site.db.close()
