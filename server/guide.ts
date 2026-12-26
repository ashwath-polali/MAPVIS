import { full } from '../src/paint/full.ts'
import { read } from '../src/blocks/file.ts'
import { picture, type Picture } from '../src/blocks/picture.ts'
import type { Ask, Row } from './db.ts'
import type { Sheet } from './names.ts'
import { No } from './no.ts'
import { pixels, png } from './png.ts'
import { store } from './save.ts'
import type { Site } from './site.ts'
import { sha256 } from './vault.ts'

// somebody says yes to the blocks, and the painter gets a picture of them

interface Seen { w: number; h: number; rgba: ArrayLike<number> }

/** the same picture. another browser may round a few pixels its own way */
export function alike(a: Seen, b: Seen): boolean {
  if (a.w !== b.w || a.h !== b.h) return false
  let other = 0
  for (let i = 0; i < a.rgba.length; i += 4) if (Math.max(Math.abs(a.rgba[i] - b.rgba[i]), Math.abs(a.rgba[i + 1] - b.rgba[i + 1]), Math.abs(a.rgba[i + 2] - b.rgba[i + 2]), Math.abs(a.rgba[i + 3] - b.rgba[i + 3])) > 24) other++
  return other * 1000 <= a.w * a.h
}

/** the biggest number anywhere in it. how far something is turned makes nothing bigger, and three quarters around is 270 already */
const most = (v: unknown): number => (typeof v === 'number' ? Math.abs(v) : v && typeof v === 'object' ? Object.entries(v).reduce((n, [key, x]) => (key === 'turn' || key === 'tilt' ? n : Math.max(n, most(x))), 0) : 0)

/** the picture of a plan, or the sentence that says why there is none. it takes a second or two */
function drawn(plan: Buffer): Picture {
  try {
    const p = read(plan.toString('utf8'))
    // an island fits into 60, and a tower a thousand high keeps the server busy until it falls over. a color goes up to 255
    if (!p.blocks.length || p.blocks.length > 1000 || most(p.blocks) > 256 || most(p) > 1024) throw new Error('too much')
    return picture(full(p).d)
  } catch (e) { throw new No(422, 'guide', / room for /.test(String(e)) ? "This island is too big for one painting. Make it a little smaller." : "Something in the drawing is wrong, so it can't be painted like that.") }
}

/** the painter gets the picture of the plan that's saved, whatever a browser put next to it. most of the time the right one is there already, and when it's missing or another one, this one goes in */
export async function guided(site: Site, t: Ask, m: Row) {
  const sheet = m.files as Sheet, get = async (name: string) => (sheet[name] ? site.files.get(`maps/${m.id}/${sheet[name][0]}`) : null), [plan, there, said] = await Promise.all(['plan.json', 'guide.png', 'guide.json'].map(get))
  if (!plan) throw new No(422, 'not ready', "There's nothing built yet that somebody could look at.")
  const { w, h, rgba, origin } = drawn(plan), mine = { w, h, rgba: new Uint8Array(rgba) }, about = JSON.stringify({ by: 'mapvis', origin, paper: [w, h], plan: sheet['plan.json'][0], edges: 1 })
  const put = { ...(!(there && alike(mine, pixels(there))) && { 'guide.png': png(mine) }), ...(said?.toString('utf8') !== about && { 'guide.json': Buffer.from(about) }) }, come = Object.entries(put).map(([name, body]) => ({ name, body, sha: sha256(body) }))
  if (!come.length) return
  m.files = { ...sheet, ...(await store(site, `maps/${m.id}`, sheet, come)) }
  m.rev = (await t.one('update maps set rev = rev + 1, files = $2::jsonb where id = $1 returning rev', [m.id, JSON.stringify(m.files)]))!.rev
}
