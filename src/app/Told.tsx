import { useEffect, useState, useSyncExternalStore } from 'react'
import { plain } from '../ui/Say.tsx'

/** one line at the bottom that says what just happened. undo takes it back, and undone is what it says then */
interface Line { says: string; undo?: () => Promise<unknown>; undone?: string; wrong?: boolean }
let line: Line | null = null
const told = new Set<() => void>()
export const sayLine = (next: Line | null) => { line = next; told.forEach((f) => f()) }

/** how long somebody has to read it and to press Undo. it waits as long as the mouse is on it */
const STAYS = 12_000

export function Told() {
  const now = useSyncExternalStore((f) => (told.add(f), () => void told.delete(f)), () => line), [on, setOn] = useState(false), [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!now || on || busy) return
    const t = setTimeout(() => line === now && sayLine(null), STAYS)
    return () => clearTimeout(t)
  }, [now, on, busy])
  if (!now) return null
  const undo = async () => {
    setBusy(true)
    try {
      await now.undo!()
      sayLine({ says: now.undone ?? 'It is back.' })
    } catch (e) {
      sayLine({ says: plain(e), wrong: true })
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className={`a-told${now.wrong ? ' alarm' : ''}`} role="status" onPointerEnter={() => setOn(true)} onPointerLeave={() => setOn(false)}>
      <p className="n">{now.says}</p>
      {now.undo && <button type="button" className="a-btn" disabled={busy} onClick={() => void undo()}>Undo</button>}
      <button type="button" className="shut" aria-label="Close" onClick={() => { setOn(false); sayLine(null) }} />
    </div>
  )
}
