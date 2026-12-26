// takes the good things out of the islands of the game, for the shelf and for Open: npm run ours -- <folder> ...
// a folder has one folder for every island with its plan.json in it. when an island is there more than once the newest one counts
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { read } from '../src/blocks/file.ts'
import { Drawing } from '../src/blocks/drawing.ts'
import { movedPart } from '../src/blocks/pencil/shapes.ts'
import type { Block, Part, Plan } from '../src/blocks/plan.ts'
import { LAID, isFloor, isLink } from '../src/blocks/plan.ts'
import { shifted } from '../src/blocks/moved.ts'
import { fileOf, small } from './small.ts'

const OUT = new URL('../public/ours/', import.meta.url), folder = OUT.pathname.replace(/^\/(\w:)/, '$1')
/** words that don't say what something is */
const DULL = 'left right back front middle up down there above below first second third low lower upper top big small round dock the a an of in on at with and lamp lamps light lights flower flowers tree rock bench chair railing fence ivy post posts pole poles roof wall walls board crate table bush hedge sign stand spill things pot poster coins gold bands landing square'.split(' ')
/** a name that means nothing without the island round it */
const NOT = ['warehouse walls', 'stores below', 'paw', 'steam pipe', 'orange corner', 'runway light', 'pot fire', 'crank', 'roof windows', 'jars', 'paper', 'laces', 'web', 'heel of the glove', 'thumb', 'pointer', 'pinky', 'cans', 'apples', 'deck', 'train', 'upper store', 'posts of the pier', 'flag on the top', 'judge\'s chair', 'side', 'footlights', 'open lid with a mirror', 'brass crank', 'a new stage light in its box', 'paw wall', 'white banner with a black paw', 'curtain right', 'teal player right', 'small pink umbrella', 'small painted rock', 'back goal']
/** a piece of something bigger, or the same thing once more */
const PIECE = /^(other|another|second|empty|tears)\b|\b(rim|edge|fingers?|legs?|rod|hinge)\b|^.$|^(white|orange|blue|red|green|yellow|violet) (paint|pool)$/
const said = (b: Block) => (b.name ?? '').replace(/\s*\d+$|\s(one|two|three|four|five|six|above|left|right)$/, '').replace(/^(the|left|right) (?=\w)/, '').trim()
const words = (s: string) => s.toLowerCase().split(/[^a-z]+/).filter((w) => w)
const good = (b: Block) => !isFloor(b) && !isLink(b) && !LAID.includes(b.kind) && b.kind !== 'beach' && !!b.at && !NOT.includes(said(b)) && !PIECE.test(said(b)) && words(said(b)).some((w) => !DULL.includes(w))

/** what the page needs of an island. who stands on it and how they look stays in the game */
const KEPT = ['id', 'name', 'size', 'beach', 'rocks', 'spots', 'blocks'] as const

/** how low a part goes */
const low = (p: Part) => Math.min(...[p.at?.[2], p.box?.[2], (p.cylinder ?? p.cone)?.[2], p.dome?.[2], p.ring?.[2], p.ball && p.ball[2] - p.ball[3], ...(p.beam ?? p.panel ?? []).map((q) => q[2]), p.bulb?.[2]].filter((v) => v !== undefined))
/** how far a thing goes to the sides */
const wide = (b: Block) => Math.max(...(b.size ?? [2, 2]).map((v) => v / 2), ...(b.parts ?? []).flatMap((p) => [p.box?.slice(0, 2), p.box?.slice(3, 5), (p.cylinder ?? p.cone ?? p.dome ?? p.ball ?? p.ring ?? p.at)?.slice(0, 2), ...(p.beam ?? p.panel ?? []).map((q) => q.slice(0, 2))].flatMap((q) => q ?? []).map(Math.abs)))

/** the thing on flat ground with whatever belongs to it, like the fire under the pot */
function taken(b: Block, all: Block[]): Block[] {
  const [x, y] = b.at!, mine = words(said(b)), more = all.filter((q) => q !== b && ['fire', 'lights', 'flag'].includes(q.kind) && q.at && Math.hypot(q.at[0] - x, q.at[1] - y) < wide(b) && words(said(q)).some((w) => mine.includes(w)))
  return [b, ...more].map((q) => {
    const { z: _z, on, ...rest } = shifted(q, -x, -y), lift = q === b && q.parts ? Math.min(...q.parts.map(low)) : 0
    return { ...rest, name: said(q), ...(q !== b && on ? { on } : {}), ...(lift > 0.5 ? { parts: q.parts!.map((p) => movedPart(p, 0, 0, -lift)) } : {}) } as Block
  })
}

const newest = new Map<string, { plan: Plan; when: number }>()
for (const f of process.argv.slice(2))
  for (const n of existsSync(f) ? readdirSync(f) : []) {
    const file = join(f, n, 'plan.json')
    if (!existsSync(file)) continue
    try {
      const plan = read(readFileSync(file, 'utf8')), when = statSync(file).mtimeMs, old = newest.get(plan.name)
      if (!old || old.when < when) newest.set(plan.name, { plan, when })
    } catch (e) {
      console.log(`${file}: ${(e as Error).message}`)
    }
  }
if (!newest.size) throw new Error('there is no plan.json in these folders. npm run ours -- <folder with the islands> ...')

rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })
const d = new Drawing(), isles: { id: string; name: string; things: { id: string; name: string; blocks: Block[] }[] }[] = []
for (const { plan } of [...newest.values()].sort((a, b) => a.plan.name.localeCompare(b.plan.name))) {
  const id = fileOf(plan.name)
  writeFileSync(join(folder, `${id}.json`), JSON.stringify(Object.fromEntries(KEPT.filter((k) => plan[k] !== undefined).map((k) => [k, plan[k]]))))
  small(new URL(`${id}.png`, OUT), d.draw(plan), 150, 100)
  const best = new Map<string, Block>()
  for (const b of plan.blocks.filter(good)) if ((b.parts?.length ?? 0) >= (best.get(said(b))?.parts?.length ?? 0)) best.set(said(b), b)
  const things = [...best.values()].map((b) => ({ id: `${id}-${fileOf(said(b))}`, name: said(b), blocks: taken(b, plan.blocks) }))
  for (const t of things) small(new URL(`${t.id}.png`, OUT), d.draw({ id: 'thing', name: t.name, blocks: t.blocks, beach: false, rocks: false }), 104, 66, true)
  isles.push({ id, name: plan.name, things })
  console.log(`${plan.name}: ${things.map((t) => t.name + (t.blocks.length > 1 ? ` (${t.blocks.length})` : '')).join(', ')}`)
}
writeFileSync(join(folder, 'things.json'), JSON.stringify(isles))
console.log(`${isles.length} islands, ${isles.reduce((s, i) => s + i.things.length, 0)} things`)
