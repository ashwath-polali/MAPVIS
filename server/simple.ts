import type { Row } from './db.ts'
import { mask } from './png.ts'
import type { Spot } from './spots.ts'

// a live map the way a game that isn't ours can use it: one picture, and one json with the floor, the people and the things. nobody has to know how MAPVIS keeps it

const CELL = 8

/** x and y are the middle of the feet, in pixels of the picture */
export interface Somebody { name: string; label?: string; x: number; y: number; /** how big it is on the picture */ width?: number; height?: number; facing?: string; image?: string }
export interface Simple {
  name: string; title: string; version: number; width: number; height: number; picture: string
  /** where whoever plays starts */
  start: [number, number]
  /** the picture in squares of so many pixels, one letter each: . is floor and # is where nobody can walk */
  floor: { cell: number; rows: string[] }
  people: Somebody[]
  things: Somebody[]
  /** spots with a name and nothing to see on them, like a door */
  places: Somebody[]
}

/** the floor in squares. where two floors are next to each other without stairs the lower one is closed there, so whoever stays on the dots never walks up a wall */
export function squares(levels: Buffer, step: number, cell = CELL): string[] {
  const { w, h, data } = mask(levels), cols = Math.ceil(w / cell), rows = Math.ceil(h / cell), high = new Array<number>(cols * rows).fill(0)
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const seen = new Map<number, number>()
    let all = 0, on = 0
    for (let y = r * cell; y < Math.min(h, (r + 1) * cell); y++) for (let x = c * cell; x < Math.min(w, (c + 1) * cell); x++) {
      const v = data[y * w + x]
      all++
      if (v) { on++; seen.set(v, (seen.get(v) ?? 0) + 1) }
    }
    if (on * 2 >= all) high[r * cols + c] = [...seen].sort((a, b) => b[1] - a[1])[0][0]
  }
  const shut = new Set<number>(), wall = (a: number, b: number) => { if (high[a] && high[b] && Math.abs(high[a] - high[b]) > step) shut.add(high[a] < high[b] ? a : b) }
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const i = r * cols + c; if (c + 1 < cols) wall(i, i + 1); if (r + 1 < rows) wall(i, i + cols) }
  return Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => (high[r * cols + c] && !shut.has(r * cols + c) ? '.' : '#')).join(''))
}

interface Asset { id?: unknown; group?: unknown; x?: unknown; y?: unknown; src?: unknown; frames?: unknown; facing?: unknown; scaleX?: unknown; scaleY?: unknown; srcAt?: unknown; framesAt?: unknown }
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)

/** at gives the address of a file of the map, or nothing when it isn't there */
export function simple(m: { slug: string; title: string; version: number }, map: Row, levels: Buffer, assets: Row | null, spots: Spot[], at: (name: string) => string | undefined): Simple {
  const all = (Array.isArray(assets?.assets) ? assets!.assets : []) as Asset[], label = (id: string) => spots.find((s) => s.name === id || (s as { placement?: string }).placement === id)?.label
  const one = (a: Asset): Somebody => {
    const id = String(a.id), says = label(id), first = typeof a.src === 'string' ? a.src : Array.isArray(a.frames) ? String(a.frames[0]) : '', box = (Array.isArray(a.srcAt) ? a.srcAt : Array.isArray(a.framesAt) && Array.isArray(a.framesAt[0]) ? a.framesAt[0] : []) as unknown[], w = num(box[2]), h = num(box[3]), image = first && at(`map/${first}`)
    return { name: id, ...(says && { label: says }), x: num(a.x) ?? 0, y: num(a.y) ?? 0, ...(w && h && { width: Math.round(w * (num(a.scaleX) ?? 1)), height: Math.round(h * (num(a.scaleY) ?? 1)) }), ...(typeof a.facing === 'string' && { facing: a.facing }), ...(image && { image }) }
  }
  const people = all.filter((a) => a.group === 'people').map(one), things = all.filter((a) => a.group !== 'people').map(one), spot = (s: Spot): Somebody => ({ name: s.name, ...(s.label && { label: s.label }), x: s.x, y: s.y })
  const host = spots.find((s) => s.name === 'host')
  if (host && !people.some((p) => p.name === 'host')) people.unshift(spot(host))
  const begin = spots.find((s) => s.kind === 'spawn'), start = Array.isArray(map.spawn) ? map.spawn : begin ? [begin.x, begin.y] : [0, 0]
  return {
    name: m.slug, title: m.title, version: m.version, width: Number(map.w) || 0, height: Number(map.h) || 0, picture: at('map/scene.png') ?? '', start: [Number(start[0]) || 0, Number(start[1]) || 0],
    floor: { cell: CELL, rows: squares(levels, Number(map.encoding?.stepTolerance ?? 10)) }, people, things, places: spots.filter((s) => s.name !== 'host' && s.kind !== 'spawn').map(spot),
  }
}

