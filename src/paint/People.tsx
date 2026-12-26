import { useState } from 'react'
import { Btn, Part, Pick } from '../ui/pro.tsx'
import { MOST, noName, type Somebody } from './people.ts'

/** who the page is about right now: the host, or one of the people next to him. everybody gets painted in the same steps */
export function Folk({ all, now, pick, add, drop, taken, place }: { all: Somebody[]; now: string; pick: (id: string) => void; add?: (name: string) => void; drop?: () => void; /** names the island has already */ taken: string[]; /** he's painted and has no place on the island yet */ place?: () => void }) {
  const [name, setName] = useState<string | null>(null), no = name?.trim() ? noName(name, all, taken) : '', done = () => { if (!name?.trim() || no) return; add?.(name.trim()); setName(null) }
  return (
    <Part name="Who" className="folk">
      <div className="p-two">
        <Pick on={!now} go={() => pick('')}>Host</Pick>
        {all.map((p) => <Pick key={p.id} on={now === p.id} go={() => pick(p.id)}>{p.name}</Pick>)}
      </div>
      {name !== null ? (
        <>
          <input className="p-field" autoFocus value={name} maxLength={24} placeholder="captain" spellCheck={false} autoComplete="off" aria-label="What do you call them?" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') done(); if (e.key === 'Escape') setName(null) }} />
          <p className={`line${no ? ' warm' : ' dim'}`}>{no || 'What do you call them? Your code uses that name.'}</p>
          <div className="p-two"><Btn go={() => setName(null)}>Not now</Btn><Btn off={!name.trim() || !!no} go={done}>Add them</Btn></div>
        </>
      ) : add && all.length < MOST && <Btn go={() => setName('')}>Add a person</Btn>}
      {place && <Btn go={place}>Put them on the island</Btn>}
      {now && drop && name === null && <Btn quiet go={drop}>Take them out</Btn>}
    </Part>
  )
}
