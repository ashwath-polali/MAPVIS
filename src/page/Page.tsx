import { useEffect, useReducer, useRef, useState } from 'react'
import { write } from '../blocks/file.ts'
import { Hands } from '../blocks/hands.ts'
import { Build } from './Build.tsx'
import { Desk, EMPTY } from './desk.ts'
import { watchNewer } from './newer.ts'
import { loadPast } from './past.ts'
import { Store, newKey } from './store.ts'
import './page.css'

/** the island from last time, or an empty ocean. everything that undo could do then comes back a moment later */
function table(): Desk {
  const store = new Store(localStorage, sessionStorage), first = store.takeOver(), last = store.last(), plan = last?.plan ?? first ?? EMPTY
  const hands = new Hands({ ...plan, key: plan.key ?? newKey() }), desk = new Desk(hands, store, last?.tab ?? newKey())
  hands.pencil = true
  if (last) void loadPast(last.tab).then((p) => p && (JSON.stringify(p.plan) === JSON.stringify(last.plan) ? hands.addPast(p.before, p.after) : hands.addPast([...p.before, p.plan], [])))
  return desk
}

/** the drawing page by itself, without an account and without a server. everything stays in this browser */
export function Page() {
  const [desk] = useState(table), [, again] = useReducer((n: number) => n + 1, 0), [newer, setNewer] = useState(false), typing = useRef(false), { hands } = desk
  useEffect(() => watchNewer(() => setNewer(true)), [])
  const save = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([write(hands.plan)], { type: 'application/json' }))
    a.download = 'plan.json'
    a.click()
  }
  return (
    <>
      <Build desk={desk} changed={again}>
        <button className="plate" onClick={() => hands.plan.blocks.length && desk.fresh()}>New</button>
        <button className="plate" onClick={save}>Save</button>
      </Build>
      <header>
        <input className="plate title" value={hands.plan.name} spellCheck={false} aria-label="Name of the island" onFocus={() => (typing.current = false)} onChange={(e) => (hands.rename(e.target.value, !typing.current), (typing.current = true))} />
        <span>{newer && <button className="plate" onClick={() => location.reload()}>There is a newer version. Click to get it, your island stays.</button>}</span>
      </header>
    </>
  )
}
