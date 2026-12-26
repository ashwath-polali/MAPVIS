// writes down what "npm run paint" of the engine really sends, so orders.test.ts can hold our requests next to them. nothing goes to PixelLab,
// a server on this computer takes everything:   node tests/paint/record.mjs <engine> <folder with culinary-arts.txt, football.txt and drama-club.txt>
// those are the paint.txt of the finished islands with somebody made up under HOST. the hosts are real people, and how they look never goes into a repo
// the pictures of the game go to real/pictures, which git doesn't take, because everybody can read this repo. the test does less without them
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const [engine, folder] = process.argv.slice(2), REAL = path.join(path.dirname(fileURLToPath(import.meta.url)), 'real')
const WAYS = ['south', 'south-east', 'east', 'north-east', 'north', 'north-west', 'west', 'south-west'], WISH = 'The pot is too small.'
const { start } = await import(pathToFileURL(path.join(engine, 'scripts/paint/pretend.mjs')).href)
const lab = await start(), at = fs.mkdtempSync(path.join(os.tmpdir(), 'paint-record-')), sent = []

// everything goes through here on its way to the pretend one, and every letter of it is written down
const ear = http.createServer(async (q, r) => {
  const parts = []
  for await (const p of q) parts.push(p)
  const body = Buffer.concat(parts)
  if (q.method === 'POST') sent.push({ route: q.url.replace('/v2/', ''), body })
  const a = await fetch(new URL(q.url, lab.url), { method: q.method, headers: { authorization: q.headers.authorization ?? '', ...(body.length && { 'content-type': 'application/json' }) }, body: body.length ? body : undefined })
  const said = Buffer.from(await a.arrayBuffer())
  r.writeHead(a.status, { 'content-type': a.headers.get('content-type') ?? 'application/json' })
  r.end(said)
})
await new Promise((done) => ear.listen(0, '127.0.0.1', done))

const words = (name) => fs.readFileSync(path.join(folder, `${name}.txt`), 'utf8'), lies = (name) => path.join(engine, 'scripts/island-factory/islands', name)
const example = fs.readFileSync(path.join(engine, 'scripts/paint/example.txt'), 'utf8'), stage = path.join(lies('culinary-arts'), 'stage-guide.png')
const ALL = [['island'], ['game'], ['things'], ['host', 'pick', '1'], ['breathing'], ['busy'], ['face'], ['cover'], ['trophy']]
const ISLANDS = [
  { name: 'culinary-arts', island: 'Culinary Arts', words: words('culinary-arts'), factory: lies('culinary-arts'), kinds: ALL },
  { name: 'bandstand-1', island: 'Band', words: example, factory: lies('bandstand-1'), stage, kinds: ALL },
  // people on the sheet, a room without sun and a place at night are asked for in another way
  { name: 'football', island: 'Football', words: words('football'), factory: lies('football'), kinds: [['game'], ['things']] },
  { name: 'drama-club', island: 'Drama Club', words: words('drama-club'), factory: lies('drama-club'), kinds: [['game']] },
  { name: 'at-night', island: 'Band', words: example.replace(/^GAME\s*\r?\n/m, (head) => `${head}It is seen at night. `), factory: lies('bandstand-1'), stage, kinds: [['game']] },
]
fs.mkdirSync(path.join(at, 'keys'), { recursive: true })
fs.writeFileSync(path.join(at, 'keys/test-allowed.json'), '{"generations": 1000, "words": "a server that only writes down"}')

function paint(...args) {
  const child = spawn(process.execPath, ['scripts/paint/paint.mjs', ...args], { cwd: engine, env: { ...process.env, HOME: at, USERPROFILE: at, PIXELLAB_PRETEND: `http://127.0.0.1:${ear.address().port}`, PIXELLAB_KEY_FILE: path.join(at, 'keys/test.txt'), PAINT_FOLDER: path.join(at, 'factory'), BLHS_ISLANDS: path.join(at, 'repo'), PAINT_PACE: '0.02' } })
  let text = ''
  child.stdout.on('data', (d) => { text += d })
  child.stderr.on('data', (d) => { text += d })
  return new Promise((done) => child.on('close', () => done(text)))
}
const sha = (b) => createHash('sha256').update(b).digest('hex')

