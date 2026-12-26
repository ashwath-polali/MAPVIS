import type { Row } from './db.ts'
import { broken } from './no.ts'
import type { Site } from './site.ts'

// the lighthouse somebody builds on his own computer before his first own island. play.py runs its tests, and tells how many of them work

export interface Lighthouse { done: number; of: number }

/** without the day it happened */
export const lighthouse = (l: Row | null): Lighthouse | null => (l?.of ? { done: l.done, of: l.of } : null)

/** it keeps the best one, so a lighthouse that was finished once stays finished, also when it gets another test later */
export async function built(site: Site, me: string, b: Row) {
  const { done, of } = b
  if (!Number.isInteger(done) || !Number.isInteger(of) || of < 1 || of > 99 || done < 0 || done > of) throw broken('done and of have to be whole numbers, like 7 of 12.')
  await site.db.run(`update users set lighthouse = jsonb_build_object('done', $2::int, 'of', $3::int, 'at', now()) where id = $1
    and (lighthouse is null or $2::int * (lighthouse->>'of')::int > (lighthouse->>'done')::int * $3::int or ($2::int * (lighthouse->>'of')::int = (lighthouse->>'done')::int * $3::int and $3::int > (lighthouse->>'of')::int))`, [me, done, of])
}

export interface Mine { nick: string; lighthouse: Lighthouse | null; islands: { slug: string; title: string; spot: string | null; idea: 'yes' | 'waits' | 'not yet' | null; /** the small game he picked for his folder to start with */ start?: string }[] }

/** what play.py has to know to say what comes next: his lighthouse and the islands he builds in his groups, the newest first */
export async function mine(site: Site, me: string): Promise<Mine> {
  const u = (await site.db.one('select nick, lighthouse from users where id = $1', [me]))!
  const all = await site.db.many(`select m.id, m.files->'tool/start.json'->>0 picked, m.slug, m.title, m.spot, (select coalesce(r.answer, 'waits') from reviews r where r.map_id = m.id and r.what = 'idea' order by r.at desc limit 1) idea
      from builders b join maps m on m.id = b.map_id join groups g on g.id = m.group_id
      where b.user_id = $1 and m.gone_at is null and (g.owner_id = $1 or exists(select 1 from members x where x.group_id = g.id and x.user_id = $1 and x.role <> 'asked')) order by m.made_at desc`, [me])
  const islands = await Promise.all(all.map(async ({ id, picked, ...isle }) => {
    const said = picked && await site.files.get(`maps/${id}/${picked}`).catch(() => null)
    let start: unknown
    try { start = said && JSON.parse(said.toString('utf8')).game } catch { /* then he gets the one everybody gets */ }
    return { ...isle, ...(typeof start === 'string' && /^[\w-]{1,40}$/.test(start) && { start }) }
  }))
  return { nick: u.nick, lighthouse: lighthouse(u.lighthouse), islands: islands as Mine['islands'] }
}
