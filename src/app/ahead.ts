import { useEffect } from 'react'
import type { Held } from '../finish/going.tsx'
import type { PageName } from './island.ts'

/** python looks at the island by itself on every page, so nobody has to open Finish to hear if something's wrong. while somebody draws it waits until he stops for a while, because it needs the whole laptop.
    only for whoever builds it right now, or did it last and is back: somebody who just looks never changes anything */
const QUIET: PageName[] = ['idea', 'build', 'game', 'paint', 'ocean']

export function useAhead(held: Held, page: PageName, nick: string) {
  const { map } = held, { files } = map, plan = files['plan.json']?.sha, pic = files['drafts/island.png']?.sha, mine = map.may.includes('build') && (map.hand ? map.hand.mine : !map.group || map.changed.by === nick)
  useEffect(() => {
    if (!plan || !mine || !QUIET.includes(page)) return
    let gone = false
    const t = setTimeout(async () => {
      // what somebody painted on Finish moves along with the island, and only one page can hold the plan while that happens
      if (page === 'build') { const own = JSON.parse((await (await held.file('plan.json'))?.text().catch(() => '')) || '{}') as { fix?: object; life?: { add?: object[] } }; if (own.fix || own.life?.add) return }
      const m = await import('../finish/finish.ts')
      if (!gone) await m.Finish.quietly(held)
    }, page === 'build' ? 15_000 : 2500)
    return () => { gone = true; clearTimeout(t) }
    // the newest island is in held anyway, and only another drawing or another painting starts it again
  }, [map.id, plan, pic, page, mine])
}
