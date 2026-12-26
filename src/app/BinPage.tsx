import { useEffect, useState } from 'react'
import { mapvis, type Card } from '../../server/client.ts'
import { useDo, Wrong } from '../ui/Say.tsx'
import type { With } from './App.tsx'
import { Pic } from './Card.tsx'
import { placeTo, usePlace } from './place.ts'
import { Empty, many, Shell } from './Shell.tsx'
import { sayLine } from './Told.tsx'
import { A } from './way.tsx'

/** maps somebody deleted, of a group or his own. they come back with one press, for 30 days */
export function BinPage({ home, again, id }: With & { id: string | null }) {
  const { name, load } = usePlace(home, id, again), [all, setAll] = useState<Card[]>(), { busy, wrong, run } = useDo(), maps = all?.filter((m) => (m.group?.id ?? null) === id)
  useEffect(() => void run(() => mapvis.bin()).then((r) => r && setAll(r.maps)), [])
  const back = async (m: Card) => {
    if (!(await run(() => mapvis.bringBack(m.id)))) return
    setAll((was) => was?.filter((q) => q !== m))
    sayLine({ says: `${m.title} is back in ${name}.` })
    await load()
  }
  return (
    <Shell home={home} again={again} here={id ? `bin ${id}` : 'bin'} title="Deleted maps" count={maps && many(maps.length, 'map')} say="They stay here for 30 days, and then they're gone for good.">
      <Wrong say={wrong} />
      {maps && (maps.length ? <div className="a-tiles small">{maps.map((m, i) => <div className="a-tile small" key={m.id}><span className="a-pic"><Pic map={m} i={i} /></span><span className="a-foot"><b className="n">{m.title}</b><button type="button" className="a-btn" disabled={busy} onClick={() => back(m)}>Bring it back</button></span></div>)}</div>
        : <Empty say="Nothing here. A map you delete lands here first."><A className="a-btn" to={placeTo(id)}>Go to all maps</A></Empty>)}
    </Shell>
  )
}
