import type { Ask } from './db.ts'
import { No } from './no.ts'
import type { Sheet } from './names.ts'

// how much goes into the storage in a day. a bucket online sends a bill when somebody saves in a circle all night, and a day without saving is better than that

const EACH = { files: 6_000, bytes: 300_000_000 }
const ALL = { files: 30_000, bytes: 2_000_000_000 }

/** counted before anything gets stored, in a line for everybody and one for him */
export async function count(t: Ask, who: string, files: number, bytes: number) {
  if (!files) return
  const now = await t.many(`with old as (delete from stored where day < current_date - 1)
    insert into stored (day, who, files, bytes) values (current_date, 'all', $2, $3), (current_date, $1, $2, $3) on conflict (day, who) do update set files = stored.files + excluded.files, bytes = stored.bytes + excluded.bytes returning who, files, bytes::float8`, [who, files, bytes])
  const over = (w: string, most: typeof ALL) => { const n = now.find((l) => l.who === w); return !!n && (n.files > most.files || n.bytes > most.bytes) }
  if (over(who, EACH)) throw new No(429, 'full', 'You saved more today than one person can. It works again tomorrow, and nothing you saved is lost.')
  if (over('all', ALL)) throw new No(429, 'full', 'MAPVIS stored so much today that it takes nothing new until tomorrow. Keep this page open, so your work stays in the browser.')
}

export const countSheet = (t: Ask, who: string, sheet: Sheet) => count(t, who, Object.keys(sheet).length, Object.values(sheet).reduce((n, [, b]) => n + b, 0))
