import type { Block } from '../blocks/plan.ts'
import { Pic } from './Pic.tsx'
import type { ReactNode } from 'react'
import { useState } from 'react'

/** one small picture. `name` is the short one, and `says` is what comes up under the mouse */
export interface Pic { name: string; says?: string; on?: boolean; go: () => void; pic: ReactNode }

/** a row of small pictures. what one of them is comes up when the mouse is on it */
export function Row({ all, four }: { all: Pic[]; four?: boolean }) {
  const [over, look] = useState(''), said = (q?: Pic) => q && (q.says ?? q.name), now = said(all.find((q) => q.name === over))
  return (
    <div className="pics" onPointerLeave={() => look('')}>
      <div className={four ? 'row four' : 'row'}>
        {all.map((q) => <button key={q.name} className={q.on ? 'pick on' : 'pick'} aria-label={q.name} onPointerEnter={() => look(q.name)} onClick={q.go}>{q.pic}</button>)}
      </div>
      {now && <span className="says">{now}</span>}
    </div>
  )
}

/** what the sides of land look like */
export const SIDES: [string, 'soft' | 'round' | 'peak' | 'wall' | undefined, string][] = [['cliff', undefined, 'Flat with a cliff'], ['peak', 'peak', 'A mountain. Your line is its ridge'], ['soft', 'soft', 'Slopes softly'], ['round', 'round', 'Round like a hill'], ['wall', 'wall', 'Stone floor and wall']]
const PEAK: Block[] = [{ kind: 'hill', shape: [[-6, -3], [0, -6], [6, -4], [6, 3], [0, 6], [-6, 4]], h: 9, side: 'peak' }]
export const sidePic = (name: string) => name === 'peak' ? <Pic blocks={PEAK} /> : <img src={`/icons/side-${name}.png`} alt="" draggable={false} />