for (const i of ISLANDS) {
  const repo = path.join(at, 'repo/islands', i.name), home = path.join(at, 'factory', i.name), to = path.join(REAL, i.name)
  for (const f of [repo, home, to, path.join(REAL, 'pictures', i.name, 'host')]) fs.mkdirSync(f, { recursive: true })
  fs.writeFileSync(path.join(repo, 'island.json'), JSON.stringify({ name: i.island, about: 'You cook.' }))
  fs.writeFileSync(path.join(repo, 'paint.txt'), i.words)
  // the drawing an island was asked with, which is here already. the one in its folder may be another one by now
  const asked = [path.join(to, 'plan.json'), path.join(i.factory, 'plan.json')].find((f) => fs.existsSync(f))
  const { host, ...plan } = JSON.parse(fs.readFileSync(asked, 'utf8'))
  fs.writeFileSync(path.join(home, 'plan.json'), JSON.stringify(plan))
  fs.copyFileSync(i.stage ?? path.join(i.factory, 'stage-guide.png'), path.join(home, 'stage-guide.png'))
}
const out = {}
for (const i of ISLANDS) {
  const home = path.join(at, 'factory', i.name), to = path.join(REAL, i.name), all = out[i.name] = []
  for (const [what, ...pick] of i.kinds) {
    for (const again of [[], ['again', '--because', WISH]]) {
      const before = sent.length, text = await paint(i.name, what, ...again, '--spend')
      const got = sent.slice(before), paid = Number(/This costs ([\d.]+) /.exec(text)?.[1]), long = /(\d+) letters too long/.exec(text)?.[1]
      if (!got.length && !long) throw new Error(`${i.name} ${what}: ${text}`)
      if (long) all.push({ what, round: again.length ? 2 : 1, wish: WISH, long: Number(long) })
      for (const s of got) {
        const b = JSON.parse(s.body.toString('utf8'))
        all.push({ what: s.route === 'create-character-v3' ? 'style' : what, round: again.length ? 2 : 1, ...(again.length && { wish: WISH }), paid, route: s.route, ...(b.direction && what === 'breathing' && { part: b.direction }), ...(b.style_character_id && { person: b.style_character_id }), ...(b.seed && { seed: b.seed }), bytes: s.body.length, sha: sha(s.body), shape: sha(JSON.stringify(b, (k, v) => (k === 'base64' ? '' : v))), says: b.description })
      }
      if (!again.length && pick.length) {
        const said = await paint(i.name, what, ...pick)
        if (!said.includes('in place now')) throw new Error(said)
      }
    }
  }
  const take = (from, to_) => { if (fs.existsSync(path.join(home, from))) fs.copyFileSync(path.join(home, from), to_) }
  for (const [from, name] of [['plan.json'], ['stage-guide.png'], ['tries/requests/island-1/guide.png', 'guide.png']]) take(from, path.join(to, name ?? from))
  for (const w of WAYS) take(`host/rotations/${w}.png`, path.join(REAL, 'pictures', i.name, `host/${w}.png`))
  fs.writeFileSync(path.join(to, 'paint.txt'), i.words)
}
fs.writeFileSync(path.join(REAL, 'requests.json'), `{\n${Object.entries(out).map(([k, v]) => ` "${k}": [\n${v.map((x) => `  ${JSON.stringify(x)}`).join(',\n')}\n ]`).join(',\n')}\n}\n`)
fs.writeFileSync(path.join(REAL, '.gitignore'), 'pictures/\n')
// and the ones that show the painter what the game looks like
const F = 'scripts/island-factory', OURS = { island: `${F}/islands/plaza-1/raw`, evening: `${F}/props/evening`, sea: `${F}/props/sea`, place: 'scripts/paint/pictures/place', ...Object.fromEntries(['apple', 'stamp', 'torch', 'crest'].map((k) => [`keepsake-${k}`, `scripts/paint/pictures/keepsake-${k}`])), ...Object.fromEntries(WAYS.map((w) => [`person-${w}`, `${F}/islands/atlas-1/host/rotations/${w}`])), ...Object.fromEntries(['spanish-teacher', 'track-coach', 'boy-sweater', 'track-captain', 'orchestra-director', 'geography-teacher'].map((f) => [`face-${f}`, `public/art/portraits/${f}`])) }
fs.mkdirSync(path.join(REAL, 'pictures/style'), { recursive: true })
for (const [name, from] of Object.entries(OURS)) fs.copyFileSync(path.join(engine, `${from}.png`), path.join(REAL, 'pictures/style', `${name}.png`))
console.log(`${sent.length} requests written down, ${lab.asked.length} arrived at the pretend one, ${lab.charged} generations that nobody paid`)
await lab.close()
ear.closeAllConnections()
ear.close()
fs.rmSync(at, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