/** the program somebody runs next to his game. it's the same for everybody, only the address of this MAPVIS is in it. node 18 can do all of it by itself */
export const getMaps = (here: string) => `// gets every live map out of MAPVIS and puts it into the folder maps
// the first time: node get-maps.mjs <key>     after that: node get-maps.mjs
// maps/<name>/picture.png is the map. maps/<name>/map.json says where somebody can walk, who stands where and what else is on it
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'

const from = ${JSON.stringify(here)}, note = 'mapvis-key.txt'
const said = process.argv.slice(1).find((a) => /^[\\w-]{43}$/.test(a)), key = said ?? (await readFile(note, 'utf8').catch(() => '')).trim()
const stop = (say) => { console.error(say); process.exit(1) }
if (!key) stop('This needs the key of your maps. Make one in MAPVIS on the page Settings, then run: node get-maps.mjs <key>')

async function get(url) {
  const r = await fetch(url, { headers: { Authorization: 'Bearer ' + key } }).catch(() => stop('MAPVIS does not answer at ' + from + '. Is it running?'))
  if (r.status === 401) stop('This key does not work any more. Make a new one in MAPVIS on the page Settings, then run: node get-maps.mjs <key>')
  if (!r.ok) stop('MAPVIS said ' + r.status + ' to ' + url)
  return r
}
/** a file is there completely or not at all, so a game that reads it right now never gets half of one */
async function put(file, what) { await writeFile(file + '.new', what); await rename(file + '.new', file) }
const load = async (url, file) => put(file, Buffer.from(await (await get(url)).arrayBuffer()))

const { maps } = await (await get(from + '/api/v1/game')).json(), live = maps.filter((m) => m.live !== null)
if (said) {
  await put(note, key + '\\n')
  console.log('The key is in ' + note + ' now, so next time it is only: node get-maps.mjs')
}
let fresh = 0
for (const m of live) {
  const to = path.join('maps', m.slug), had = await readFile(path.join(to, 'map.json'), 'utf8').then(JSON.parse).catch(() => null)
  if (had?.version === m.live) continue
  const map = await (await get(from + '/api/v1/game/' + m.slug)).json()
  await mkdir(path.join(to, 'things'), { recursive: true })
  await load(map.picture, path.join(to, 'picture.png'))
  map.picture = 'picture.png'
  for (const one of [...map.people, ...map.things]) if (one.image) {
    const file = 'things/' + one.name.replace(/[^\\w-]+/g, '-') + '.png'
    await load(one.image, path.join(to, file))
    one.image = file
  }
  // the json comes last. when something stops this in the middle, the next time gets the whole map again
  await put(path.join(to, 'map.json'), JSON.stringify(map, null, 2) + '\\n')
  console.log((had ? 'changed  ' : 'new      ') + m.title + ', version ' + m.live + ', in ' + to)
  fresh++
}
console.log(!live.length ? 'No map is live yet. Press Make it live on the page of a map.' : fresh ? fresh + ' of ' + live.length + ' maps came.' : 'Nothing new. All ' + live.length + ' maps are here already.')
`
