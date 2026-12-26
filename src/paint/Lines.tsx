import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { between, linesOf, nameOf, without, type Line } from './lines.ts'
import { placeOf, type Part } from './words.ts'

interface Props {
  text: string
  part: Part
  /** an example for somebody who hasn't written anything yet */
  like: string
  may: boolean
  /** the word the painter can't use */
  word?: string
  /** the letters that just came in */
  fresh: [number, number] | null
  /** opens the line with this word in it. a new `n` looks for it again */
  find: { word: string; n: number } | null
  change: (text: string) => void
  /** the line under the mouse, and '' when there's none */
  over?: (line: string) => void
}

/** everything the painter reads, with one short line for every thing. a click opens a line, and what somebody writes there is saved right away */
export function Lines({ text, part, like, may, word, fresh, find, change, over }: Props) {
  const lines = useMemo(() => linesOf(text, part), [text, part])
  const [now, setNow] = useState<{ before: string; value: string; after: string; was: string } | null>(null), [mark, setMark] = useState<[number, number] | null>(null), field = useRef<HTMLTextAreaElement>(null)
  const open = (l: Line, at?: [number, number]) => { setMark(at ?? null); setNow({ before: text.slice(0, l.from), value: l.text, after: text.slice(l.to), was: text }) }
  const add = () => { setMark(null); setNow({ before: text.trim() ? text.trimEnd() + between(part) : '', value: '', after: '', was: text }) }
  /** a line that somebody emptied is gone, and the ones around it move together */
  const shut = () => { if (now && !now.value.trim()) change(without(now.before, now.after, part)); setNow(null) }
  useEffect(() => { setNow(null) }, [part])
  useEffect(() => {
    if (!find) return
    const i = placeOf(text.toLowerCase(), find.word.toLowerCase()), l = lines.find((q) => q.from <= i && i < q.to)
    if (l && may) open(l, [i - l.from, i - l.from + find.word.length])
  }, [find?.n])
  useLayoutEffect(() => { const f = field.current; if (f) { f.style.height = '0'; f.style.height = `${f.scrollHeight}px` } }, [now?.value])
  useEffect(() => { const f = field.current; if (!f || !now) return; f.focus({ preventScroll: true }); f.setSelectionRange(...(mark ?? [f.value.length, f.value.length])); f.scrollIntoView({ block: 'nearest' }) }, [now?.before, now?.after])

  const row = (l: Line, in_: string) => {
    const [name, more] = nameOf(l.text, part), at = lines.find((q) => q.text === l.text && in_ === text.slice(q.from, q.to)), i = word ? l.text.toLowerCase().indexOf(word.toLowerCase()) : -1, new_ = !!fresh && !!at && at.from < fresh[1] && at.to > fresh[0]
    return (
      <li key={`${l.from} ${l.text}`}>
        <button className={`${i >= 0 ? 'must' : ''}${new_ ? ' new' : ''}`} data-tip={l.text} disabled={!may} onMouseDown={(e) => now && e.preventDefault()} onPointerEnter={() => over?.(l.text)} onPointerLeave={() => over?.('')}
          onClick={() => { const whole = now && !now.value.trim() ? without(now.before, now.after, part) : text, q = linesOf(whole, part).find((x) => x.text === l.text); if (whole !== text) change(whole); if (q) { setMark(null); setNow({ before: whole.slice(0, q.from), value: q.text, after: whole.slice(q.to), was: whole }) } }}>
          <b>{name}</b>{more && <span>{more}</span>}
        </button>
      </li>
    )
  }
  const box = now && (
    <li className="open" key="open">
      <textarea ref={field} rows={1} value={now.value} placeholder={text.trim() ? '' : like} spellCheck={false} aria-label="A line for the painter"
        onChange={(e) => { const value = part === 'THINGS' || part === 'MOVES' ? e.target.value.replace(/\n/g, ' ') : e.target.value; setNow({ ...now, value }); change(now.before + value + now.after) }}
        onKeyDown={(e) => { if (e.key !== 'Enter' && e.key !== 'Escape') return; if (e.ctrlKey || e.metaKey) return; e.preventDefault(); e.stopPropagation(); if (e.key === 'Escape') { change(now.was); setNow(null) } else shut() }}
        onBlur={shut} />
      <button className="away_" aria-label="Take this line out" data-tip="Take it out" onMouseDown={(e) => e.preventDefault()} onClick={() => { change(without(now.before, now.after, part)); setNow(null) }} />
    </li>
  )
  return (
    <ul className="lines_" aria-label="Words for the painter">
      {now ? <>{linesOf(now.before, part).map((l) => row(l, l.text))}{box}{linesOf(now.after, part).map((l) => row(l, l.text))}</> : lines.map((l) => row(l, l.text))}
      {may && !now && part !== 'TROPHY' && <li><button className="more" onClick={add}>Add a line</button></li>}
      {may && !now && part === 'TROPHY' && !lines.length && <li><button className="more" onClick={add}>Write it</button></li>}
    </ul>
  )
}
