import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import type { Row } from './db.ts'
import { bring as look, fits, KINDS, ending, type Brought } from './names.ts'
import { No } from './no.ts'
import { publish } from './publish.ts'
import { keep, store } from './save.ts'
import type { Site } from './site.ts'
import { nameFor, rightSpots } from './spots.ts'

export interface Where { user?: string; group?: string; by: string; spot?: string | null; title?: string; slug?: string; /** puts it into the game too */ live?: boolean }

/** what an island says in extras about its painting. the rest of it belongs to the code */
const OF_THE_MAP = ['air', 'now_and_then', 'ground', 'ground_by_color', 'patches', 'stairs', 'dock']
/** the drawings of the islands that were in the game before MAPVIS */
const DRAWN = /* @__PURE__ */ new URL('../public/ours/', import.meta.url)
const read = (file: string | URL) => (existsSync(file) ? readFileSync(file, 'utf8') : '')

/** a map.json from outside, in what the pages need: its spots, its number, and the rest. what the game calls it stays in there, because python and saved games know the map by that */
export function apart(map: Row) {
  const { anchors = [], provenance: _, version, slug, called, ...rest } = map
  return { spots: rightSpots(anchors.map((a: Row) => ({ ...a, name: nameFor(a.name) }))), version, slug, rest: { ...rest, called: called ?? { id: rest.id, ...(slug && { slug }), title: rest.title } } as Row }
}

/** an island that's a folder already, from the islands repo or the way the old mapvis gave it out. it keeps its name and its version */
export async function bringIn(site: Site, folder: string, w: Where): Promise<{ id: string; slug: string; version: number | null }> {
  const old = existsSync(path.join(folder, 'manifest.json')), at = (n: string) => path.join(folder, n)
  const names = old ? (readdirSync(folder, { recursive: true }) as string[]).filter((n) => n !== 'manifest.json') : ['map', 'pictures', 'art'].flatMap((d) => (existsSync(at(d)) ? (readdirSync(at(d), { recursive: true }) as string[]).map((n) => `${d}/${n}`) : []))
  const files: Brought[] = []
  for (const n of names.map((n) => n.replaceAll('\\', '/'))) if (KINDS[ending(n)]) files.push(look(old ? `map/${n}` : n, { b64: readFileSync(at(n)).toString('base64') }))
  // a finished island also shows how it was made: the drawing, the words for the painter and what's in its game
  const extras = old ? [] : Object.entries(JSON.parse(read(at('island.json')) || '{}').extras ?? {}).filter(([k]) => OF_THE_MAP.includes(k))
  const made = old ? {} : { 'plan.json': read(at('plan.json')) || read(new URL(`${path.basename(folder)}.json`, DRAWN)), 'paint.txt': read(at('paint.txt')), 'island.json': extras.length ? JSON.stringify({ extras: Object.fromEntries(extras) }) : '' }
  for (const [n, text] of Object.entries(made)) if (text) files.push(look(n, text))
  const map: Row = old ? JSON.parse(readFileSync(at('manifest.json'), 'utf8')).map : JSON.parse(readFileSync(at('map/map.json'), 'utf8'))
  const { spots, version, slug: hadSlug, rest } = apart(map), slug = w.slug ?? hadSlug ?? rest.id
  const page = look('map/map.json', JSON.stringify(rest)), all = [...files.filter((f) => f.name !== 'map/map.json'), page]
  fits(Object.fromEntries(all.map((f) => [f.name, [f.sha, f.body.length] as [string, number]])))
  return site.db.tx(async (t) => {
    if (await t.one('select 1 from maps where slug = $1', [slug])) throw new No(409, 'slug', `There's an island called ${slug} already.`)
    const id = (await t.one('insert into maps (slug, title, user_id, group_id, made_by, spot, spots, changed_by) values ($1, $2, $3, $4, $5, $6, $7::jsonb, $5) returning id', [slug, w.title ?? map.title ?? slug, w.group ? null : w.user ?? w.by, w.group ?? null, w.by, w.spot ?? null, JSON.stringify(spots)]))!.id
    const sheet = await store(site, `maps/${id}`, {}, all)
    const m = (await t.one('update maps set files = $2::jsonb where id = $1 returning *, changed_by changed_id', [id, JSON.stringify(sheet)]))!
    if (w.group) await t.run('insert into builders (map_id, user_id) values ($1, $2)', [id, w.by])
    if (!w.live) return { id, slug, version: null }
    // python and the game may ask for the number it had, so it goes on from there
    const n = Number.isInteger(version) && version > 0 ? version : 1
    await publish(site, t, m, { files: sheet, spots, version_id: await keep(t, m, 'live') }, n)
    return { id, slug, version: n }
  })
}
