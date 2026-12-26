import { useEffect, useState } from 'react'
import type { IslandPage } from '../app/island.ts'
import { Btn, Part, Pick } from '../ui/pro.tsx'
import { SCENES, sizesIn, type Big, type Sizes } from './big.ts'

const NONE: Sizes = {}
/** how big everything is in the game, out of the scenes of all its years */
export function useSizes(map: IslandPage['map'], file: IslandPage['file']): { sizes: Sizes; scenes: Record<string, Uint8Array> } {
  const [now, set] = useState<{ sizes: Sizes; scenes: Record<string, Uint8Array> }>({ sizes: NONE, scenes: {} }), shas = SCENES.map((n) => map.files[n]?.sha ?? '').join()
  useEffect(() => {
    let gone = false
    void Promise.all(SCENES.map(async (n) => (map.files[n] ? (await file(n))?.text() ?? null : null))).then((all) => {
      if (!gone) set({ sizes: sizesIn(all), scenes: Object.fromEntries(SCENES.flatMap((n, i) => (all[i] ? [[n, new TextEncoder().encode(all[i]!)]] : []))) })
    }).catch(() => {})
    return () => { gone = true }
  }, [map.id, shas])
  return now
}

/** the things that are too big for the sheet, and if they get cut out. small are the ones whose picture is still a little one from there */
export function BigOnes({ all, turn, small, again }: { all: Big[]; turn?: (b: Big, whole: boolean) => void; small: string[]; again?: () => void }) {
  return (
    <Part name="Big ones" className="bigs">
      <p className="line dim">Each one gets its own picture, as big as in the game.</p>
      {all.map((b) => (
        <div key={b.name} className="big_">
          <p className="line"><span>{b.name.replaceAll('_', ' ')}</span><span>{`${b.w} x ${b.h}`}</span></p>
          <div className="p-two">
            <Pick on={!b.whole} off={!turn} go={() => turn?.(b, false)} tip="The place shows around it">Cut out</Pick>
            <Pick on={b.whole} off={!turn} go={() => turn?.(b, true)} tip="From edge to edge, like a second background">Whole picture</Pick>
          </div>
          {small.includes(b.name) && <p className="line warm">Its picture is too small now.</p>}
        </div>
      ))}
      {!!small.length && again && <Btn go={again}>{small.length > 1 ? 'Paint them again' : 'Paint it again'}</Btn>}
    </Part>
  )
}
