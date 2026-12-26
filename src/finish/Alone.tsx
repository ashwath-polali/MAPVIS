import { useEffect, useState } from 'react'
import { mapvis, type Home } from '../../server/client.ts'
import { everyNow } from '../app/awake.ts'
import { IntoGroup } from '../app/IntoGroup.tsx'
import type { PageName } from '../app/island.ts'
import { go } from '../app/way.tsx'
import { Empty } from './kit.tsx'

/** the last page of somebody who builds alone. an ocean belongs to a group, so the island has to go into one first */
export function Alone({ map, to }: { map: string; to: (page: PageName) => void }) {
  const [all, setAll] = useState<Home['groups']>(), [open, setOpen] = useState(false), [lost, setLost] = useState(false)
  const groups = all?.filter((g) => g.role !== 'asked') ?? [], asked = groups.length ? undefined : all?.find((g) => g.role === 'asked')
  const look = () => mapvis.home().then((h) => { setLost(false); setAll(h.groups) }, () => setLost(true))
  // whoever waits with this page open sees it with the next move of his mouse after somebody let him in
  useEffect(() => {
    void look()
    if (asked) return everyNow(() => void look(), 15_000)
  }, [asked?.id])
  if (!all) return lost ? <Empty say="MAPVIS can't be reached right now. Check the internet." button="Try again" go={() => void look()} /> : null
  return (
    <>
      {asked ? <Empty say={`Waiting for ${asked.name}.`} button="Back to building" go={() => to('build')} />
        : groups.length ? <Empty say="It needs a group first." button="Into a group" go={() => setOpen(true)} />
        : <Empty say="It needs a group first." button="Start a group" go={() => go('/settings?group')} />}
      {open && <IntoGroup map={map} groups={groups} close={() => setOpen(false)} />}
    </>
  )
}
