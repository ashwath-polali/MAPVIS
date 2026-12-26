import type { ServerResponse } from 'node:http'
import { seat } from './cards.ts'
import { few } from './few.ts'
import { find } from './maps.ts'
import { needMap } from './may.ts'
import type { Sheet } from './names.ts'
import { No } from './no.ts'
import { folderOf } from './publish.ts'
import type { Me, Site } from './site.ts'
import { painted } from './gray.ts'
import { end, packed } from './zip.ts'

const ABOUT = (title: string, step: number) => `${title}, made in MAPVIS.

map/scene.png is the painting.
map/levels.png says where somebody can walk. It's as big as the painting. Black is where nobody can go, and every other gray
is floor. A brighter gray is higher up. Somebody can walk from one pixel to the next when the two grays are ${step} apart or less.
map/occluders.png says what somebody can be behind. Every number is one thing, and map.json has the line where it touches the
ground (baseline). Whoever stands above that line is behind it.
map/map.json has the size, the place where somebody starts (spawn) and all the spots with their names (anchors), in pixels from
the top left corner of the painting.
plan.json is the island out of blocks, and MAPVIS can open it again.
`
const EXTRAS = `extras.json says where a ship lands and what the ground is. In the BLHS game it goes into the island's own island.json, next to what is
there already.
`
/** what the page Finish found out is in a file called island.json, and in a folder that gets copied over that would take the place of the real one */
const called = (name: string) => (name === 'island.json' ? 'extras.json' : name)

/** the folder of a finished map as a zip, for the repo or for another game */
export async function zip(site: Site, me: Me, which: string, res: ServerResponse) {
  const m = await find(site.db, me.id, which)
  needMap(seat(m, me.id), 'zip')
  const files = m.files as Sheet
  if (!painted(files) || !files['map/map.json'] || !files['map/levels.png']) throw new No(422, 'not ready', "It isn't finished yet. It needs a painting, and the page Finish has to be saved once.")
  const when = new Date(m.changed_at), { sheet, map, body } = await folderOf(site, m, files, m.spots, m.live ?? 0, when.toISOString())
  const names = Object.keys(sheet).sort(), lines: Buffer[] = []
  res.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="${m.slug}.zip"`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
  let at = 0
  const add = async (name: string, b: Buffer) => {
    const p = packed(`${m.slug}/${name}`, b, at, when)
    lines.push(p.line)
    at += p.bytes.length
    // a big map never sits in the memory as a whole
    if (!res.write(p.bytes)) await new Promise<void>((go) => { res.once('drain', go); res.once('close', go) })
  }
  await add('about.txt', Buffer.from(ABOUT(m.title, Number(map.encoding?.stepTolerance ?? 10)) + (sheet['island.json'] ? EXTRAS : '')))
  for (let i = 0; i < names.length; i += 24) {
    if (res.destroyed) return
    const some = names.slice(i, i + 24), got = await few(some, async (name) => (name === 'map/map.json' ? body : site.files.get(`maps/${m.id}/${sheet[name][0]}`)))
    for (const [k, b] of got.entries()) {
      if (!b) throw new Error('a file is missing in the storage')
      await add(called(some[k]), b)
    }
  }
  res.end(end(lines, at))
}
