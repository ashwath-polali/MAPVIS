import { mapvis, type Home } from '../../server/client.ts'
import { Over, useDo, Wrong } from '../ui/Say.tsx'
import { go } from './way.tsx'

/** which group a map goes into. a group on an ocean asks where it lies next, and in every other one it's just there */
export function IntoGroup({ map, groups, done, close }: { map: string; groups: Home['groups']; done?: () => void | Promise<void>; close: () => void }) {
  const { busy, wrong, run } = useDo(), put = async ({ id, kit }: Home['groups'][number]) => {
    if (!(await run(() => mapvis.moveMap(map, id)))) return
    await done?.()
    go(kit === 'ocean' ? `/group/${id}/ocean?see=${map}` : `/group/${id}`)
  }
  return (
    <Over title="Into which group?" close={close}>
      <div className="many">{groups.map((g) => <button type="button" key={g.id} className="button n" disabled={busy} onClick={() => void put(g)}>{g.name}</button>)}</div>
      <Wrong say={wrong} />
    </Over>
  )
}
